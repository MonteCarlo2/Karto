/**
 * Полное досье товара для составления плана (прототип). Чистая логика: на вход сохранённые данные кабинета, на выход
 * факты из одного источника на каждую тему и список расхождений. Деньги берутся из отчёта о реализации WB (фактические
 * начисления и списания), а не из расчётных оценок.
 */

export type MoneyRow = { N?: number; S?: number; Pay?: number; L?: number; A?: number; Pen?: number };
export type DeliveryRow = { D?: number; R?: number };

export type DossierInput = {
  item: {
    title?: string; description?: string | null; category?: string | null; price?: number | null; discountPercent?: number | null; discountedPrice?: number | null;
    totalStock?: number | null; stockFbs?: number | null; stockFbo?: number | null; imageUrls?: string[] | null; videoUrl?: string | null;
    dimensions?: { width?: number; height?: number; length?: number; weightKg?: number } | null;
    characteristics?: Array<{ name: string; value: string }> | null; categoryCharcCount?: number | null;
  };
  funnel?: { selected?: Record<string, number | null>; past?: Record<string, number | null>; feedbackRating?: number | null } | null;
  money?: { current?: MoneyRow | null; prior?: MoneyRow | null; delivery?: DeliveryRow | null; priorDelivery?: DeliveryRow | null } | null;
  feedback?: { ratingAvg?: number | null; reviewCount180?: number | null; windowNeg?: number | null; staleQuestions?: Array<{ text: string; answered: boolean }> | null; windowNegatives?: Array<{ text?: string }> | null } | null;
  ads?: { spend: number; views: number; clicks: number; orders: number } | null;
  /** Дни по возрастанию даты: цена продавца и скидка, как их видела программа. */
  priceDays: Array<{ date: string; price: number | null; discount: number | null }>;
  /** Себестоимость, введённая продавцом. */
  cost: number | null;
  /** Маржа, посчитанная алгоритмом задач, % — только чтобы заметить расхождение с фактом. */
  estimatedMarginPct: number | null;
  /** Скидка «было», на которую ссылается алгоритм событий. */
  suspectedDiscountFrom: number | null;
};

export type Economics = {
  sales: number; payoutPerSale: number; logisticsPerSale: number; buyoutPct: number | null;
  /** Прибыль или убыток на одну продажу после логистики и себестоимости. null — себестоимость неизвестна. */
  profitPerSale: number | null;
  /** Цена для покупателя, при которой прибыль была бы нулевой при нынешних расходах. */
  breakEvenPrice: number | null;
};

export type ProductDossier = {
  facts: Record<string, number | string | null>;
  card: { title: string; description: string; filled: Array<{ name: string; value: string }>; filledCount: number; totalCount: number | null; photos: number; hasVideo: boolean };
  questions: string[];
  priceHistory: Array<{ date: string; buyerPrice: number; discount: number }>;
  economics: Economics | null;
  priorEconomics: Economics | null;
  conflicts: string[];
};

/** Меньше стольких продаж за период — экономика на продажу случайна. */
export const MIN_SALES_FOR_ECONOMICS = 5;

const round = (v: number, d = 0) => Math.round(v * 10 ** d) / 10 ** d;
const n = (v: unknown): number | null => (typeof v === "number" && Number.isFinite(v) ? v : null);

export function economicsFrom(row: MoneyRow | null | undefined, delivery: DeliveryRow | null | undefined, cost: number | null): Economics | null {
  const sales = row?.N ?? 0;
  const revenue = row?.S ?? 0;
  const payout = row?.Pay ?? 0;
  if (!(sales > 0) || !(revenue > 0)) return null;
  const logistics = row?.L ?? 0;
  const storage = row?.A ?? 0;
  const payoutPerSale = payout / sales;
  const spentPerSale = (logistics + storage) / sales;
  const share = payout / revenue;
  const deliveries = delivery?.D ?? 0;
  return {
    sales,
    payoutPerSale: round(payoutPerSale),
    logisticsPerSale: round(logistics / sales),
    buyoutPct: deliveries > 0 ? round((sales / deliveries) * 100) : null,
    profitPerSale: cost == null ? null : round(payoutPerSale - spentPerSale - cost),
    breakEvenPrice: cost == null || !(share > 0) ? null : Math.ceil((spentPerSale + cost) / share),
  };
}

