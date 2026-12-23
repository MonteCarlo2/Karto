"use client";

import { type BillingView, cycleAt, TRIAL_PLAN } from "@/lib/seller-hub/tariffs/checkout";
import { PLAN_ORDER, PLANS, type PlanId } from "@/lib/seller-hub/tariffs/plans";
import { buildReport, daysBetween, type CardInfo, type PayMethod, type UsageReport } from "@/lib/seller-hub/tariffs/usage";
import { dayKey } from "@/lib/seller-hub/tariffs/limits";
import { hubSans } from "./hub-ui";
import { RING, SKIN } from "./hub-account-usage-skin";

/**
 * Показ раздела с выдуманными данными: любой тариф, проба и способ оплаты. Только на компьютере разработки, на сайте его нет.
 * Ничего не читает и не пишет: кнопки в показе меняют только картинку на экране.
 */

export const PREVIEW_ON = false;

export type PreviewPlan = "mine" | "trial" | PlanId;

export type PreviewPay = "mine" | "none" | PayMethod;

const BASE = { hasSavedCard: true, autoRenew: true, nextRenewAt: "2027-01-24T09:00:00Z", monthlyPriceRub: 990 };

export const DEMO_PAY: Record<Exclude<PreviewPay, "mine">, CardInfo> = {
  card: { ...BASE, method: "card", last4: "1234", brand: "Mir" },
  sbp: { ...BASE, method: "sbp", last4: null, brand: null },
  sberpay: { ...BASE, method: "sberpay", last4: null, brand: null },
  tpay: { ...BASE, method: "tpay", last4: null, brand: null },
  yoomoney: { ...BASE, method: "yoomoney", last4: null, brand: null },
  alfa: { ...BASE, method: "alfa", last4: null, brand: null },
  none: { hasSavedCard: false, autoRenew: false, last4: null, brand: null, nextRenewAt: null, monthlyPriceRub: 990 },
};

const SAMPLE: Record<PlanId | "trial", { agentRub: number; agent: number; reply: number; credits: number; seo: number; brand: number; actions: number; products: number; bought: number }> = {
  start: { agentRub: 0, agent: 5, reply: 17, credits: 120, seo: 3, brand: 0, actions: 4, products: 62, bought: 0 },
  trial: { agentRub: 190, agent: 0, reply: 60, credits: 140, seo: 3, brand: 0, actions: 0, products: 44, bought: 0 },
  plus: { agentRub: 270, agent: 0, reply: 420, credits: 1100, seo: 14, brand: 2, actions: 0, products: 118, bought: 12000 },
  pro: { agentRub: 1650, agent: 0, reply: 900, credits: 5400, seo: 46, brand: 9, actions: 0, products: 320, bought: 4500 },
};

/** Выдуманный месяц по дням, чтобы было видно, как выглядит заполненный график. */
function sampleRows(start: string, today: string) {
  return Array.from({ length: daysBetween(start, today) + 1 }, (_, i) => {
    const day = new Date(Date.parse(`${start}T00:00:00Z`) + i * 86_400_000).toISOString().slice(0, 10);
    const wave = [7, 12, 5, 16, 9, 3, 11][i % 7]!;
    return [
      ...Array.from({ length: wave }, () => ({ day, kind: "agent-chat", calls: 1, cost_usd: 0 })),
      { day, kind: "reply", calls: 8 + ((i * 13) % 29), cost_usd: 0 },
      ...Array.from({ length: i % 3 }, () => ({ day, kind: "seo-description", calls: 1, cost_usd: 0 })),
    ];
  }).flat();
}


