/** Данные для плана по одному товару из снимка кабинета. Те же источники и формулы, что у задач. */
import { knownFields, siblings, type CardQuality } from "./card-facts";
import { contentScore } from "@/lib/seller-hub/product-signal";
import { productUnitSaleEconomics } from "@/lib/seller-hub/product-unit-sale";
import { promoOffersForItem } from "@/lib/seller-hub/task-engine/promo";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import type { ComposeInput, Promo } from "./composer";

export type PlanTask = { nmId: string | null; title: string; evidence: Record<string, unknown> };

export type PlanCampaign = { campaignId: string; name: string; active: boolean; onlyThis: boolean; spend: number; orders: number };

export type PlanProduct = {
  nmId: string;
  title: string;
  input: ComposeInput;
  /** Цена до скидки продавца: до неё вырастет цена, если выйти из акции кнопкой. */
  basePrice?: number | null;
  campaigns: PlanCampaign[];
  /** Факты для ИИ: только то, что есть в кабинете. */
  facts: Record<string, unknown>;
};

/** Статус кампании WB «идут показы». */
const ACTIVE = 9;

export type OwnerLimits = Pick<ComposeInput, "forbid" | "floorCushion" | "minPrice" | "maxStepPct" | "minMarginPct">;

export function planProducts(snapshot: SellerCatalogSnapshot, tasks: PlanTask[], limits: OwnerLimits = {}, quality: Map<string, CardQuality> = new Map()): PlanProduct[] {
  const funnel = snapshot.funnel;
  const all = Object.values(funnel?.byNm ?? {});
  const total = (key: "selected" | "past") => all.reduce((a, x) => a + (x?.[key]?.orderCount ?? 0), 0);
  const stats = snapshot.adsStats?.campaigns ?? [];
  const campaignRows = snapshot.ads?.campaigns ?? [];

  return snapshot.items.flatMap((item) => {
    const nm = item.externalId?.trim();
    if (!nm) return [];
    const f = funnel?.byNm[nm];
    const fb = snapshot.feedbacks?.byNm[nm];
    const mine = tasks.filter((t) => t.nmId === nm);
    const ev = (key: string) => mine.map((t) => t.evidence[key]).find((v) => typeof v === "number") as number | undefined;
    // Дни запаса и число штук берём только из задачи «Запас скоро закончится»: у других задач свои «дни» с другим смыслом.
    const supply = mine.find((t) => typeof t.evidence.replenish_units === "number")?.evidence;
    const price = item.discountedPrice ?? item.price ?? null;

    // Кампании, где товар есть сейчас (так их видит и кнопка на сайте); расход берём из статистики за неделю.
    const campaigns: PlanCampaign[] = campaignRows.flatMap((c) => {
      const members = new Set((c.bids ?? []).map((x) => x.nmId));
      if (!members.has(nm)) return [];
      const own = stats.find((x) => x.advertId === c.id)?.byNm?.[nm];
      return [{ campaignId: c.id, name: c.name ?? "", active: c.status === ACTIVE, onlyThis: members.size === 1, spend: own?.spend ?? 0, orders: own?.orders ?? 0 }];
    });
    const running = campaigns.filter((c) => c.active);

    // Только акции, в которые кнопка действительно сможет войти или из которых сможет выйти.
    const promos: Promo[] = promoOffersForItem(snapshot, item).flatMap((o) => {
      const join = o.inPromo === false && o.cohort !== "loss" && (o.marginPromoPercent ?? 0) >= 5;
      return o.canManage && o.planPrice != null && (join || o.inPromo === true) ? [{ id: o.promoId, name: o.promoName, planPrice: o.planPrice, inAction: o.inPromo === true }] : [];
    });

    const periods = Object.entries(snapshot.realization?.periods ?? {}).map(([days, p]) => ({ days: Number(days), row: p.byNm[nm]?.current ?? null }));
    const restPrev = total("past") - (f?.past?.orderCount ?? 0);
    const unit = productUnitSaleEconomics({ realization: snapshot.realization, paidStorage: snapshot.paidStorage, nmId: nm, costPerUnit: null, taxRatePercent: null, currentPrice: price, stockFbo: item.stockFbo ?? null });
    const score = ev("content_score") ?? contentScore({ photos: item.imageUrls?.length ?? 0, hasVideo: Boolean(item.videoUrl), description: item.description ?? null, characteristicNames: item.characteristicNames ?? null, categoryCharcNames: item.categoryCharcNames ?? null, categoryCharcRequiredNames: item.categoryCharcRequiredNames ?? null, dimensions: item.dimensions ?? null }).score;

    const input: ComposeInput = {
      priceBuyer: price,
      cost: item.costPrice ?? null,
      periods,
      storagePerSale: unit?.s ?? 0,
      replenishUnits: (supply?.replenish_units as number | undefined) ?? null,
      coverDays: typeof supply?.cover_days === "number" ? supply.cover_days : null,
      stock: item.totalStock ?? null,
      sellerWarehouse: (item.stockFbo ?? 0) === 0,
      orders28: f?.selected?.orderCount ?? null,
      ordersPrev28: f?.past?.orderCount ?? null,
      opens28: f?.selected?.openCount ?? null,
      opensPrev28: f?.past?.openCount ?? null,
      cartPct: f?.selected?.addToCartPercent ?? null,
      cartPctPrev: f?.past?.addToCartPercent ?? null,
      orderPct: f?.selected?.cartToOrderPercent ?? null,
      orderPctPrev: f?.past?.cartToOrderPercent ?? null,
      avgPrice: f?.selected?.avgPrice ?? null,
      avgPricePrev: f?.past?.avgPrice ?? null,
      storeRatio: restPrev >= 30 ? (total("selected") - (f?.selected?.orderCount ?? 0)) / restPrev : null,
      negatives: fb?.windowNeg ?? 0,
      questions: (fb?.staleQuestions ?? []).filter((q) => !q.answered).length,
      contentScore: score,
      photos: item.imageUrls?.length ?? 0,
      hasVideo: Boolean(item.videoUrl),
      // Расход остановленной кампании уже не остановить: считаем только идущие.
      adSpend: running.reduce((a, c) => a + c.spend, 0),
      adOrders: running.reduce((a, c) => a + c.orders, 0),
      promos,
      photoScore: quality.get(nm)?.photo ?? null,
      textScore: quality.get(nm)?.text ?? null,
      siblings: siblings(snapshot.items, item),
      knownFields: knownFields(item),
      ...limits,
    };

    // Колебание средней цены меньше 5% — не причина: ИИ его не видит.
    const avgMoved = Math.abs((input.avgPrice ?? 0) / (input.avgPricePrev || 1) - 1) >= 0.05;
    // На нескольких корзинах доля заказов случайна: ИИ её не видит, чтобы не строить на ней выводы.
    const fewCarts = ((input.opens28 ?? 0) * (input.cartPct ?? 0)) / 100 < 10;
    const facts: Record<string, unknown> = {
      name: item.title, price, warehouse: input.sellerWarehouse ? "склад продавца" : "склад WB",
      orders_28d: input.orders28, orders_prev_28d: input.ordersPrev28, opens_28d: input.opens28, opens_prev_28d: input.opensPrev28,
      cart_pct: input.cartPct, cart_pct_prev: input.cartPctPrev, ...(fewCarts ? {} : { cart_to_order_pct: input.orderPct, cart_to_order_pct_prev: input.orderPctPrev }),
      ...(avgMoved ? { avg_order_price: input.avgPrice, avg_order_price_prev: input.avgPricePrev } : {}),
      stock: input.stock, rating: fb?.ratingAvg ?? null, unanswered_questions: input.questions, recent_negative_reviews: input.negatives,
      card_fill_score: input.contentScore, photo_quality_score: input.photoScore, text_quality_score: input.textScore, same_product_variants: input.siblings, photos: input.photos, video: input.hasVideo,
      ad_spend_7d: input.adSpend, ad_orders_7d: input.adOrders, promotions_available: promos, signals: mine.map((t) => t.title),
    };
    return [{ nmId: nm, title: item.title || nm, input, basePrice: item.price ?? null, campaigns, facts }];
  });
}
