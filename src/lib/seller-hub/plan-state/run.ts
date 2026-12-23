/**
 * Планы по товарам в кабинете: строятся после пересчёта задач и пишутся туда же, где сайт показывает разборы.
 * ИИ зовётся только когда decidePlan говорит «писать»; идущий принятый план не переписывается.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { takeAiBudget } from "@/lib/seller-hub/ai-budget";
import { monthCapUsd, monthSpend, recordAiUsage, remainingBudget } from "@/lib/seller-hub/agent/ai-usage";
import type { FindingKind } from "@/lib/seller-hub/agent/ai-observer";
import { loadOwnerPriceGuard, loadOwnerRules, NO_RULES } from "@/lib/seller-hub/agent/owner-rules";
import type { StrategyState } from "@/lib/seller-hub/agent/strategy";
import { addSpendGuard, runSpendGuardForUser } from "@/lib/seller-hub/ads-autopilot";
import { moscowDateKey } from "@/lib/seller-hub/complete-days";
import { shortHash } from "@/lib/seller-hub/data-cache";
import { askHubModel } from "@/lib/seller-hub/llm";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import { loadCardQuality } from "./card-facts";
import { frame, type Plan, type Schedule } from "./composer";
import { decidePlan, isRunning, type PlanMeta, type StoredPlan } from "./decide";
import { planTitle } from "./goal";
import { planProducts, type OwnerLimits, type PlanProduct } from "./from-snapshot";
import { renderPlanText } from "./render";
import { toStrategy } from "./to-strategy";
import { PLAN_VERSION, writePlan, type PlanAsk, type WrittenPlan } from "./write";
import { ensureTariff } from "@/lib/seller-hub/tariffs/guard";
import { tariffProducts } from "@/lib/seller-hub/tariffs/products";

const MARKETPLACE = "wildberries";
/** Сколько планов пишется за один проход: пересчёт не должен надолго задерживаться, остальные дождутся следующего. */
const PER_RUN = 3;
/** После сбоя ИИ по товару не спрашиваем его снова так долго. */
const RETRY_AFTER_MS = 6 * 3_600_000;
/** Статус кампании WB «идут показы». */
const ACTIVE = 9;

const busy = new Set<string>();
const failedAt = new Map<string, number>();

export const planAsk: PlanAsk = async (system, user, model) => askHubModel({ system, user, model, maxTokens: 6000, timeoutMs: 150_000 });

export type PlanTaskInput = { taskId: string; nmId: string | null; title: string; severity: string; type: string; evidence: Record<string, unknown> };

export function planFingerprint(plan: Plan): string {
  return shortHash(JSON.stringify([PLAN_VERSION, plan.broken, plan.prices, plan.candidates.map((c) => c.id)]));
}

const requiredIds = (plan: Plan): string[] => plan.candidates.filter((c) => c.required).map((c) => c.id);

function kindOf(plan: Plan, product: PlanProduct): FindingKind {
  if (plan.losing) return "money";
  if (plan.candidates.some((c) => c.id === "supply")) return "stock_risk";
  if ((product.input.orders28 ?? 0) === 0) return "dead_stock";
  if (plan.broken.includes("cart") || plan.broken.includes("order")) return "conversion";
  if (plan.broken.includes("opens")) return "orders_drop";
  return "other";
}

export function findingRow(written: WrittenPlan, product: PlanProduct, tasks: PlanTaskInput[], nowIso: string) {
  const strategy = toStrategy(written, product);
  const steps = strategy.steps.map((p) => ({ step: `${p.when}: ${p.step}`, by: p.by, action: null }));
  const m = written.skeleton.money;
  const input = product.input;
  const refused = written.blockers.length > 0;
  const claims = [["orders_28d", input.orders28], ["orders_prev_28d", input.ordersPrev28], ["opens_28d", input.opens28], ["stock", input.stock], ["price", input.priceBuyer], ["break_even", m?.breakEven]] as const;
  const meta: PlanMeta = { plans: PLAN_VERSION, rejected: refused, price: input.priceBuyer, required: requiredIds(written.skeleton) };
  return {
    origin: "signal",
    task_id: product.nmId,
    task_ids: tasks.map((t) => t.taskId),
    signal_fp: planFingerprint(written.skeleton),
    verdict: "problem",
    plan: steps,
    strategy,
    strategy_state: {},
    nm_id: product.nmId,
    kind: kindOf(written.skeleton, product),
    severity: written.skeleton.losing || tasks.some((t) => t.severity === "critical" || t.severity === "important") ? "important" : "watch",
    title: planTitle(written.skeleton, product),
    what: written.causes.join(" "),
    why_now: written.skeleton.notes.join(" "),
    evidence: claims.filter(([, v]) => typeof v === "number").map(([key, value]) => ({ key, value: Math.round(value as number) })),
    human_advice: steps.filter((p) => p.by === "human").map((p) => p.step).join(" "),
    action: null,
    algorithm_view: { ...meta, covered: true, tasks: tasks.map((t) => t.title), otherTasks: 0, problems: [] },
    second_opinion: refused ? "dispute" : "agree",
    second_reason: written.blockers.join("; ").slice(0, 500),
    owner_accepted: false,
    action_note: "",
    // Непрошедший проверку план хранится невидимым, чтобы не платить за него снова.
    status: refused ? "faded" : "open",
    last_seen_at: nowIso,
  };
}

