import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAiUsage } from "@/lib/seller-hub/agent/ai-usage";
import { consumeTariffCredits, OVER_CREDITS, readCounters, readPlan, replyNorm, takeNorm } from "@/lib/seller-hub/tariffs/limits";
import { getCreditBalance } from "@/lib/credits";
import { addMonths } from "@/lib/seller-hub/tariffs/checkout";
import { PACK_MONTHS } from "@/lib/subscription";
import { addAutoReplyBillingPeriod, autoReplyPackEndMs } from "@/lib/auto-replies-pricing";
import {
  fetchAutoReplySubscriptionInfo,
  type AutoReplySubscriptionInfo,
} from "@/lib/auto-replies-subscription-info";

export type { AutoReplySubscriptionInfo };
export { fetchAutoReplySubscriptionInfo };

export const AUTO_REPLY_INSUFFICIENT_BALANCE_MSG =
  "На балансе закончились ответы. Пополните пакет в разделе «Цена» на главной.";

export const AUTO_REPLY_CONSUME_FAILED_MSG =
  "Не удалось списать ответ. Попробуйте ещё раз.";

export async function getAutoReplyBalance(
  supabase: SupabaseClient,
  userId: string
): Promise<number> {
  const info = await fetchAutoReplySubscriptionInfo(supabase, userId);
  const plan = await readPlan(supabase, userId);
  if (!plan) return info.balance;
  // По тарифу: остаток нормы, затем купленные пакеты, затем ответы за кредиты.
  const norm = replyNorm(plan, Date.now());
  const counters = await readCounters(supabase, userId, [norm.period]);
  const left = counters ? Math.max(0, norm.limit - (counters.get(`reply:${norm.period}`) ?? 0)) : 0;
  return left + info.balance + Math.floor((await getCreditBalance(supabase, userId)) / OVER_CREDITS);
}

/**
 * Хватает ли хотя бы одного ответа. Списываем только после успешного результата (отправки или генерации):
 * сначала проверяем остаток этой функцией, потом делаем работу, потом consumeAutoReplyCredits. Так сбой не сжигает ответы.
 */
export async function hasAutoReplyCredit(supabase: SupabaseClient, userId: string, amount = 1): Promise<boolean> {
  if (amount <= 0) return true;
  try {
    return (await getAutoReplyBalance(supabase, userId)) >= amount;
  } catch {
    return false;
  }
}

export async function consumeAutoReplyCredits(
  supabase: SupabaseClient,
  userId: string,
  amount = 1
): Promise<{ ok: boolean; error?: string; code?: "insufficient_balance" | "rpc_error" }> {
  if (amount <= 0) return { ok: true };
  const used = async () => {
    // Учёт для тарифа. Этот файл виден и браузеру, поэтому пишем через переданный клиент базы, без серверного.
    await recordAiUsage(supabase, userId, { kind: "reply", calls: amount, costUsd: 0, nowMs: Date.now() }).catch(() => undefined);
    return { ok: true } as const;
  };

  const plan = await readPlan(supabase, userId);
  if (plan && (await takeNorm(supabase, userId, [replyNorm(plan, Date.now())], amount)).ok) return used();

  const { data, error } = await supabase.rpc("consume_auto_reply_credits", {
    p_user_id: userId,
    p_amount: amount,
  });

  if (error) {
    console.error("[auto-replies-balance] consume rpc:", error.message);
    return { ok: false, error: AUTO_REPLY_CONSUME_FAILED_MSG, code: "rpc_error" };
  }
  if (data !== true) {
    // Норма тарифа и пакеты кончились: ответ за кредиты.
    if (plan && (await consumeTariffCredits(supabase, userId, plan, OVER_CREDITS * amount)).ok) return used();
    return {
      ok: false,
      error: plan ? "Ответы закончились. Пополнить можно в «Кабинете и API», вкладка «Использование и оплата»." : AUTO_REPLY_INSUFFICIENT_BALANCE_MSG,
      code: "insufficient_balance",
    };
  }
  return used();
}

