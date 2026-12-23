import type { SupabaseClient } from "@supabase/supabase-js";
import { creditAutoReplyFromPayment, parseAutoRenewFromMetadata, parseAutoReplyRenewalFromMetadata } from "@/lib/auto-reply-payment-credit";
import { CREDIT_PACKAGES } from "@/lib/credits-pricing";
import { creditSubscription } from "@/lib/payment-credit";
import { parsePromoFromPaymentMetadata, recordPromoRedemption } from "@/lib/promo/record-redemption";
import { applyTariffPayment, isTariffKind, tariffClaim } from "@/lib/seller-hub/tariffs/billing-server";
import { FLOW_VOLUMES } from "@/lib/subscription";
import { capturePayment, getPayment, refundedInFull, type YooPayment } from "@/lib/yookassa";

/**
 * Начисление по платежу. Единственная дорога для уведомления ЮKassa и для возврата с оплаты.
 * Статус, сумму и получателя берём только из ответа самой ЮKassa на наш запрос: присланному телу не верим.
 */

export type ProcessResult =
  /** Начислено сейчас или уже было начислено раньше. */
  | { status: "done" | "already" }
  /** Не оплачен, отменён или чужой: начислять нечего. */
  | { status: "pending" | "canceled" | "foreign" | "unknown" }
  /** Проба по этой карте или кабинету уже была: рубль возвращён. */
  | { status: "trial_used" }
  /** Временный сбой: платёж не занят, повтор начислит. */
  | { status: "retry" };

export type ProcessDeps = {
  get?: typeof getPayment;
  capture?: typeof capturePayment;
};