/** Пробная реклама из принятого плана: как только созданную кампанию запустили, ставим на неё предел расхода (один раз). */
async function guardTestAds(db: SupabaseClient, userId: string, snapshot: SellerCatalogSnapshot, nowMs: number): Promise<void> {
  const { data } = await db.from("seller_hub_ai_findings").select("nm_id, strategy").eq("user_id", userId).eq("marketplace_id", MARKETPLACE).eq("owner_accepted", true).neq("status", "dismissed");
  for (const row of data ?? []) {
    const steps = (row.strategy as { steps?: Array<{ action?: { type?: string; capRub?: number } | null }> } | null)?.steps ?? [];
    const cap = steps.find((s) => s.action?.type === "ads_create_test")?.action?.capRub;
    if (!cap) continue;
    const mine = (snapshot.ads?.campaigns ?? []).filter((c) => c.status === ACTIVE && (c.name ?? "").startsWith("Тест:") && (c.bids ?? []).some((b) => b.nmId === String(row.nm_id)));
    for (const campaign of mine) {
      const { count } = await db.from("seller_hub_agent_actions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("target_id", Number(campaign.id)).eq("action", "ad_guard");
      if ((count ?? 0) > 0) continue;
      const added = await addSpendGuard(userId, { campaignId: campaign.id, capRub: Math.round(cap), since: moscowDateKey(nowMs), until: moscowDateKey(nowMs + 7 * 86_400_000) });
      if (added) await db.from("seller_hub_agent_actions").insert({ user_id: userId, marketplace_id: MARKETPLACE, agent: "ads", action: "ad_guard", target_id: Number(campaign.id), request: { capRub: Math.round(cap) }, result: "ok", initiator: "agent" });
    }
  }
}

export async function ownerLimits(db: SupabaseClient, userId: string): Promise<OwnerLimits> {
  // Правила не прочитались — планы не строим: молча нарушить запрет владельца нельзя.
  const [rules, guard] = await Promise.all([loadOwnerRules(db, userId).catch(() => null), loadOwnerPriceGuard(db, userId).catch(() => null)]);
  if (!rules || !guard) throw new Error("Правила владельца не прочитались");
  return { forbid: (rules ?? NO_RULES).forbid, minMarginPct: rules.minMarginPct, floorCushion: guard.breakEvenCushion, minPrice: guard.userMinPrice, maxStepPct: Math.round(guard.maxStep * 100) };
}

export type PlanRunResult = {
  written: number;
  rejected: Array<{ nmId: string; blockers: string[] }>;
  unchanged: number;
  closed: number;
  pending: number;
  costUsd: number;
  calls: number;
  skipped: string | null;
};

export async function runPlans(input: { db: SupabaseClient; userId: string; snapshot: SellerCatalogSnapshot; tasks: PlanTaskInput[]; nowMs: number; ask?: PlanAsk; limit?: number }): Promise<PlanRunResult> {
  const { db, userId, nowMs, snapshot } = input;
  const out: PlanRunResult = { written: 0, rejected: [], unchanged: 0, closed: 0, pending: 0, costUsd: 0, calls: 0, skipped: null };
  // Без воронки и отчёта о реализации план строить не на чем, а старые пришлось бы убрать зря.
  if (!snapshot.funnel || snapshot.funnel.error || !snapshot.realization || snapshot.realization.error) return { ...out, skipped: "данные кабинета загружены не полностью" };
  if (busy.has(userId)) return { ...out, skipped: "проход уже идёт" };
  busy.add(userId);
  try {
    const ask = input.ask ?? planAsk;
    // По тарифу планы только для самых продающихся товаров, на «Старте» лишь по нескольким самым денежным.
    const plan = await ensureTariff(db, userId);
    const allowed = plan ? tariffProducts(snapshot, plan.planProducts ?? plan.products) : null;
    const products = planProducts(snapshot, input.tasks, await ownerLimits(db, userId), await loadCardQuality(db, userId, snapshot.items)).filter((p) => !allowed || allowed.has(p.nmId));
    const nowIso = new Date(nowMs).toISOString();

    const { data: rows, error } = await db.from("seller_hub_ai_findings").select("id, task_id, signal_fp, status, owner_accepted, strategy_state, last_seen_at, algorithm_view").eq("user_id", userId).eq("marketplace_id", MARKETPLACE).eq("origin", "signal");
    if (error) throw new Error(`Планы не прочитались: ${error.message}`);
    const existing = new Map((rows ?? []).map((r) => [String(r.task_id), r as StoredPlan & { id: string; task_id: string }]));

    // Идущий план, у которого проблема ушла, тихо закрывается: дальше предлагать его шаги незачем.
    const byNm = new Map(products.map((p) => [p.nmId, p]));
    for (const row of existing.values()) {
      const product = byNm.get(row.task_id);
      if (!isRunning(row) || (row.algorithm_view as PlanMeta | null)?.plans !== PLAN_VERSION || !product || product.input.stock == null) continue;
      if (frame(product.input).kind !== "observe") continue;
      const state = (row.strategy_state ?? {}) as StrategyState;
      await db.from("seller_hub_ai_findings").update({ status: "faded", strategy_state: { ...state, status: "observed", resolvedAt: nowIso, reason: "проблема ушла" } }).eq("id", row.id);
      out.closed += 1;
    }

    // Важные раньше: убыток, затем товары с задачами.
    const candidates = products.flatMap((product) => {
      const tasks = input.tasks.filter((t) => t.nmId === product.nmId);
      if (tasks.length === 0) return [];
      const skeleton = frame(product.input);
      return skeleton.kind === "plan" ? [{ product, tasks, skeleton }] : [];
    });
    const rank = (c: (typeof candidates)[number]) => (c.skeleton.losing ? 0 : c.tasks.some((t) => t.severity !== "opportunity") ? 1 : 2);
    candidates.sort((a, b) => rank(a) - rank(b));

    const spent = await monthSpend(db, userId, nowMs);
    const money = remainingBudget(spent.costUsd, monthCapUsd(), nowMs).todayLeft > 0;
    const written = new Set<string>();
    for (const { product, tasks, skeleton } of candidates) {
      const row = existing.get(product.nmId);
      const decision = decidePlan(row, { fingerprint: planFingerprint(skeleton), version: PLAN_VERSION, price: product.input.priceBuyer, required: requiredIds(skeleton) }, nowMs);
      if (decision === "running") continue;
      if (decision === "keep") {
        out.unchanged += 1;
        continue;
      }
      if (decision === "revive") {
        await db.from("seller_hub_ai_findings").update({ status: "open" }).eq("id", row!.id);
        out.unchanged += 1;
        continue;
      }
      const key = `${userId}:${product.nmId}`;
      if (out.written + out.rejected.length >= (input.limit ?? PER_RUN) || !money || nowMs - (failedAt.get(key) ?? 0) < RETRY_AFTER_MS || !takeAiBudget(userId, "agent-solver", 60, nowMs).ok) {
        out.pending += 1;
        continue;
      }
      let plan: WrittenPlan;
      try {
        plan = await writePlan(product, skeleton, ask, (title, causes, s: Schedule) => renderPlanText(product, skeleton, title, causes, s));
      } catch (e) {
        failedAt.set(key, nowMs);
        console.error("[seller-hub-plans] ИИ не ответил:", e instanceof Error ? e.message : String(e));
        continue;
      }
      out.costUsd += plan.costUsd;
      out.calls += plan.calls;
      if (plan.blockers.length > 0) out.rejected.push({ nmId: product.nmId, blockers: plan.blockers });
      else out.written += 1;
      written.add(product.nmId);
      const next = findingRow(plan, product, tasks, nowIso);
      const write = row
        ? await db.from("seller_hub_ai_findings").update(next).eq("id", row.id)
        : await db.from("seller_hub_ai_findings").insert({ user_id: userId, marketplace_id: MARKETPLACE, fingerprint: `sol:${product.nmId}`, first_seen_at: nowIso, ...next });
      if (write.error) throw new Error(`План не записался: ${write.error.message}`);
    }

    // Тихо убираем: проблема ушла; запись прежнего решателя или прежней версии планов с их цифрами. Идущие принятые не трогаем.
    const live = new Set(candidates.map((c) => c.product.nmId));
    const gone = [...existing.values()]
      .filter((r) => (r.status === "open" || r.status === "not_problem") && !isRunning(r) && !written.has(r.task_id) && (!live.has(r.task_id) || (r.algorithm_view as PlanMeta | null)?.plans !== PLAN_VERSION))
      .map((r) => r.id);
    if (gone.length > 0) await db.from("seller_hub_ai_findings").update({ status: "faded" }).in("id", gone);

    await recordAiUsage(db, userId, { kind: "agent-plans", calls: out.calls, costUsd: out.costUsd, nowMs }).catch(() => undefined);
    await guardTestAds(db, userId, snapshot, nowMs);
    // Остановка пробной рекламы по пределу идёт тем же фоновым проходом: отдельное расписание не нужно.
    const { data: watched } = await db.from("seller_hub_agent_rules").select("id").eq("user_id", userId).eq("agent", "ads").eq("kind", "spend_guard").eq("enabled", true).limit(1);
    if ((watched ?? []).length > 0) {
      const guard = await runSpendGuardForUser(userId, false);
      if (guard.paused.length > 0 || guard.error) console.info(`[seller-hub-plans] пределы рекламы: на паузу ${guard.paused.length}${guard.error ? `, ошибка ${guard.error}` : ""}`);
    }
    return out;
  } finally {
    busy.delete(userId);
  }
}
