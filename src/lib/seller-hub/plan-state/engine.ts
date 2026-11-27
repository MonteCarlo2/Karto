/**
 * Состояние товара для планов (прототип, к сайту не подключён). Чистая логика без базы и сети.
 *
 * Идея: план привязан не к цифрам, а к состоянию. Цифры меняются каждый день, состояние — редко.
 * Проблема объявляется, только когда падение трудно объяснить случайностью (с учётом обычного разброса товара
 * и общего движения магазина, то есть сезона и распродаж площадки), открывается не с первого дня и закрывается
 * не с первого хорошего дня. Мало данных или нет остатка: молчим.
 */

export type DayFact = { date: string; opens: number; carts: number; orders: number; stock: number | null; discount: number | null };

export type Cause = "traffic" | "card" | "checkout" | "price_changed" | "unclear";

export type Verdict =
  | { kind: "no_data" }
  | { kind: "out_of_stock" }
  | { kind: "no_sales"; days: number; opens: number }
  | { kind: "drop"; window: number; actual: number; expected: number; chance: number; cause: Cause }
  | { kind: "watch"; window: number; actual: number; expected: number; chance: number }
  | { kind: "normal"; window: number; actual: number; expected: number };

export const RULES = {
  windows: [7, 14, 28] as const,
  /** Сколько заказов должно ожидаться в окне, чтобы о нём судить. Меньше — берём окно длиннее. */
  minExpected: 4,
  recovered: 0.8,
  baselineDays: 42,
  /** Падение настоящее, если случайно так бывает не чаще этой доли случаев и пропало не меньше этой части спроса. */
  dropChance: 0.02,
  dropShare: 0.4,
  watchChance: 0.1,
  noSalesDays: 28,
  /** Меньше стольких открытий за эти дни — товар просто не видят. */
  noSalesOpens: 60,
  openAfter: 3,
  closeAfter: 3,
  /** Границы поправки на общее движение магазина. */
  seasonMin: 0.6,
  seasonMax: 1.6,
};

const sum = (list: DayFact[], key: "opens" | "carts" | "orders") => list.reduce((s, d) => s + d[key], 0);
const inStock = (d: DayFact) => d.stock == null || d.stock > 0;

/** P(X <= k) для счётчика со средним mean и разбросом variance (отрицательное биномиальное; при variance≈mean — Пуассон). */
export function chanceAtMost(k: number, mean: number, variance: number): number {
  if (!(mean > 0)) return 1;
  const poisson = variance <= mean * 1.05;
  const r = poisson ? 0 : (mean * mean) / (variance - mean);
  const p = poisson ? 0 : r / (r + mean);
  let term = poisson ? Math.exp(-mean) : Math.pow(p, r);
  let total = term;
  for (let i = 1; i <= k; i += 1) {
    term *= poisson ? mean / i : ((r + i - 1) / i) * (1 - p);
    total += term;
  }
  return Math.min(1, total);
}

/** Отношение «сейчас / обычно» по всем товарам, кроме данного: сезон и общие акции не должны выглядеть бедой товара. */
export function storeFactor(recent: number, baseline: number, window: number, baselineDays: number): number {
  const expected = (baseline / baselineDays) * window;
  if (expected < 10) return 1;
  return Math.min(RULES.seasonMax, Math.max(RULES.seasonMin, recent / expected));
}

function causeOf(recent: DayFact[], base: DayFact[], window: number): Cause {
  const scale = window / base.length;
  const price = (list: DayFact[]) => {
    const v = list.map((d) => d.discount).filter((x): x is number => x != null);
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : null;
  };
  const was = price(base);
  const now = price(recent);
  if (was != null && now != null && Math.abs(was - now) >= 5) return "price_changed";
  const opensExpected = sum(base, "opens") * scale;
  const opens = sum(recent, "opens");
  if (opensExpected >= 20 && opens < opensExpected * 0.7) return "traffic";
  const cartRateWas = sum(base, "opens") > 0 ? sum(base, "carts") / sum(base, "opens") : 0;
  const cartsExpected = cartRateWas * opens;
  if (cartsExpected >= 5 && sum(recent, "carts") < cartsExpected * 0.7) return "card";
  const orderRateWas = sum(base, "carts") > 0 ? sum(base, "orders") / sum(base, "carts") : 0;
  const ordersExpected = orderRateWas * sum(recent, "carts");
  if (ordersExpected >= 3 && sum(recent, "orders") < ordersExpected * 0.6) return "checkout";
  return "unclear";
}