export interface ActivateAutoReplySubscriptionOpts {
  tariffIndex: number;
  autoRenew: boolean;
  paymentMethodId?: string | null;
  cardLast4?: string | null;
  cardBrand?: string | null;
  /** При автопродлении — предыдущий next_renew_at; следующее списание = +1 мес. от него (сохраняет 15:00). */
  billingAnchorIso?: string | null;
  /** Автопродление по расписанию: сброс лимита на объём пакета. Ручная покупка: докупка к остатку. */
  isScheduledRenewal?: boolean;
}

/** Зачисляет пакет ответов: с автопродлением на месяц, купленный разово на 12 месяцев. */
export async function activateAutoReplySubscription(
  supabase: SupabaseClient,
  userId: string,
  replies: number,
  opts: ActivateAutoReplySubscriptionOpts
): Promise<{ ok: boolean; error?: string }> {
  if (replies <= 0) return { ok: true };

  const now = new Date();
  const nowIso = now.toISOString();
  const anchor = opts.billingAnchorIso ? new Date(opts.billingAnchorIso) : now;
  const nextRenewAt = addAutoReplyBillingPeriod(
    Number.isFinite(anchor.getTime()) ? anchor : now
  );

  const { data: row } = await supabase
    .from("user_subscriptions")
    .select("id, plan_volume, period_start, expires_at")
    .eq("user_id", userId)
    .eq("plan_type", "auto_replies")
    .maybeSingle();

  const existingVolume = Math.max(0, Number((row as { plan_volume?: number } | null)?.plan_volume ?? 0));
  const existing = row as { period_start?: string; expires_at?: string | null } | null;
  const endedAt = autoReplyPackEndMs(existing?.period_start, existing?.expires_at);
  const active = endedAt > now.getTime();
  const monthly = opts.autoRenew || opts.isScheduledRenewal;
  const own = monthly ? nextRenewAt.getTime() : addMonths(now.getTime(), PACK_MONTHS);
  // Купленный остаток не укорачивается новой покупкой.
  const expiresAt = new Date(active && !opts.isScheduledRenewal ? Math.max(own, endedAt) : own).toISOString();

  let newVolume: number;
  if (opts.isScheduledRenewal) {
    newVolume = replies;
  } else if (active) {
    newVolume = existingVolume + replies;
  } else {
    newVolume = replies;
  }

  if (row) {
    const { error } = await supabase
      .from("user_subscriptions")
      .update({ plan_volume: newVolume, period_start: nowIso, expires_at: expiresAt })
      .eq("user_id", userId)
      .eq("plan_type", "auto_replies");
    if (error) {
      console.error("[auto-replies-balance] update:", error.message);
      return { ok: false, error: error.message };
    }
  } else {
    const { error } = await supabase.from("user_subscriptions").insert({
      user_id: userId,
      plan_type: "auto_replies",
      plan_volume: newVolume,
      period_start: nowIso,
      expires_at: expiresAt,
      flows_used: 0,
      creative_used: 0,
    });
    if (error) {
      console.error("[auto-replies-balance] insert:", error.message);
      return { ok: false, error: error.message };
    }
  }

  const saveCard = opts.autoRenew && Boolean(opts.paymentMethodId);
  const { error: billingErr } = await supabase.from("auto_reply_billing").upsert(
    {
      user_id: userId,
      tariff_index: opts.tariffIndex,
      auto_renew: opts.autoRenew,
      payment_method_id: saveCard ? (opts.paymentMethodId ?? null) : null,
      card_last4: saveCard ? (opts.cardLast4 ?? null) : null,
      card_brand: saveCard ? (opts.cardBrand ?? null) : null,
      period_start: nowIso,
      next_renew_at: nextRenewAt.toISOString(),
      updated_at: nowIso,
    },
    { onConflict: "user_id" }
  );
  if (billingErr) {
    console.warn("[auto-replies-balance] billing upsert:", billingErr.message);
  }

  return { ok: true };
}

/** @deprecated Используйте activateAutoReplySubscription — пакет месячный, не накопительный. */
export async function addAutoReplyCredits(
  supabase: SupabaseClient,
  userId: string,
  amount: number
): Promise<{ ok: boolean; error?: string }> {
  return activateAutoReplySubscription(supabase, userId, amount, {
    tariffIndex: 0,
    autoRenew: false,
  });
}