/** Выдуманные подписка и история: чтобы видеть оплату до её открытия. */
export function sampleBilling(id: PlanId | "trial", nowMs: number, cancelled: boolean): BillingView {
  const at = (days: number) => new Date(nowMs + days * 86_400_000).toISOString();
  const method = { type: "bank_card", last4: "1234", brand: "Mir", bank: null };
  const trial = id === "trial";
  const free = id === "start";
  const plan = trial ? "plus" : id;
  return {
    ready: true,
    testMode: true,
    subscription: { state: free ? "free" : trial ? "trial" : "paid", plan, interval: free ? null : "month", periodEnd: free ? null : at(trial ? 5 : 24), autoRenew: !free && !cancelled, method: free ? null : method },
    trial: { available: free, ...(free ? {} : { reason: "paying" as const }) },
    payments: free ? [] : [{ id: "demo-1", title: trial ? "Проба «Плюса»" : `Тариф «${PLANS[plan].name}»`, amountRub: trial ? 1 : PLANS[plan].priceRub, paidAt: at(-2) }, ...(trial ? [] : [{ id: "demo-2", title: "Кредиты на фото и видео", amountRub: 590, paidAt: at(-31) }])],
  };
}

export function sampleReport(id: PlanId | "trial", nowMs: number, cancelled = false): UsageReport {
  // Как у настоящего человека: «месяц» начался в день оплаты, здесь 12 дней назад.
  const cycle = cycleAt(nowMs - (id === "trial" ? 2 : 12) * 86_400_000, nowMs);
  const plan = { ...(id === "trial" ? TRIAL_PLAN : PLANS[id]), cycle };
  const s = SAMPLE[id];
  const day = dayKey(nowMs);
  const month = cycle.key;
  const counters = new Map<string, number>([
    [`agent-day:${day}`, s.agent],
    [`reply:${month}`, s.reply],
    [`credits:${id === "start" ? "once" : month}`, s.credits],
    [`seo:${month}`, s.seo],
    [`seo:${day}`, 1],
    [`brand:${month}`, s.brand],
    [`action:${month}`, s.actions],
  ]);
  const report = buildReport({ plan, counters, agentRub: s.agentRub, products: s.products, boughtCredits: s.bought, pack: null, rows: sampleRows(dayKey(cycle.startMs), day), nowMs });
  if (id !== "trial") return report;
  const endsOn = new Date(nowMs + 5 * 86_400_000).toISOString().slice(0, 10);
  return { ...report, trial: { endsOn, days: 7, daysLeft: 5, nextPriceRub: PLANS.plus.priceRub, cancelled } };
}

const PAY_NAME: Record<PreviewPay, string> = { mine: "Мой способ", none: "Не привязан", card: "Карта", sbp: "СБП", sberpay: "SberPay", tpay: "T-Pay", yoomoney: "ЮMoney", alfa: "Alfa Pay" };

export function PreviewSwitch({ plan, onPlan, pay, onPay }: { plan: PreviewPlan; onPlan: (p: PreviewPlan) => void; pay: PreviewPay; onPay: (p: PreviewPay) => void }) {
  const chip = (on: boolean, label: string, click: () => void) => (
    <button key={label} type="button" onClick={click} aria-pressed={on} className={`h-8 rounded-full border px-3 text-[12.5px] font-medium ${RING}`} style={{ borderColor: on ? SKIN.ink : SKIN.line, color: on ? SKIN.ink : SKIN.muted }}>
      {label}
    </button>
  );
  const plans: Array<[PreviewPlan, string]> = [["mine", "Мои цифры"], ["trial", "Проба"], ...PLAN_ORDER.map((id): [PreviewPlan, string] => [id, PLANS[id].name])];
  return (
    <div className="rounded-[16px] border border-dashed px-4 py-3" style={{ ...hubSans, borderColor: SKIN.lineStrong }}>
      <p className="text-[12.5px]" style={{ color: SKIN.muted }}>
        Проверка, видно только на этом компьютере
      </p>
      <div className="mt-2 flex flex-wrap gap-1.5">{plans.map(([id, label]) => chip(plan === id, label, () => onPlan(id)))}</div>
      <div className="mt-1.5 flex flex-wrap gap-1.5">{(Object.keys(PAY_NAME) as PreviewPay[]).map((id) => chip(pay === id, PAY_NAME[id], () => onPay(id)))}</div>
    </div>
  );
}
