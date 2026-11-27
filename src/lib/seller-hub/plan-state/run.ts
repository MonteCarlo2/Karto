/**
 * Планы по товарам в кабинете: строятся после пересчёта задач и пишутся туда же, где сайт показывает разборы.
 * ИИ зовётся только когда изменился сам план (набор действий и цены); принятый и идущий план не переписывается.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { takeAiBudget } from "@/lib/seller-hub/ai-budget";
import { monthCapUsd, monthSpend, recordAiUsage, remainingBudget } from "@/lib/seller-hub/agent/ai-usage";
import type { StrategyState } from "@/lib/seller-hub/agent/strategy";
import type { FindingKind } from "@/lib/seller-hub/agent/ai-observer";
import { addSpendGuard, runSpendGuardForUser } from "@/lib/seller-hub/ads-autopilot";
import { moscowDateKey } from "@/lib/seller-hub/complete-days";
import { shortHash } from "@/lib/seller-hub/data-cache";
import { askHubModel } from "@/lib/seller-hub/llm";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import { frame, type Plan, type Schedule } from "./composer";
import { planProducts, type PlanProduct } from "./from-snapshot";
import { renderPlanText } from "./render";
import { toStrategy } from "./to-strategy";
import { PLAN_VERSION, writePlan, type PlanAsk, type WrittenPlan } from "./write";

const MARKETPLACE = "wildberries";
/** Сколько планов пишется за один проход: остальные дождутся следующего. */
const PER_RUN = 8;

export const planAsk: PlanAsk = async (system, user, model) => askHubModel({ system, user, model, maxTokens: 3000, timeoutMs: 150_000 });

export type PlanTaskInput = { taskId: string; nmId: string | null; title: string; severity: string; type: string; evidence: Record<string, unknown> };

/** Отпечаток плана: пока не изменились действия, цены и место поломки, переписывать нечего. */
export function planFingerprint(plan: Plan): string {
  return shortHash(JSON.stringify([PLAN_VERSION, plan.broken, plan.prices, plan.candidates.map((c) => c.id)]));
}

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
  const claims = [["orders_28d", input.orders28], ["orders_prev_28d", input.ordersPrev28], ["opens_28d", input.opens28], ["stock", input.stock], ["price", input.priceBuyer], ["break_even", m?.breakEven]] as const;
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
    title: written.title,
    what: written.causes.join(" "),
    why_now: written.skeleton.notes.join(" "),
    evidence: claims.filter(([, v]) => typeof v === "number").map(([key, value]) => ({ key, value: Math.round(value as number) })),
    human_advice: steps.filter((p) => p.by === "human").map((p) => p.step).join(" "),
    action: null,
    algorithm_view: { plans: PLAN_VERSION, covered: true, tasks: tasks.map((t) => t.title), otherTasks: 0, problems: [] },
    second_opinion: "agree",
    second_reason: "",
    action_note: "",
    status: "open",
    last_seen_at: nowIso,
  };
}

/** Пробная реклама из принятого плана: как только созданную кампанию запустили, ставим на неё предел расхода (один раз). */
async function guardTestAds(db: SupabaseClient, userId: string, products: PlanProduct[], nowMs: number): Promise<void> {
  const { data } = await db.from("seller_hub_ai_findings").select("nm_id, strategy").eq("user_id", userId).eq("marketplace_id", MARKETPLACE).eq("owner_accepted", true).neq("status", "dismissed");
  for (const row of data ?? []) {
    const steps = ((row.strategy as { steps?: Array<{ action?: { type?: string; capRub?: number } | null }> } | null)?.steps ?? []);
    const cap = steps.find((s) => s.action?.type === "ads_create_test")?.action?.capRub;
    if (!cap) continue;
    const product = products.find((p) => p.nmId === String(row.nm_id));
    for (const campaign of product?.campaigns.filter((c) => c.active && c.name.startsWith("Тест:")) ?? []) {
      const { count } = await db.from("seller_hub_agent_actions").select("id", { count: "exact", head: true }).eq("user_id", userId).eq("target_id", Number(campaign.campaignId)).eq("action", "ad_guard");
      if ((count ?? 0) > 0) continue;
      const added = await addSpendGuard(userId, { campaignId: campaign.campaignId, capRub: cap, since: moscowDateKey(nowMs), until: moscowDateKey(nowMs + 7 * 86_400_000) });
      if (added) await db.from("seller_hub_agent_actions").insert({ user_id: userId, marketplace_id: MARKETPLACE, agent: "ads", action: "ad_guard", target_id: Number(campaign.campaignId), request: { capRub: cap }, result: "ok", initiator: "agent" });
    }
  }
}

