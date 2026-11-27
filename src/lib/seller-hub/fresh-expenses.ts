/**
 * Свежие расходы на одну продажу по отчёту реализации WB. Один расчёт для задач, карточки товара, диагностики и планов,
 * чтобы везде стояли одни и те же цифры. Берём самое короткое окно, где продаж уже достаточно: тарифы WB меняются,
 * среднее за 90 дней от них отстаёт.
 */

/** Меньше стольких продаж в окне расходы на одну продажу случайны. */
export const FRESH_MIN_SALES = 5;
/** Один шаг повышения цены. Тот же в задаче и в плане. */
export const PRICE_STEP_UP = 0.05;

export type ExpenseRow = { N?: number; S?: number; Pay?: number; L?: number; A?: number };

export type FreshExpenses = {
  days: number;
  sales: number;
  /** Логистика и приёмка на одну продажу, ₽. */
  logistics: number;
  acceptance: number;
  /** Какую долю цены продавца WB перечисляет. */
  share: number;
  /** Сколько перечислено в среднем на продажу в этом окне, ₽. */
  payout: number;
};

export function expensesOf(row: ExpenseRow | null | undefined, days: number): FreshExpenses | null {
  const sales = row?.N ?? 0;
  const revenue = row?.S ?? 0;
  const paid = row?.Pay ?? 0;
  if (!(sales > 0) || !(revenue > 0) || !(paid > 0)) return null;
  return { days, sales, logistics: (row!.L ?? 0) / sales, acceptance: (row!.A ?? 0) / sales, share: paid / revenue, payout: paid / sales };
}

export function freshExpenses(periods: Array<{ days: number; row: ExpenseRow | null | undefined }>): FreshExpenses | null {
  for (const p of [...periods].sort((a, b) => a.days - b.days)) {
    const v = expensesOf(p.row, p.days);
    if (v && v.sales >= FRESH_MIN_SALES) return v;
  }
  return null;
}

const rub = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`;

/** Первый шаг цены убыточного товара: на 5% вверх. Тот же в задаче и в плане. */
export function firstPriceStep(price: number): number {
  return Math.round(price * (1 + PRICE_STEP_UP));
}

export function raisePriceAdvice(price: number, breakEven: number): string {
  const first = firstPriceStep(price);
  if (first >= breakEven) return `Поднимите цену: ${rub(price)} → ${rub(first)}. Это выше ${rub(Math.ceil(breakEven))}, где убыток кончается.`;
  return `Поднимайте цену шагами по 5%: сейчас ${rub(price)} → ${rub(first)}. Без убытка выходит цена около ${rub(Math.ceil(breakEven))}.`;
}
