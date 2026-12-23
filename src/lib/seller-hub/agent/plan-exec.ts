import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentAction } from "@/lib/seller-hub/ads-agent-engine";
import { executeTgAction, inverseAction, type ExecDeps, type ExecResult } from "@/lib/telegram/action-exec";
import { resolveAgentProposal } from "./repository";
import { DOCS_RISK_TEXT } from "@/lib/seller-hub/card-documents";
import type { StrategyState } from "./strategy";

/**
 * Выполнение шага принятого плана на сервере. Один путь для трёх случаев: кнопка «Да, выполнить» в окне плана,
 * та же кнопка в Telegram и режим «Агент делает шаги сам». Итог записывается в план: что изменено, кем и можно ли вернуть.
 */

const TABLE = "seller_hub_agent_proposals";
const FINDINGS = "seller_hub_ai_findings";
/** Метка «уже выполняется»: второе нажатие или второй проход автопилота действие не повторят. */
const RUNNING = "running";

export type PlanStepBy = "you" | "telegram" | "auto";

export type PlanStepLog = {
  at: string;
  by: PlanStepBy;
  title: string;
  lines: string[];
  action: AgentAction;
  undo: AgentAction | null;
  undoneAt?: string;
};

export type PlanProposalView = { id: string; stepIndex: number; title: string; lines: string[]; effect: string; risk: "low" | "medium" | "high"; canUndo: boolean; /** Предупреждение, которое нельзя пропустить. */ warning?: string };

export type PlanExecResult = ExecResult & { canUndo?: boolean; title?: string; lines?: string[] };

type Row = { id: string; title: string; facts: unknown; effect: string | null; risk: string | null; action: AgentAction; meta: { strategy?: { findingId?: string; stepIndex?: number }; docsRisk?: boolean } | null };

const COLUMNS = "id, title, facts, effect, risk, action, meta";

/** Строки «что изменится»: без повтора текста самого шага, который человек уже видит выше. */
export function changeLines(facts: unknown, action: AgentAction): string[] {
  if (action.type === "characteristics") return action.changes.map((c) => `${c.name}: ${c.previous ?? "не заполнено"} → ${c.remove ? "очистить" : c.value}`);
  const list = Array.isArray(facts) ? (facts as unknown[]).filter((f): f is string => typeof f === "string") : [];
  const own = list.filter((f) => !f.startsWith("План «"));
  if (action.type === "price") return [`Цена для покупателя: ${Math.round(action.currentRub).toLocaleString("ru-RU")} ₽ → ${Math.round(action.targetRub).toLocaleString("ru-RU")} ₽`, `Скидка продавца ${action.discount}% остаётся`];
  return own.slice(0, 8);
}

const viewOf = (row: Row): PlanProposalView => ({
  id: String(row.id),
  stepIndex: row.meta?.strategy?.stepIndex ?? -1,
  title: row.title,
  lines: changeLines(row.facts, row.action),
  effect: row.effect ?? "",
  risk: row.risk === "high" ? "high" : row.risk === "medium" ? "medium" : "low",
  canUndo: inverseAction(row.action) != null,
  ...(row.meta?.docsRisk ? { warning: DOCS_RISK_TEXT } : {}),
});

/** Открытые предложения по шагам одного плана: то, что ждёт «да». */
export async function pendingPlanProposals(db: SupabaseClient, userId: string, findingId: string): Promise<PlanProposalView[]> {
  const { data, error } = await db.from(TABLE).select(COLUMNS).eq("user_id", userId).eq("status", "open").eq("meta->strategy->>findingId", findingId);
  if (error) throw new Error(`Шаги плана не прочитались: ${error.message}`);
  return ((data ?? []) as Row[]).map(viewOf);
}

async function writeStepLog(db: SupabaseClient, userId: string, findingId: string, update: (state: StrategyState) => StrategyState): Promise<void> {
  const { data } = await db.from(FINDINGS).select("strategy_state").eq("id", findingId).eq("user_id", userId).maybeSingle();
  if (!data) return;
  await db.from(FINDINGS).update({ strategy_state: update((data.strategy_state ?? {}) as StrategyState) }).eq("id", findingId).eq("user_id", userId);
}

async function docsRiskAccepted(db: SupabaseClient, userId: string, findingId: string | undefined): Promise<boolean> {
  if (!findingId) return false;
  const { data } = await db.from(FINDINGS).select("strategy_state").eq("id", findingId).eq("user_id", userId).maybeSingle();
  return (data?.strategy_state as StrategyState | null | undefined)?.docsRiskOk === true;
}

export type PlanExecDeps = { exec?: Partial<ExecDeps>; now?: () => number };

