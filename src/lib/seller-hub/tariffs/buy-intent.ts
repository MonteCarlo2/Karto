import type { BillingView, Interval, PaidPlanId, TrialUnavailableReason } from "./checkout";

export type BuyIntent = "trial" | "plus" | "pro" | "plus-year" | "pro-year";
export type BuyRequest = { trial: true } | { plan: PaidPlanId; interval: Interval };

export function parseBuy(value: unknown): BuyIntent | null {
  return value === "trial" || value === "plus" || value === "pro" || value === "plus-year" || value === "pro-year"
    ? value
    : null;
}

export function billingBuyPath(intent: BuyIntent): string {
  return "/studio/seller-hub?account=billing&buy=" + intent;
}

export function showPlusTrial(year: boolean, userId: string | null | undefined, eligibleUserId: string | null): boolean {
  return !year && (userId === null || (userId !== undefined && userId === eligibleUserId));
}

export function resolveBuyIntent(intent: BuyIntent | null | undefined, billing: BillingView | null): BuyRequest | null {
  if (!intent || !billing?.ready) return null;
  if (intent === "trial") return billing.trial.available ? { trial: true } : null;
  const plan = intent.startsWith("pro") ? "pro" : "plus";
  const interval = intent.endsWith("-year") ? "year" : "month";
  const sub = billing.subscription;
  const renewing = sub.autoRenew && (sub.state === "paid" || sub.state === "grace");
  if (renewing && sub.plan === plan && sub.interval === interval) return null;
  return { plan, interval };
}

export const trialReasonText: Record<TrialUnavailableReason, string> = {
  no_cabinet: "Для пробы за 1 ₽ подключите кабинет Wildberries.",
  paying: "Проба недоступна, пока действует тариф выше «Старта».",
  used: "Проба уже использована в этом аккаунте.",
  cabinet_used: "Проба уже использована для этого кабинета Wildberries.",
  device_used: "Проба уже использована в этом браузере.",
  unavailable: "Сейчас не удалось проверить доступность пробы. Попробуйте позже.",
};

export function trialUnavailableMessage(billing: BillingView | null): string | null {
  if (!billing) return null;
  if (!billing.ready) return trialReasonText.unavailable;
  if (billing.trial.available) return null;
  return billing.trial.reason ? trialReasonText[billing.trial.reason] : "Проба для этого аккаунта сейчас недоступна.";
}