export async function runPlans(input: { db: SupabaseClient; userId: string; snapshot: SellerCatalogSnapshot; tasks: PlanTaskInput[]; nowMs: number; ask?: PlanAsk; limit?: number; dryRun?: boolean }) {
  const { db, userId, nowMs } = input;
  const ask = input.ask ?? planAsk;
  const products = planProducts(input.snapshot, input.tasks);
  const nowIso = new Date(nowMs).toISOString();
  const out = { written: 0, rejected: [] as Array<{ nmId: string; blockers: string[] }>, unchanged: 0, pending: 0, costUsd: 0, calls: 0, plans: [] as Array<{ product: PlanProduct; plan: WrittenPlan }> };

  const { data: rows, error } = await db.from("seller_hub_ai_findings").select("id, task_id, signal_fp, status, owner_accepted, strategy_state, algorithm_view").eq("user_id", userId).eq("marketplace_id", MARKETPLACE).eq("origin", "signal");
  if (error) throw new Error(`Планы не прочитались: ${error.message}`);
  const existing = new Map((rows ?? []).map((r) => [String(r.task_id), r]));
  const running = (r: { owner_accepted?: boolean | null; strategy_state?: unknown }) => r.owner_accepted === true && ["running", "scheduled"].includes(String((r.strategy_state as StrategyState | null)?.status));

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
  for (const { product, tasks, skeleton } of candidates) {
    const row = existing.get(product.nmId);
    if (row && running(row)) continue;
    if (row && row.signal_fp === planFingerprint(skeleton) && row.status !== "faded") {
      out.unchanged += 1;
      continue;
    }
    if (out.written + out.rejected.length >= (input.limit ?? PER_RUN) || !money || !takeAiBudget(userId, "agent-solver", 60, nowMs).ok) {
      out.pending += 1;
      continue;
    }
    let plan: WrittenPlan | null = null;
    try {
      plan = await writePlan(product, skeleton, ask, (title, causes, s: Schedule) => renderPlanText(product, skeleton, title, causes, s));
    } catch (e) {
      console.error("[seller-hub-plans] ИИ не ответил:", e instanceof Error ? e.message : String(e));
      continue;
    }
    if (!plan) continue;
    out.costUsd += plan.costUsd;
    out.calls += plan.calls;
    out.plans.push({ product, plan });
    if (plan.blockers.length > 0) {
      out.rejected.push({ nmId: product.nmId, blockers: plan.blockers });
      continue;
    }
    out.written += 1;
    if (input.dryRun) continue;
    const next = findingRow(plan, product, tasks, nowIso);
    const write = row
      ? await db.from("seller_hub_ai_findings").update({ ...next, owner_accepted: false, status: row.status === "dismissed" ? "dismissed" : "open" }).eq("id", row.id)
      : await db.from("seller_hub_ai_findings").insert({ user_id: userId, marketplace_id: MARKETPLACE, fingerprint: `sol:${product.nmId}`, first_seen_at: nowIso, owner_accepted: false, ...next });
    if (write.error) throw new Error(`План не записался: ${write.error.message}`);
  }

  if (!input.dryRun) {
    // Тихо убираем, кроме идущих принятых планов: проблема ушла; это запись прежнего решателя с его цифрами; новый план по товару не прошёл проверку.
    const live = new Set(candidates.map((c) => c.product.nmId));
    const refused = new Set(out.rejected.map((x) => x.nmId));
    const ours = (r: { algorithm_view?: unknown }) => (r.algorithm_view as { plans?: string } | null)?.plans === PLAN_VERSION;
    const gone = (rows ?? []).filter((r) => (r.status === "open" || r.status === "not_problem") && !running(r) && (!live.has(String(r.task_id)) || refused.has(String(r.task_id)) || (!ours(r) && !out.plans.some((x) => x.product.nmId === String(r.task_id))))).map((r) => r.id as string);
    if (gone.length > 0) await db.from("seller_hub_ai_findings").update({ status: "faded" }).in("id", gone);
    await recordAiUsage(db, userId, { kind: "agent-plans", calls: out.calls, costUsd: out.costUsd, nowMs }).catch(() => undefined);
    await guardTestAds(db, userId, products, nowMs);
    // Остановка пробной рекламы по пределу идёт тем же фоновым проходом: отдельное расписание не нужно.
    const guard = await runSpendGuardForUser(userId, false);
    if (guard.paused.length > 0 || guard.error) console.info(`[seller-hub-plans] пределы рекламы: на паузу ${guard.paused.length}${guard.error ? `, ошибка ${guard.error}` : ""}`);
  }
  return out;
}
