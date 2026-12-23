import type { SupabaseClient } from "@supabase/supabase-js";
import { normalizeStoredStrategy, type Strategy, type StrategyState } from "./strategy";

export function exclusionError(plan: Strategy, state: StrategyState, index: number) {
  const step = plan.steps[index];
  if (!Number.isInteger(index) || !step || step.excluded) return "Этот шаг уже убран или не найден.";
  if (state.doneSteps?.includes(index) || state.stepLog?.[String(index)] || state.humanSteps?.[String(index)]?.status === "done") return "Шаг уже выполнен. Удаление не отменит действие в WB.";
  if (plan.steps.filter(s => !s.excluded).length <= 1) return "Остался один шаг. Чтобы остановить план, поставьте его на паузу.";
  const child = plan.steps.findIndex(s => !s.excluded && s.after?.step === index);
  if (child >= 0) return "Сначала уберите зависимый шаг №" + (child + 1) + ".";
  return null;
}

// Номера сохраняются для журнала, зависимостей и уже отправленных кнопок.
export async function excludeStep(db: SupabaseClient, userId: string, id: string, index: number) {
  const table = "seller_hub_ai_findings";
  const { data } = await db.from(table).select("strategy,strategy_state,status").eq("user_id", userId).eq("id", id).maybeSingle();
  const st = normalizeStoredStrategy(data?.strategy);
  if (!st || data?.status === "dismissed") return "План не найден.";
  const reason = exclusionError(st, data?.strategy_state ?? {}, index);
  if (reason) return reason;
  const proposals = () => db.from("seller_hub_agent_proposals");
  const inFlight = () => proposals().select("id").eq("user_id",userId).eq("meta->strategy->>findingId",id).eq("meta->strategy->>stepIndex",String(index)).eq("resolution_note","running").eq("status","open");
  const active = await inFlight();
  if (active.error || active.data?.length) return "Не удалось остановить шаг. Проверьте его статус в плане.";
  const steps = st.steps.map((s,i) => i === index ? {...s, excluded:true} : s);
  const plan = steps.filter(s => !s.excluded).map(s => ({step: s.when + ": " + s.step, by:s.by, action:null}));
  let save = db.from(table).update({ strategy:{...st,steps}, plan }).eq("user_id",userId).eq("id",id).eq("strategy",JSON.stringify(st));
  save = data?.strategy_state == null ? save.is("strategy_state",null) : save.eq("strategy_state",JSON.stringify(data.strategy_state));
  const result = await save.select("id").maybeSingle();
  if (result.error || !result.data) return "План изменился или недоступен. Обновите его и повторите попытку.";
  const expired = await proposals().update({status:"expired"}).eq("user_id",userId).eq("meta->strategy->>findingId",id).eq("meta->strategy->>stepIndex",String(index)).eq("status","open").is("resolution_note",null);
  if (expired.error) return "Шаг исключён. Обновите список ожидающих действий.";
  const running = await inFlight();
  if (running.error || running.data?.length) return "Шаг исключён из плана, но его выполнение могло уже начаться. Проверьте журнал.";
  return null;
}

export function removeRequest(text: string) {
  const m = text.trim().match(/^(?:пожалуйста[ ,]+)?(?:убери|удали|исключи|пропусти|не делай|не выполняй)\s+(?:шаг\s*№?\s*(\d+)|(\d+)(?:-?й)?\s+шаг)(?:\s+из плана)?[.!]?$/i);
  return m ? Number(m[1] ?? m[2]) - 1 : null;
}
