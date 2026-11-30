/**
 * Что делать с планом товара на очередном пересчёте. Чистая логика: здесь решается, когда платить ИИ, а когда нет.
 */
import type { StrategyState } from "@/lib/seller-hub/agent/strategy";

export type StoredPlan = {
  status: string;
  signal_fp: string | null;
  owner_accepted: boolean | null;
  strategy_state: unknown;
  last_seen_at: string | null;
  algorithm_view: unknown;
};

export type PlanMeta = { plans?: string; rejected?: boolean; price?: number | null; required?: string[] };

export type Decision = "write" | "keep" | "revive" | "running";

const DAY = 86_400_000;
/** Чаще этого план без смены цены и обязательных действий не переписываем. */
export const REWRITE_PAUSE_DAYS = 3;
export const AFTER_FINISH_DAYS = 7;
export const AFTER_DISMISS_DAYS = 30;

/** Непринятый план прежней версии: его шаги выполнились бы по старым правилам, поэтому на экран он не попадает. */
export function isOutdatedPlan(row: { algorithm_view?: unknown; owner_accepted?: unknown }, version: string): boolean {
  const own = (row.algorithm_view as PlanMeta | null)?.plans;
  return Boolean(own) && own !== version && row.owner_accepted !== true;
}

export const isRunning = (row: Pick<StoredPlan, "owner_accepted" | "strategy_state">): boolean =>
  row.owner_accepted === true && ["running", "scheduled"].includes(String((row.strategy_state as StrategyState | null)?.status));

export function decidePlan(row: StoredPlan | undefined, next: { fingerprint: string; version: string; price: number | null; required: string[] }, nowMs: number): Decision {
  if (!row) return "write";
  if (isRunning(row)) return "running";
  const meta = (row.algorithm_view ?? {}) as PlanMeta;
  const age = (iso: string | null | undefined) => (iso && Number.isFinite(Date.parse(iso)) ? (nowMs - Date.parse(iso)) / DAY : Number.POSITIVE_INFINITY);
  // Скрытое владельцем не возвращаем и денег на него не тратим.
  if (row.status === "dismissed") return age(row.last_seen_at) < AFTER_DISMISS_DAYS ? "keep" : "write";
  const state = row.strategy_state as StrategyState | null;
  if (row.owner_accepted === true && state?.resolvedAt) return age(state.resolvedAt) < AFTER_FINISH_DAYS ? "keep" : "write";
  if (meta.plans !== next.version) return "write";
  const same = row.signal_fp === next.fingerprint;
  if (same) {
    if (row.status === "open" || meta.rejected) return "keep";
    return age(row.last_seen_at) < REWRITE_PAUSE_DAYS ? "revive" : "write";
  }
  // Мелкие колебания около порогов не переписывают план каждый пересчёт; смена цены или обязательных действий переписывает сразу.
  const important = meta.price !== next.price || (meta.required ?? []).join() !== next.required.join();
  return !important && age(row.last_seen_at) < REWRITE_PAUSE_DAYS ? "keep" : "write";
}
