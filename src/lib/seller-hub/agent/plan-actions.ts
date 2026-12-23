import type { SupabaseClient } from "@supabase/supabase-js";
import { composeSnapshot } from "@/lib/seller-hub/sync/derive";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import { runAutopilot } from "./autopilot";
import { changeLines, pendingPlanProposals, type PlanProposalView } from "./plan-exec";
import { DOCS_RISK_TEXT } from "@/lib/seller-hub/card-documents";
import { refreshMissingDocs } from "@/lib/seller-hub/card-documents-cache";
import { loadScenarioProducts } from "./scenario-inputs";
import { adsStepProposal } from "./strategy-step-proposals";
import { askPlanStepsInTelegram } from "./plan-telegram";
import { syncAgentProposals, type ProposalSyncResult } from "./repository";
import { describePlanAction, programSteps, type Strategy, type StrategyState } from "./strategy";

/** То, что происходит с планом по кнопкам в его окне: переключатель «Агент делает сам», «Выполнить сейчас», «Не сейчас». */

const MARKETPLACE = "wildberries";
const FINDINGS = "seller_hub_ai_findings";
const PROPOSALS = "seller_hub_agent_proposals";

async function resync(db: SupabaseClient, userId: string): Promise<{ snapshot: SellerCatalogSnapshot; sync: ProposalSyncResult } | null> {
  const built = await composeSnapshot(new SyncStore(db), db, { userId, marketplaceId: MARKETPLACE });
  return built ? { snapshot: built.snapshot, sync: await syncAgentProposals(db, userId, built.snapshot) } : null;
}

/**
 * Пересчитать предложения после решения человека и сразу довести дело: в режиме «сам» выполнить подошедшие шаги,
 * иначе спросить в Telegram. Сбой не отменяет само решение.
 */
export async function applyPlanChange(db: SupabaseClient, userId: string): Promise<{ open: number | null; executed: number; failed: number }> {
  try {
    const built = await resync(db, userId);
    if (!built) return { open: null, executed: 0, failed: 0 };
    const auto = await runAutopilot({ db, userId, nowMs: Date.now() });
    await askPlanStepsInTelegram(db, userId, built.snapshot, Date.now());
    return { open: built.sync.open, executed: auto.executed, failed: auto.failed };
  } catch (e) {
    console.error("[seller-hub-agent] пересчёт после решения по плану не удался:", e instanceof Error ? e.message : String(e));
    return { open: null, executed: 0, failed: 0 };
  }
}

type PlanRow = { strategy: Strategy | null; strategy_state: StrategyState | null; owner_accepted: boolean; action_note: string | null };

async function readPlan(db: SupabaseClient, userId: string, id: string): Promise<PlanRow | null> {
  const { data } = await db.from(FINDINGS).select("strategy, strategy_state, owner_accepted, action_note").eq("id", id).eq("user_id", userId).maybeSingle();
  return (data as PlanRow | null) ?? null;
}

const saveState = (db: SupabaseClient, userId: string, id: string, state: StrategyState) => db.from(FINDINGS).update({ strategy_state: state }).eq("id", id).eq("user_id", userId);

export async function setPlanAutopilot(db: SupabaseClient, userId: string, id: string, on: boolean, docsRiskOk = false): Promise<{ ok: boolean; error?: string; executed?: number; failed?: number }> {
  const plan = await readPlan(db, userId, id);
  if (!plan || (on && !plan.owner_accepted)) return { ok: false, error: "Сначала примите план" };
  const { autoAllAt: _old, docsRiskOk: _seen, ...rest } = plan.strategy_state ?? {};
  void _old;
  void _seen;
  const state: StrategyState = on ? { ...rest, autoAllAt: new Date().toISOString(), ...(docsRiskOk ? { docsRiskOk: true } : {}) } : rest;
  const { error } = await db.from(FINDINGS).update({ autopilot: on, strategy_state: state }).eq("id", id).eq("user_id", userId);
  if (error) return { ok: false, error: "Не удалось сохранить" };
  if (!on) return { ok: true };
  const applied = await applyPlanChange(db, userId);
  return { ok: true, executed: applied.executed, failed: applied.failed };
}

export type PrepareResult = { ok: true; proposal: PlanProposalView } | { ok: false; error: string };

