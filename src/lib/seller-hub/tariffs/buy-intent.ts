import type { BillingView, Interval, PaidPlanId } from "./checkout";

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

export function trialUnavailableMessage(billing: BillingView | null): string | null {
  if (!billing) return null;
  if (!billing.ready) return "Сейчас не удалось проверить доступность пробы. Попробуйте позже.";
  if (billing.trial.available) return null;
  switch (billing.trial.reason) {
    case "no_cabinet": return "Подключите кабинет Wildberries, чтобы проверить доступность пробы за 1 ₽.";
    case "paying": return "Проба недоступна, пока действует тариф выше «Старта».";
    case "used": return "Проба уже использована этим аккаунтом, кабинетом Wildberries или устройством.";
    default: return "Проба для этого аккаунта сейчас недоступна.";
  }
}
