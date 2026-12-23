/**
 * Тарифы «Агента»: единственное место в коде, где записаны цены и нормы.
 * Договорённости и их основания: docs/seller-hub/decisions.md. Менять только по решению владельца, сразу в обоих местах.
 */

export type PlanId = "start" | "plus" | "pro";

/** Один «месяц» тарифа: от числа оплаты до того же числа. key идёт в счётчики норм. */
export type Cycle = { key: string; startMs: number; endMs: number };

export type TariffPlan = {
  /** Нет: нормы считаются по календарному месяцу. */
  cycle?: Cycle;
  id: PlanId;
  name: string;
  priceRub: number;
  /** Цена за месяц при оплате за год. */
  yearMonthRub: number;
  products: number;
  /** «Старт» меряется сообщениями в день, платные тарифы месячным запасом. */
  agentPerDay: number | null;
  agentPerMonth: number | null;
  /** Сколько нашего расхода в месяц стоит запас агента. Клиенту не показывается. */
  agentReserveRub: number | null;
  replies: number;
  /** Кредиты в месяц; у «Старта» разовые. */
  creditsPerMonth: number | null;
  creditsOnce: number | null;
  seoPerDay: number | null;
  seoPerMonth: number;
  /** Созданий бренда в месяц (названия и логотип вместе); null: в тариф не входит. */
  brandPerMonth: number | null;
  /** Изменения цены и рекламы кнопкой в месяц; null: без отдельной нормы. */
  buttonChangesPerMonth: number | null;
  /** По скольким самым денежным товарам агент готовит планы; null: по всем в пределах тарифа. */
  planProducts: number | null;
};

/** Внутри одного создания бренда: запусков логотипа и подборок названий. */
export const BRAND_LOGO_TRIES = 3;
export const BRAND_NAME_RUNS = 10;

/** Средний расход на одно сообщение агенту, ₽: из него «около N сообщений». */
export const AGENT_MESSAGE_RUB = 0.75;

export const PLANS: Record<PlanId, TariffPlan> = {
  start: { id: "start", name: "Старт", priceRub: 0, yearMonthRub: 0, products: 50, agentPerDay: 5, agentPerMonth: null, agentReserveRub: null, replies: 20, creditsPerMonth: null, creditsOnce: 300, seoPerDay: null, seoPerMonth: 3, brandPerMonth: null, buttonChangesPerMonth: 5, planProducts: 3 },
  plus: { id: "plus", name: "Плюс", priceRub: 1990, yearMonthRub: 1690, products: 150, agentPerDay: null, agentPerMonth: 1000, agentReserveRub: 750, replies: 1000, creditsPerMonth: 3000, creditsOnce: null, seoPerDay: 10, seoPerMonth: 50, brandPerMonth: 5, buttonChangesPerMonth: null, planProducts: null },
  pro: { id: "pro", name: "Про", priceRub: 4990, yearMonthRub: 4190, products: 500, agentPerDay: null, agentPerMonth: 2500, agentReserveRub: 1875, replies: 3000, creditsPerMonth: 6000, creditsOnce: null, seoPerDay: 20, seoPerMonth: 150, brandPerMonth: 10, buttonChangesPerMonth: null, planProducts: null },
};

export const PLAN_ORDER: PlanId[] = ["start", "plus", "pro"];

export const isPlanId = (v: unknown): v is PlanId => v === "start" || v === "plus" || v === "pro";