/** «Выполнить сейчас»: считает по свежим данным, что именно изменится. Ничего в кабинет не отправляет. */
export async function preparePlanStep(db: SupabaseClient, userId: string, id: string, stepIndex: number): Promise<PrepareResult> {
  const plan = await readPlan(db, userId, id);
  const state = plan?.strategy_state;
  const step = plan?.strategy?.steps?.[stepIndex];
  if (!plan || !plan.owner_accepted || state?.status !== "running") return { ok: false, error: "План сейчас не идёт: сначала примите его." };
  if (state.pausedAt) return { ok: false, error: "План на паузе. Нажмите «Продолжить план»." };
  if (!step?.action) return { ok: false, error: "Этот шаг делаете вы." };
  if (step.excluded) return { ok:false, error:"Шаг убран из плана." };
  if (state.doneSteps?.includes(stepIndex)) return { ok: false, error: "Этот шаг уже выполнен." };
  if (step.after && !state.doneSteps?.includes(step.after.step)) return { ok: false, error: `Сначала нужно выполнить шаг ${step.after.step + 1}: этот опирается на него.` };

  if (step.action.type === "characteristics_edit" || step.action.type === "content_edit") await refreshMissingDocs(db, userId);
  // Раньше отклонённое предложение по этому шагу человек просит снова: убираем срок ожидания.
  await db.from(PROPOSALS).update({ status: "expired", resolved_at: null }).eq("user_id", userId).eq("meta->strategy->>findingId", id).eq("meta->strategy->>stepIndex", String(stepIndex)).in("status", ["dismissed", "failed"]);
  await saveState(db, userId, id, { ...state, forcedSteps: [...new Set([...(state.forcedSteps ?? []), stepIndex])] });
  const built = await resync(db, userId);
  if (!built) return { ok: false, error: "Данные кабинета ещё загружаются. Попробуйте через минуту." };
  const proposal = (await pendingPlanProposals(db, userId, id)).find((p) => p.stepIndex === stepIndex);
  if (proposal) return { ok: true, proposal };

  const reason = built.sync.planSkips.find((x) => x.findingId === id && x.stepIndex === stepIndex)?.reason;
  await cancelPlanStep(db, userId, id, stepIndex, false);
  return { ok: false, error: reason ? `Сейчас этот шаг не нужен: ${reason.replace(/\.$/, "")}.` : "Сейчас этот шаг выполнить нельзя: цену меняли недавно или данные по товару ещё обновляются. Попробуйте позже." };
}

export type PlanStepPreview = { stepIndex: number; when: string; title: string; lines: string[]; warning?: string };

const rub = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`;

/** Что именно изменит программа по каждому своему шагу, по свежим данным. Только считает: ни предложений, ни записей. */
export async function previewPlanSteps(db: SupabaseClient, userId: string, id: string): Promise<PlanStepPreview[]> {
  const plan = await readPlan(db, userId, id);
  const { data: row } = await db.from(FINDINGS).select("nm_id, title").eq("id", id).eq("user_id", userId).maybeSingle();
  const strategy = plan?.strategy;
  const nmId = row?.nm_id ? String(row.nm_id) : "";
  if (!strategy || !nmId) return [];
  if (programSteps(strategy).some((ref) => ref.step.action.type === "characteristics_edit" || ref.step.action.type === "content_edit")) await refreshMissingDocs(db, userId);
  const built = await composeSnapshot(new SyncStore(db), db, { userId, marketplaceId: MARKETPLACE });
  if (!built) return [];
  const product = (await loadScenarioProducts(db, userId, built.snapshot, Date.now())).find((p) => p.nmId === nmId);
  if (!product) return [];
  return programSteps(strategy).map((ref) => {
    const action = ref.step.action;
    const when = ref.step.day === 0 ? "сразу" : ref.step.when || `через ${ref.step.day} дн.`;
    const base: PlanStepPreview = { stepIndex: ref.index, when, title: describePlanAction(action), lines: [] };
    if (action.type === "price") {
      const now = product.base != null && product.discount != null ? product.base * (1 - product.discount / 100) : null;
      const next = now != null ? now * (1 + ((action.direction === "raise" ? 1 : -1) * action.stepPercent) / 100) : null;
      return { ...base, lines: now != null && next != null && !ref.step.after ? [`Цена для покупателя: ${rub(now)} → около ${rub(next)}`] : [] };
    }
    const made = adsStepProposal({ ref, findingId: id, nmId, planTitle: String(row?.title ?? ""), goal: strategy.goal, product });
    if (!made.proposal) return base;
    const warning = (made.proposal.meta as { docsRisk?: boolean } | undefined)?.docsRisk ? DOCS_RISK_TEXT : undefined;
    return { ...base, title: made.proposal.title, lines: changeLines(made.proposal.facts, made.proposal.action), ...(warning ? { warning } : {}) };
  });
}

/** «Не сейчас»: шаг возвращается к своему сроку. */
export async function cancelPlanStep(db: SupabaseClient, userId: string, id: string, stepIndex: number, recount = true): Promise<void> {
  const plan = await readPlan(db, userId, id);
  const state = plan?.strategy_state;
  if (!state) return;
  await saveState(db, userId, id, { ...state, forcedSteps: (state.forcedSteps ?? []).filter((i) => i !== stepIndex) });
  if (recount) await resync(db, userId).catch((e) => console.error("[seller-hub-agent] пересчёт после «не сейчас» не удался:", e instanceof Error ? e.message : String(e)));
}
