/** Списания за видео-задачи: чтобы вернуть кредиты, если сервис принял задачу, но видео не сделал. */
import { createServerClient } from "@/lib/supabase/server";

export async function recordVideoCharge(charge: {
  taskId: string;
  userId: string;
  amount: number;
  kind: "balance" | "flow";
  sessionId?: string;
  /** Сколько из списанного пришло из запаса тарифа и за какой период. */
  fromTariff?: number;
  tariffPeriod?: string;
}): Promise<void> {
  if (charge.amount <= 0) return;
  const { error } = await createServerClient()
    .from("video_task_charges")
    .insert({ task_id: charge.taskId, user_id: charge.userId, amount: charge.amount, kind: charge.kind, session_id: charge.sessionId ?? null, ...(charge.fromTariff ? { from_tariff: charge.fromTariff, tariff_period: charge.tariffPeriod } : {}) });
  if (error) console.error("[video-charges] не записано списание:", charge.taskId, charge.amount, error.message);
}

/** Возвращает списанное один раз; повторные вызовы и чужие задачи дают 0. */
export async function refundVideoCharge(taskId: string, userId: string): Promise<number> {
  const { data, error } = await createServerClient().rpc("refund_video_task", { p_task: taskId, p_user: userId });
  if (error) {
    console.error("[video-charges] не удалось вернуть кредиты:", taskId, error.message);
    return 0;
  }
  return Number(data) || 0;
}
