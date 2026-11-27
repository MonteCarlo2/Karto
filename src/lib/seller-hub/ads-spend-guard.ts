/**
 * Предел расхода пробной рекламы: «потратила столько без заказа, значит стоп». Чистые правила; выполнение в ads-autopilot.
 * Статистика WB приходит с задержкой, поэтому фактический расход может немного превысить предел.
 */

export type SpendGuard = {
  campaignId: string;
  /** Предел расхода без единого заказа, ₽. */
  capRub: number;
  /** С какого и по какой день (по Москве, ГГГГ-ММ-ДД) идёт проба. */
  since: string;
  until: string;
};

export type GuardStats = { spend: number; orders: number };

export type GuardDecision =
  | { guard: SpendGuard; action: "keep" }
  /** Проба кончилась хорошо: заказы есть, реклама остаётся, следить больше не нужно. */
  | { guard: SpendGuard; action: "release"; reason: string }
  | { guard: SpendGuard; action: "pause"; reason: string };

const rub = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`;

export function evaluateSpendGuard(guard: SpendGuard, stats: GuardStats | null, today: string): GuardDecision {
  // Статистика не прочиталась: ничего не решаем, вслепую рекламу не трогаем и слежку не снимаем.
  if (!stats) return { guard, action: "keep" };
  if (stats.orders > 0) {
    return today >= guard.until ? { guard, action: "release", reason: `Проба закончена: заказов из рекламы ${stats.orders}, расход ${rub(stats.spend)}` } : { guard, action: "keep" };
  }
  if (stats.spend >= guard.capRub) return { guard, action: "pause", reason: `Потрачено ${rub(stats.spend)} без единого заказа, предел ${rub(guard.capRub)}` };
  if (today > guard.until && stats.spend === 0) return { guard, action: "release", reason: "Проба закончена: кампания не расходовала денег" };
  if (today > guard.until) return { guard, action: "pause", reason: `Проба закончена без заказов, расход ${rub(stats.spend)}` };
  return { guard, action: "keep" };
}

export function parseSpendGuards(value: unknown): SpendGuard[] {
  const list = (value as { guards?: unknown } | null)?.guards;
  if (!Array.isArray(list)) return [];
  const day = /^\d{4}-\d{2}-\d{2}$/;
  return list.filter((g): g is SpendGuard => {
    const x = g as Partial<SpendGuard>;
    return typeof x?.campaignId === "string" && /^\d+$/.test(x.campaignId) && typeof x.capRub === "number" && x.capRub > 0 && typeof x.since === "string" && day.test(x.since) && typeof x.until === "string" && day.test(x.until);
  });
}