export async function executePlanProposal(db: SupabaseClient, userId: string, proposalId: string, by: PlanStepBy, deps: PlanExecDeps = {}): Promise<PlanExecResult> {
  const nowMs = (deps.now ?? Date.now)();
  // Одно условное обновление: действие выполняется ровно один раз, даже если нажали дважды или подоспел автопилот.
  const { data: claimed, error } = await db.from(TABLE).update({ resolution_note: RUNNING }).eq("id", proposalId).eq("user_id", userId).eq("status", "open").is("resolution_note", null).select(COLUMNS);
  if (error) throw new Error(`Шаг не взялся в работу: ${error.message}`);
  const row = (claimed ?? [])[0] as Row | undefined;
  if (!row) return { ok: false, message: "Этот шаг уже выполнен, выполняется или больше не актуален." };
  const release = () => db.from(TABLE).update({ resolution_note: null }).eq("id", proposalId).eq("user_id", userId).eq("status", "open");

  const target = row.meta?.strategy;
  if (target?.findingId && typeof target.stepIndex === "number") {
    const {data, error} = await db.from(FINDINGS).select("strategy").eq("id",target.findingId).eq("user_id",userId).maybeSingle();
    const step = data?.strategy?.steps?.[target.stepIndex];
    if (error || !step || step.excluded) {
      await release();
      return {ok:false, message:"Шаг исключён или план недоступен."};
    }
  }
  // Правку карточки без документов агент делает сам, только если владелец включал этот режим, видя предупреждение.
  if (by === "auto" && row.meta?.docsRisk && !(await docsRiskAccepted(db, userId, row.meta.strategy?.findingId))) {
    await release();
    return { ok: false, message: DOCS_RISK_TEXT };
  }

  let res: ExecResult;
  try {
    res = await executeTgAction(db, userId, row.action, { ...deps.exec, via: by === "you" ? "site" : by });
  } catch (e) {
    await release();
    throw e;
  }
  if (res.simulated) {
    await release();
    return res;
  }
  if (!res.ok) {
    // Нажал человек: шаг остаётся и его можно повторить. Автопилот не долбит WB по кругу.
    if (by === "auto") {
      await resolveAgentProposal(db, userId, proposalId, "failed", `Автопилот не смог выполнить: ${res.message}`, nowMs);
      const failed = row.meta?.strategy;
      if (failed?.findingId && typeof failed.stepIndex === "number") {
        const entry = { at: new Date(nowMs).toISOString(), message: res.message.replace(/\.$/, "").slice(0, 200) };
        await writeStepLog(db, userId, failed.findingId, (state) => ({ ...state, stepErrors: { ...(state.stepErrors ?? {}), [String(failed.stepIndex)]: entry } }));
      }
    } else await release();
    return res;
  }
  await resolveAgentProposal(db, userId, proposalId, "done", by === "auto" ? "Автопилот: шаг плана выполнен по правилам владельца" : by === "telegram" ? "Выполнено по «да» в Telegram" : "Выполнено из окна плана", nowMs);
  const undo = inverseAction(row.action) as AgentAction | null;
  const lines = changeLines(row.facts, row.action);
  const ref = row.meta?.strategy;
  if (ref?.findingId && typeof ref.stepIndex === "number") {
    const index = ref.stepIndex;
    const entry: PlanStepLog = { at: new Date(nowMs).toISOString(), by, title: row.title, lines, action: row.action, undo };
    await writeStepLog(db, userId, ref.findingId, (state) => ({ ...state, forcedSteps: (state.forcedSteps ?? []).filter((i) => i !== index), stepLog: { ...(state.stepLog ?? {}), [String(index)]: entry }, stepErrors: Object.fromEntries(Object.entries(state.stepErrors ?? {}).filter(([k]) => k !== String(index))) }));
  }
  return { ...res, canUndo: undo != null, title: row.title, lines };
}

/**
 * Откат шага: возвращает прежнее значение и ставит план на паузу, чтобы агент не сделал тот же шаг снова
 * и не выполнил следующий, который на него опирался.
 */
export async function undoPlanStep(db: SupabaseClient, userId: string, findingId: string, stepIndex: number, by: PlanStepBy, deps: PlanExecDeps = {}): Promise<PlanExecResult> {
  const nowMs = (deps.now ?? Date.now)();
  const { data } = await db.from(FINDINGS).select("strategy_state").eq("id", findingId).eq("user_id", userId).maybeSingle();
  const state = (data?.strategy_state ?? {}) as StrategyState;
  const entry = state.stepLog?.[String(stepIndex)];
  if (!entry) return { ok: false, message: "Не нашёл, что возвращать." };
  if (entry.undoneAt) return { ok: false, message: "Это изменение уже возвращено." };
  if (!entry.undo) return { ok: false, message: "Это действие вернуть автоматически нельзя." };
  const res = await executeTgAction(db, userId, entry.undo, { ...deps.exec, via: by === "you" ? "site" : by });
  if (!res.ok) return res;
  const at = new Date(nowMs).toISOString();
  await writeStepLog(db, userId, findingId, (s) => ({ ...s, ...(s.status === "running" && !s.pausedAt ? { pausedAt: at } : {}), stepLog: { ...(s.stepLog ?? {}), [String(stepIndex)]: { ...entry, undoneAt: at } } }));
  return { ok: true, message: "Вернул как было. План поставил на паузу, чтобы агент не повторил этот шаг." };
}
