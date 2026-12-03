/**
 * План программы в том виде, который понимает сайт: шаги по дням, действия программы (выполняются только после «да»
 * владельца и через ограничители цены), остальное делает человек.
 */
import type { PlanAction, Strategy, StrategyStep } from "@/lib/seller-hub/agent/strategy";
import { PRICE_STEP_UP } from "@/lib/seller-hub/fresh-expenses";
import type { Schedule, Step } from "./composer";
import type { PlanProduct } from "./from-snapshot";
import { planGoal } from "./goal";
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
  // Выход из акции кнопкой сбрасывает скидку продавца целиком: при большом скачке цены это делает человек.
  if (step.id === "promo_exit" && product.basePrice != null && product.input.priceBuyer != null && product.basePrice > product.input.priceBuyer * 1.1) return null;
  if (step.id === "promo_join" || step.id === "promo_exit") {
    const promo = product.input.promos.find((p) => step.text.includes(`«${p.name}»`));
    return promo ? { type: step.id, promoId: promo.id, reason } : null;
  }
  if (step.id === "fill_fields" && product.input.knownFields?.length) return { type: "characteristics_edit", changes: product.input.knownFields.slice(0, 5).map((f) => ({ charcId: f.charcId, value: f.value })), reason };
  if (step.id === "ad_test") return { type: "ads_create_test", reason, capRub: plan.skeleton.money?.profit && plan.skeleton.money.profit > 0 ? plan.skeleton.money.profit : 300 };
  return null;
}

const stop = (c: PlanProduct["campaigns"][number], reason: string): PlanAction => ({ type: c.onlyThis ? "ads_pause" : "ads_remove_nm", campaignId: c.campaignId, reason });
const PRICE_IDS = ["price_up", "price_down", "price_back"];

const FLOW: Partial<Record<Step["id"], StrategyStep["flow"]>> = { photos: "visual", main_photo: "visual", description: "description", reply_questions: "auto_replies", reply_reviews: "auto_replies" };

export function toStrategy(plan: WrittenPlan, product: PlanProduct): Strategy {
  const s: Schedule = plan.schedule;
  const steps: StrategyStep[] = [];
  /** Номер последнего ценового шага программы: от него зависят следующий шаг и возврат цены. */
  let priced: number | null = null;
  const orders = product.input.orders28 ?? 0;
  for (const step of s.steps) {
    const day = step.day - 1;
    // Дни на сайте считаются от принятия: метка шага и подпись должны совпадать.
    const when = day === 0 ? "сразу" : `через ${day} дн.`;
    // Возврат цены: программа предложит его, только если заказы так и не выросли.
    if (step.id === "follow_up" && step.text.includes("вернуть цену")) {
      const lowered = s.steps.filter((x) => x.id === "price_down" || x.id === "price_back");
      const [from, to] = lowered.length === 1 ? amounts(lowered[0]!.text) : [];
      const percent = from && to ? priceStep(from, to) : null;
      const action: PlanAction | null = percent && priced != null ? { type: "price", direction: "raise", stepPercent: percent, reason: step.why } : null;
      steps.push({ step: step.text, by: action ? "program" : "human", day, when, action, ...(action ? { after: { step: priced!, days: plan.skeleton.pause }, onlyIf: { metric: "orders_28d" as const, op: "<=" as const, value: orders } } : {}) });
      continue;
    }
    // Остановку пробной рекламы по расходу делает программа сама: отдельного шага для этого нет.
    if (step.id === "follow_up" && s.steps.some((x) => x.id === "ad_test") && step.text.includes("остановить её")) continue;
    if (step.id === "ad_pause") {
      for (const c of product.campaigns.filter((x) => x.active)) steps.push({ step: step.text, by: "program", day, when, action: stop(c, step.why) });
      continue;
    }
    const action = step.id === "follow_up" ? null : programAction(step, product, plan);
    const flow = action || step.id === "follow_up" ? undefined : FLOW[step.id];
    const isPrice = action != null && PRICE_IDS.includes(step.id);
    const second = isPrice && priced != null;
    steps.push({ step: step.text, by: action ? "program" : "human", day, when, action, ...(flow ? { flow } : {}), ...(second ? { after: { step: priced!, days: plan.skeleton.pause }, ...(step.id === "price_down" ? { onlyIf: { metric: "orders_28d" as const, op: "<=" as const, value: orders } } : {}) } : {}) });
    if (isPrice) priced = steps.length - 1;
    if (step.id === "ad_test" && action) {
      steps.push({ step: "Пополните созданную кампанию и запустите её. Когда она заработает, программа остановит её по пределу расхода, если заказов не будет.", by: "human", day, when, action: null });
    }
  }
  const sales = !s.checks.at(-1)?.text.includes("шаги выполнены");
  return {
    goal: planGoal(plan.skeleton, product),
    steps: steps.slice(0, 10),
    checks: s.checks.map((c) => ({ day: Math.max(1, c.day - 1), label: c.text, look: sales ? [{ metric: "orders_28d" as const, expect: "up" as const }, { metric: "cart_pct" as const, expect: "up" as const }, { metric: "opens_28d" as const, expect: "up" as const }] : [] })),
    success: [],
    guards: [],
    reviewAfterDays: s.durationDays,
    failNote: "",
    fallback: "",
    graceDays: 7,
  };
}
