/**
 * План программы в том виде, который понимает сайт: шаги по дням, действия программы (выполняются только после «да»
 * владельца и через ограничители цены), остальное делает человек.
 */
import type { PlanAction, Strategy, StrategyStep } from "@/lib/seller-hub/agent/strategy";
import { PRICE_STEP_UP } from "@/lib/seller-hub/fresh-expenses";
import type { Schedule, Step } from "./composer";
import type { PlanProduct } from "./from-snapshot";
import type { WrittenPlan } from "./write";

/** Изменение цены, которое программа умеет делать: 3 или 5%. Остальное человек вводит сам по названным числам. */
function priceStep(from: number, to: number): 3 | 5 | null {
  const percent = (Math.abs(to - from) / from) * 100;
  if (Math.abs(percent - PRICE_STEP_UP * 100) <= 0.3) return 5;
  if (Math.abs(percent - 3) <= 0.3) return 3;
  return null;
}

const amounts = (text: string) => [...text.matchAll(/([\d\s  ]+)₽/g)].map((m) => Number(m[1]!.replace(/\D/g, ""))).filter((n) => n > 0);

function programAction(step: Step, product: PlanProduct, plan: WrittenPlan): PlanAction | null {
  const reason = step.why;
  if (step.id === "price_up" || step.id === "price_down" || step.id === "price_back") {
    const [from, to] = amounts(step.text);
    const percent = from && to ? priceStep(from, to) : null;
    return percent ? { type: "price", direction: step.id === "price_up" ? "raise" : "lower", stepPercent: percent, reason } : null;
  }
  if (step.id === "promo_join" || step.id === "promo_exit") {
    const promo = product.input.promos.find((p) => step.text.includes(`«${p.name}»`));
    return promo ? { type: step.id, promoId: promo.id, reason } : null;
  }
  if (step.id === "ad_pause") {
    const campaign = product.campaigns.find((c) => c.active);
    return campaign ? { type: campaign.onlyThis ? "ads_pause" : "ads_remove_nm", campaignId: campaign.campaignId, reason } : null;
  }
  if (step.id === "ad_test") return { type: "ads_create_test", reason, capRub: plan.skeleton.money?.profit && plan.skeleton.money.profit > 0 ? plan.skeleton.money.profit : 300 };
  return null;
}

const FLOW: Partial<Record<Step["id"], StrategyStep["flow"]>> = { photos: "visual", main_photo: "visual", description: "description", reply_questions: "auto_replies", reply_reviews: "auto_replies" };

export function toStrategy(plan: WrittenPlan, product: PlanProduct): Strategy {
  const s: Schedule = plan.schedule;
  const steps: StrategyStep[] = [];
  for (const step of s.steps) {
    const day = step.day - 1;
    const when = day === 0 ? "сразу" : `на ${step.day}-й день`;
    // Возврат цены: программа предложит его, только если заказы так и не выросли.
    if (step.id === "follow_up" && step.text.includes("вернуть цену")) {
      const priced = s.steps.filter((x) => x.id === "price_down" || x.id === "price_back" || x.id === "promo_join");
      const [from, to] = priced.length === 1 ? amounts(priced[0]!.text) : [];
      const percent = from && to && priced[0]!.id !== "promo_join" ? priceStep(from, to) : null;
      const action: PlanAction | null = percent ? { type: "price", direction: "raise", stepPercent: percent, reason: step.why } : null;
      steps.push({ step: step.text, by: action ? "program" : "human", day, when, action, ...(action ? { onlyIf: { metric: "orders_28d", op: "<=", value: product.input.orders28 ?? 0 } } : {}) });
      continue;
    }
    const action = step.id === "follow_up" ? null : programAction(step, product, plan);
    const flow = action || step.id === "follow_up" ? undefined : FLOW[step.id];
    steps.push({ step: step.text, by: action ? "program" : "human", day, when, action, ...(flow ? { flow } : {}) });
    if (step.id === "ad_test" && action) {
      steps.push({ step: "Пополните созданную кампанию и запустите её. Когда она заработает, программа остановит её по пределу расхода, если заказов не будет.", by: "human", day, when, action: null });
    }
  }
  const sales = !s.checks.at(-1)?.text.includes("шаги выполнены");
  return {
    goal: plan.title,
    steps: steps.slice(0, 10),
    checks: s.checks.map((c) => ({ day: c.day, label: c.text, look: sales ? [{ metric: "orders_28d" as const, expect: "up" as const }, { metric: "cart_pct" as const, expect: "up" as const }, { metric: "opens_28d" as const, expect: "up" as const }] : [] })),
    success: [],
    guards: [],
    reviewAfterDays: s.durationDays,
    failNote: "",
    fallback: "",
  };
}