export function buildDossier(input: DossierInput): ProductDossier {
  const { item } = input;
  const economics = economicsFrom(input.money?.current, input.money?.delivery, input.cost);
  const priorEconomics = economicsFrom(input.money?.prior, input.money?.priorDelivery, input.cost);
  const sel = input.funnel?.selected ?? {};
  const past = input.funnel?.past ?? {};
  const buyerPrice = n(item.discountedPrice) ?? n(item.price);

  // История цены покупателя: только дни, когда она менялась.
  const priceHistory: ProductDossier["priceHistory"] = [];
  for (const d of input.priceDays) {
    if (d.price == null || d.discount == null) continue;
    const value = Math.round(d.price * (1 - d.discount / 100));
    const last = priceHistory.at(-1);
    if (!last || last.buyerPrice !== value) priceHistory.push({ date: d.date, buyerPrice: value, discount: d.discount });
  }

  const conflicts: string[] = [];
  if (economics && economics.sales < MIN_SALES_FOR_ECONOMICS) conflicts.push("Продаж в отчёте мало: расходы на одну продажу могут быть случайными.");
  if (economics?.profitPerSale != null && buyerPrice && input.estimatedMarginPct != null) {
    const actual = (economics.profitPerSale / buyerPrice) * 100;
    if (Math.abs(actual - input.estimatedMarginPct) > 10) {
      conflicts.push("Расчётная маржа в задаче расходится с фактическими списаниями WB: верим отчёту о реализации, оценку из задачи не используем.");
    }
  }
  if (input.suspectedDiscountFrom != null && priceHistory.length > 0 && !priceHistory.some((p) => p.discount === input.suspectedDiscountFrom)) {
    conflicts.push("Алгоритм событий называет прежнюю скидку, которой нет в истории цен: причиной её не считаем.");
  }

  const filled = (item.characteristics ?? []).map((c) => ({ name: c.name, value: String(c.value) }));
  const dim = item.dimensions;
  const volume = dim?.width && dim.height && dim.length ? round((dim.width * dim.height * dim.length) / 1000, 1) : null;
  const stock = n(item.totalStock);
  const orders = n(sel.orderCount);

  return {
    facts: {
      price_buyer: buyerPrice, discount_now: n(item.discountPercent),
      orders_28d: orders, orders_prev_28d: n(past.orderCount), opens_28d: n(sel.openCount), opens_prev_28d: n(past.openCount),
      carts_28d: n(sel.cartCount), carts_prev_28d: n(past.cartCount), cart_pct: n(sel.addToCartPercent), cart_pct_prev: n(past.addToCartPercent),
      cart_to_order_pct: n(sel.cartToOrderPercent), cart_to_order_pct_prev: n(past.cartToOrderPercent),
      avg_order_price: n(sel.avgPrice), avg_order_price_prev: n(past.avgPrice),
      stock, stock_own_warehouse: n(item.stockFbs), stock_wb_warehouse: n(item.stockFbo),
      stock_days: stock != null && orders != null && orders > 0 ? Math.round(stock / (orders / 28)) : null,
      cost: input.cost,
      sales_reported: economics?.sales ?? null, payout_per_sale: economics?.payoutPerSale ?? null, logistics_per_sale: economics?.logisticsPerSale ?? null,
      logistics_per_sale_prev: priorEconomics?.logisticsPerSale ?? null, buyout_pct: economics?.buyoutPct ?? null,
      profit_per_sale: economics?.profitPerSale ?? null, break_even_price: economics?.breakEvenPrice ?? null,
      volume_liters: volume, weight_kg: n(dim?.weightKg),
      rating: n(input.feedback?.ratingAvg), reviews_180d: n(input.feedback?.reviewCount180), negative_recent: n(input.feedback?.windowNeg),
      ad_spend_7d: input.ads?.spend ?? 0, ad_views_7d: input.ads?.views ?? 0, ad_clicks_7d: input.ads?.clicks ?? 0, ad_orders_7d: input.ads?.orders ?? 0,
    },
    card: {
      title: item.title ?? "", description: (item.description ?? "").slice(0, 1500), filled, filledCount: filled.length,
      totalCount: n(item.categoryCharcCount), photos: item.imageUrls?.length ?? 0, hasVideo: Boolean(item.videoUrl),
    },
    questions: (input.feedback?.staleQuestions ?? []).filter((q) => !q.answered).map((q) => q.text).slice(0, 5),
    priceHistory: priceHistory.slice(-8),
    economics,
    priorEconomics,
    conflicts,
  };
}