/** Оценка на конец последнего дня истории. history — по возрастанию даты, factor — движение остального магазина по окнам. */
export function judge(history: DayFact[], factor: (window: number) => number = () => 1): Verdict {
  const last = history[history.length - 1];
  if (!last) return { kind: "no_data" };
  if (!inStock(last)) return { kind: "out_of_stock" };

  const month = history.slice(-RULES.noSalesDays);
  if (month.length === RULES.noSalesDays && month.every(inStock) && sum(month, "orders") === 0) {
    return { kind: "no_sales", days: RULES.noSalesDays, opens: sum(month, "opens") };
  }

  // Смотрим все окна, где ожидается достаточно заказов: короткое замечает быстро, длинное — у редких продаж.
  const seen: Array<{ window: number; actual: number; expected: number; chance: number; base: DayFact[]; recent: DayFact[] }> = [];
  for (const window of RULES.windows) {
    const recent = history.slice(-window);
    // Дни без остатка не показывают спрос: их не берём ни в «сейчас», ни в «обычно».
    const base = history.slice(Math.max(0, history.length - window - RULES.baselineDays), history.length - window).filter(inStock);
    if (recent.length < window || base.length < 21) continue;
    if (!recent.every(inStock)) continue;
    const perDay = sum(base, "orders") / base.length;
    const expected = perDay * window * factor(window);
    if (expected < RULES.minExpected) continue;
    const dayVariance = base.reduce((s, d) => s + (d.orders - perDay) ** 2, 0) / Math.max(1, base.length - 1);
    const variance = expected * Math.max(1, perDay > 0 ? dayVariance / perDay : 1);
    const actual = sum(recent, "orders");
    seen.push({ window, actual, expected: Math.round(expected * 10) / 10, chance: chanceAtMost(actual, expected, variance), base, recent });
  }
  const shortest = seen[0];
  if (!shortest) return { kind: "no_data" };
  const calm: Verdict = { kind: "normal", window: shortest.window, actual: shortest.actual, expected: shortest.expected };
  // Свежие дни уже в норме: старый провал в длинном окне не повод для тревоги.
  if (shortest.actual >= shortest.expected * RULES.recovered) return calm;
  const bad = seen.find((v) => v.chance <= RULES.dropChance && v.actual <= v.expected * (1 - RULES.dropShare));
  if (bad) return { kind: "drop", window: bad.window, actual: bad.actual, expected: bad.expected, chance: bad.chance, cause: causeOf(bad.recent, bad.base, bad.window) };
  const doubt = seen.find((v) => v.chance <= RULES.watchChance);
  if (doubt) return { kind: "watch", window: doubt.window, actual: doubt.actual, expected: doubt.expected, chance: doubt.chance };
  return calm;
}

export type Problem = "drop" | "no_sales";
export type Tracker = { open: Problem | null; cause: Cause | null; bad: number; good: number };
export const NEW_TRACKER: Tracker = { open: null, cause: null, bad: 0, good: 0 };

/**
 * Память между днями против мигания. Открываем после нескольких «плохих» дней подряд.
 * Закрываем после нескольких дней в норме; «наблюдаем» не закрывает и не открывает. Нет остатка закрывает сразу:
 * это другая задача.
 */
export function step(t: Tracker, v: Verdict): Tracker {
  if (v.kind === "out_of_stock") return NEW_TRACKER;
  const problem: Problem | null = v.kind === "drop" ? "drop" : v.kind === "no_sales" ? "no_sales" : null;
  // Без продаж причины разные: товар не открывают или открывают и не берут.
  const cause: Cause | null = v.kind === "drop" ? v.cause : v.kind === "no_sales" ? (v.opens < RULES.noSalesOpens ? "traffic" : "card") : null;
  if (problem) {
    const bad = t.bad + 1;
    // Открытая причина не меняется день ото дня: план не должен переписываться из-за колебаний разбора.
    if (t.open === problem) return { ...t, bad, good: 0 };
    return bad >= RULES.openAfter ? { open: problem, cause, bad, good: 0 } : { ...t, bad, good: 0 };
  }
  if (v.kind === "watch") return { ...t, bad: 0, good: 0 };
  const good = t.good + 1;
  if (t.open && good >= RULES.closeAfter) return NEW_TRACKER;
  return { ...t, bad: 0, good };
}