export async function processPayment(db: SupabaseClient, paymentId: string, options: { expectedUserId?: string } = {}, deps: ProcessDeps = {}): Promise<ProcessResult> {
  if (!/^[A-Za-z0-9-]{10,64}$/.test(paymentId)) return { status: "unknown" };
  const fetched = await (deps.get ?? getPayment)(paymentId);
  // Нет такого платежа в нашем магазине: это не наш платёж, повторять незачем.
  if (!fetched.ok) return /not_found|"code"\s*:\s*"not_found"|^404/.test(fetched.error) ? { status: "unknown" } : { status: "retry" };
  let payment: YooPayment = fetched.data;
  const userId = String(payment.metadata?.user_id ?? payment.metadata?.userId ?? "").trim();
  if (userId.length < 30) return { status: "unknown" };
  if (options.expectedUserId && userId !== options.expectedUserId) return { status: "foreign" };
  const checkoutAmount = payment.metadata?.checkout_rub;
  if (payment.id !== paymentId || payment.amount?.currency !== "RUB") return { status: "unknown" };
  if (checkoutAmount !== undefined && (
    typeof checkoutAmount !== "string" || !/^\d+\.\d{2}$/.test(checkoutAmount) ||
    Number(checkoutAmount) !== Number(payment.amount?.value)
  )) return { status: "unknown" };

  if (payment.status === "waiting_for_capture") {
    const captured = await (deps.capture ?? capturePayment)(paymentId, payment.amount);
    if (!captured.ok) return { status: "retry" };
    payment = { ...payment, ...captured.data };
  }
  if (payment.status === "canceled") return { status: "canceled" };
  if (payment.status !== "succeeded") return { status: "pending" };
  // Деньги уже вернули, пока уведомление шло: выдавать нечего.
  if (refundedInFull(payment)) return { status: "canceled" };

  const kind = String(payment.metadata?.payment_kind ?? "").trim() || (String(payment.metadata?.mode) === "1" ? "creative" : "flow");
  const meta = payment.metadata ?? {};
  const amountRub = Number(payment.amount?.value ?? 0);
  if (payment.amount?.currency !== "RUB" || !Number.isFinite(amountRub) || amountRub <= 0) return { status: "unknown" };
  const tariffIndex = Number(meta.tariffIndex ?? 0);
  if (!Number.isInteger(tariffIndex) || tariffIndex < 0) return { status: "unknown" };
  const blogger = String(meta.blogger_code ?? "").trim().toLowerCase();
  const attribution = { blogger_code: blogger || null, blogger_source: blogger ? String(meta.blogger_source ?? "").trim().toLowerCase() || "unknown" : null };
  const testMode = typeof payment.test === "boolean" ? payment.test : null;
  const promo = parsePromoFromPaymentMetadata(meta);
  const savePromo = async () => {
    if (!promo) return;
    const redeemed = await recordPromoRedemption(db, { campaignId: promo.campaignId, userId, paymentId, amountPaidRub: amountRub, originalPriceRub: promo.originalRub, discountPercent: promo.discountPercent });
    if (!redeemed.ok && !redeemed.duplicate) console.warn("[payments] промокод не записан:", redeemed.error);
  };

  if (kind === "credits" || kind === "video_tokens" || kind === "creative") {
    const pack = Number.isInteger(tariffIndex) ? CREDIT_PACKAGES[tariffIndex] : undefined;
    if (!pack) return { status: "unknown" };
    const { data, error } = await db.rpc("credit_yookassa_pack", {
      p_payment_id: paymentId, p_user_id: userId, p_amount: pack.credits, p_amount_rub: amountRub,
      p_kind: kind, p_tariff_index: tariffIndex, p_blogger_code: attribution.blogger_code,
      p_blogger_source: attribution.blogger_source, p_test_mode: testMode, p_paid_at: payment.captured_at ?? null,
    });
    if (error || typeof data !== "boolean") return { status: "retry" };
    await savePromo().catch(() => console.warn("[payments] промокод не записан:", paymentId));
    return { status: data ? "done" : "already" };
  }

  const claimId = isTariffKind(kind) ? tariffClaim(paymentId) : paymentId;
  const claim = await db.from("payment_processed").insert({ payment_id: claimId });
  if (claim.error?.code === "23505") return { status: "already" };
  if (claim.error) return { status: "retry" };

  // Не получилось начислить: освобождаем платёж, иначе деньги списаны, а услуга потеряна.
  const release = async (): Promise<ProcessResult> => {
    await db.from("payment_processed").delete().eq("payment_id", claimId);
    return { status: "retry" };
  };

  try {
    if (isTariffKind(kind)) {
      const applied = await applyTariffPayment(db, payment, Date.now(), attribution);
      if (applied.ok) return { status: "done" };
      if (applied.reason === "trial_used") return { status: "trial_used" };
      if (applied.reason === "bad_payment") {
        console.error("[payments] платёж за тариф не разобран:", paymentId);
        return { status: "unknown" };
      }
      return release();
    }

    let result: { ok: boolean; error?: string };
    if (kind === "auto_replies") {
      const renewal = parseAutoReplyRenewalFromMetadata(meta);
      let anchor: string | null = null;
      let autoRenew = parseAutoRenewFromMetadata(meta);
      let paymentMethodId = payment.payment_method?.id ?? null;
      if (renewal) {
        const { data, error } = await db.from("auto_reply_billing").select("next_renew_at, auto_renew, payment_method_id").eq("user_id", userId).maybeSingle();
        if (error) return release();
        anchor = data?.next_renew_at ?? null;
        autoRenew = data?.auto_renew === true;
        paymentMethodId = autoRenew ? paymentMethodId ?? data?.payment_method_id ?? null : null;
      }
      result = await creditAutoReplyFromPayment(db, userId, tariffIndex, {
        autoRenew,
        paymentMethodId,
        paymentMethod: renewal && !autoRenew ? undefined : payment.payment_method,
        billingAnchorIso: anchor,
        isScheduledRenewal: renewal,
      });
    } else if (kind === "flow") {
      result = await creditSubscription(db, userId, "flow", FLOW_VOLUMES[Math.min(2, Math.max(0, tariffIndex))]!);
    } else {
      console.error("[payments] неизвестный вид платежа:", kind, paymentId);
      return { status: "unknown" };
    }
    if (!result.ok) {
      console.error("[payments] не начислено:", paymentId, result.error);
      return release();
    }

    const { error: eventError } = await db.from("influencer_payment_events").upsert({ payment_id: paymentId, user_id: userId, ...attribution, payment_kind: kind, amount_rub: amountRub, tariff_index: tariffIndex, test_mode: testMode, is_renewal: kind === "auto_replies" && parseAutoReplyRenewalFromMetadata(meta), ...(payment.captured_at ? { paid_at: payment.captured_at } : {}) }, { onConflict: "payment_id" });
    if (eventError) console.warn("[payments] платёж не записан в историю:", eventError.message);

    await savePromo().catch(() => console.warn("[payments] промокод не записан:", paymentId));
    return { status: "done" };
  } catch (error) {
    console.error("[payments] начисление прервалось:", paymentId, error);
    return release();
  }
}
