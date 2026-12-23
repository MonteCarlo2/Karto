import type { SupabaseClient } from "@supabase/supabase-js";
import { AUTO_REPLY_PACKAGES } from "@/lib/auto-replies-pricing";
import { CREDIT_PACKAGES } from "@/lib/credits-pricing";
import { isTariffKind } from "@/lib/seller-hub/tariffs/billing-server";
import { notifyUser, type NotifyDeps } from "@/lib/seller-hub/tariffs/notify";
import { FLOW_VOLUMES } from "@/lib/subscription";
import { getPayment, refundedInFull } from "@/lib/yookassa";

/**
 * Вернули деньги (из кабинета ЮKassa или нами) — забираем то, что за них выдано.
 * Платёж спрашиваем у самой ЮKassa: присланному уведомлению не верим. Забираем только при возврате всей суммы,
 * частичный возврат — договорённость с человеком, доступ он не трогает.
 */

export type RefundResult =
  | { status: "revoked" | "already" | "nothing" | "partial" | "unknown" }
  | { status: "retry" };

export const refundClaim = (paymentId: string) => `refund:${paymentId}`;

const TARIFF_HISTORY = /^(trial|tariff_)/;

const clamp = (index: unknown, length: number) => Math.min(length - 1, Math.max(0, Number(index) || 0));

/** Строка истории этого платежа: есть только если по нему что-то выдали. */
type Paid = { payment_id: string; payment_kind: string; paid_at: string };

/** Что отозвали, словами для человека. null: отзывать нечего. */
async function revoke(db: SupabaseClient, userId: string, paid: Paid, kind: string, tariffIndex: unknown): Promise<string | null> {
  const fail = (error: { message: string } | null) => {
    if (error) throw new Error(error.message);
  };

  if (isTariffKind(kind)) {
    const later = await db.from("influencer_payment_events").select("payment_id, payment_kind, paid_at").eq("user_id", userId);
    fail(later.error);
    // Вернули за старый срок, а новый оплачен отдельно: новый остаётся.
    const newer = ((later.data ?? []) as Paid[]).some((p) => p.payment_id !== paid.payment_id && TARIFF_HISTORY.test(p.payment_kind) && p.paid_at > paid.paid_at);
    if (newer) return null;
    const { error } = await db.from("seller_hub_tariffs").update({ plan: "start", period_end: null, trial_ends_at: null, auto_renew: false, next_charge_at: null, charge_attempts: 0, pending_charge_id: null, reminded: null, updated_at: new Date().toISOString() }).eq("user_id", userId);
    fail(error);
    return "Тариф отключён, вы на бесплатном «Старте». Больше ничего не спишется.";
  }

  const row = async (planType: string) => {
    const { data, error } = await db.from("user_subscriptions").select("plan_volume, flows_used").eq("user_id", userId).eq("plan_type", planType).maybeSingle();
    fail(error);
    return data as { plan_volume?: number; flows_used?: number } | null;
  };
  const setVolume = async (planType: string, volume: number) => fail((await db.from("user_subscriptions").update({ plan_volume: volume }).eq("user_id", userId).eq("plan_type", planType)).error);

  if (kind === "credits" || kind === "creative" || kind === "video_tokens") {
    const wallet = (await row("credits")) ?? (await row("video_tokens"));
    // Забираем только то, что ещё не потрачено: в минус не уводим.
    const take = Math.min(CREDIT_PACKAGES[clamp(tariffIndex, CREDIT_PACKAGES.length)]!.credits, Math.max(0, Number(wallet?.plan_volume ?? 0)));
    if (take > 0) fail((await db.rpc("consume_user_video_tokens", { p_user_id: userId, p_amount: take })).error);
    return take > 0 ? `Убрали ${take.toLocaleString("ru-RU")} неизрасходованных кредитов.` : "Кредиты из пакета уже израсходованы.";
  }
  if (kind === "auto_replies") {
    const pack = await row("auto_replies");
    if (pack) await setVolume("auto_replies", Math.max(0, Number(pack.plan_volume ?? 0) - AUTO_REPLY_PACKAGES[clamp(tariffIndex, AUTO_REPLY_PACKAGES.length)]!.replies));
    fail((await db.from("auto_reply_billing").update({ auto_renew: false, payment_method_id: null }).eq("user_id", userId)).error);
    return "Неизрасходованные ответы из пакета убраны, пакет сам не продлится.";
  }
  if (kind === "flow") {
    const flow = await row("flow");
    if (flow) await setVolume("flow", Math.max(Number(flow.flows_used ?? 0), Number(flow.plan_volume ?? 0) - FLOW_VOLUMES[clamp(tariffIndex, FLOW_VOLUMES.length)]!));
    return "Незапущенные потоки из пакета убраны.";
  }
  return null;
}

export async function processRefund(db: SupabaseClient, paymentId: string, deps: { get?: typeof getPayment; notify?: NotifyDeps } = {}): Promise<RefundResult> {
  if (!/^[A-Za-z0-9-]{10,64}$/.test(paymentId)) return { status: "unknown" };
  const fetched = await (deps.get ?? getPayment)(paymentId);
  if (!fetched.ok) return /not_found|^404/.test(fetched.error) ? { status: "unknown" } : { status: "retry" };
  const payment = fetched.data;
  const meta = payment.metadata ?? {};
  const userId = String(meta.user_id ?? meta.userId ?? "").trim();
  if (userId.length < 30) return { status: "unknown" };
  const refunded = Number(payment.refunded_amount?.value);
  if (payment.refunded_amount?.currency === "RUB" && Number.isFinite(refunded) && refunded > 0) {
    const { error } = await db.rpc("record_yookassa_refund", { p_payment_id: paymentId, p_refunded_rub: refunded });
    if (error) return { status: "retry" };
  }
  if (!refundedInFull(payment)) return { status: "partial" };

  const claim = await db.from("payment_processed").insert({ payment_id: refundClaim(paymentId) });
  if (claim.error?.code === "23505") return { status: "already" };
  if (claim.error) return { status: "retry" };

  try {
    const history = await db.from("influencer_payment_events").select("payment_id, payment_kind, paid_at").eq("payment_id", paymentId).maybeSingle();
    if (history.error) throw new Error(history.error.message);
    // Ничего не выдавали (например, рубль за повторную пробу): отзывать нечего.
    if (!history.data) return { status: "nothing" };
    const kind = String(meta.payment_kind ?? "").trim() || (String(meta.mode) === "1" ? "creative" : "flow");
    const what = await revoke(db, userId, history.data as Paid, kind, meta.tariffIndex);
    const rubles = Number(payment.amount?.value ?? 0).toLocaleString("ru-RU");
    await notifyUser(db, userId, { subject: `Вернули ${rubles} ₽`, lines: [`Вернули ${rubles} ₽ тем же способом, которым вы платили. Деньги обычно приходят за несколько дней.`, ...(what ? [what] : [])] }, deps.notify);
    return { status: what ? "revoked" : "nothing" };
  } catch (error) {
    console.error("[refund] не отозвано:", paymentId, error);
    await db.from("payment_processed").delete().eq("payment_id", refundClaim(paymentId));
    return { status: "retry" };
  }
}
