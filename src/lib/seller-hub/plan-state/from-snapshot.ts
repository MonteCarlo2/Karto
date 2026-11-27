/** Данные для плана по одному товару из снимка кабинета. Те же источники и формулы, что у задач. */
import { contentScore } from "@/lib/seller-hub/product-signal";
import { productUnitSaleEconomics } from "@/lib/seller-hub/product-unit-sale";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import type { ComposeInput, Promo } from "./composer";

export type PlanTask = { nmId: string | null; title: string; evidence: Record<string, unknown> };

export type PlanCampaign = { campaignId: string; name: string; active: boolean; onlyThis: boolean; spend: number; orders: number };

export type PlanProduct = {
  nmId: string;
  title: string;
  input: ComposeInput;
  campaigns: PlanCampaign[];
  /** Факты для ИИ: только то, что есть в кабинете. */
  facts: Record<string, unknown>;
};

/** Статус кампании WB «идут показы». */
const ACTIVE = 9;

export function planProducts(snapshot: SellerCatalogSnapshot, tasks: PlanTask[]): PlanProduct[] {
  const funnel = snapshot.funnel;
  const all = Object.values(funnel?.byNm ?? {});
  const total = (key: "selected" | "past") => all.reduce((a, x) => a + (x?.[key]?.orderCount ?? 0), 0);
  const stats = snapshot.adsStats?.campaigns ?? [];
  const campaignRows = snapshot.ads?.campaigns ?? [];
  const terms = snapshot.promotionEntryTerms ?? {};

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

    const campaigns: PlanCampaign[] = stats.flatMap((c) => {
      const own = c.byNm?.[nm];
      const row = campaignRows.find((r) => r.id === c.advertId);
      const nms = Object.keys(c.byNm ?? {});
      if (!own) return [];
      return [{ campaignId: c.advertId, name: row?.name ?? "", active: row?.status === ACTIVE, onlyThis: nms.length === 1, spend: own.spend, orders: own.orders }];
    });

    const promos: Promo[] = (snapshot.promotions ?? []).flatMap((p) => {
      const term = terms[p.id]?.[nm];
      return p.type !== "auto" && term?.planPrice ? [{ id: String(p.id), name: String(p.name), planPrice: Number(term.planPrice), inAction: Boolean(term.inAction) }] : [];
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
      adSpend: campaigns.reduce((a, c) => a + c.spend, 0),
      adOrders: campaigns.reduce((a, c) => a + c.orders, 0),
      promos,
    };

    // Колебание средней цены меньше 5% — не причина: ИИ его не видит.
    const avgMoved = Math.abs((input.avgPrice ?? 0) / (input.avgPricePrev || 1) - 1) >= 0.05;
    const facts: Record<string, unknown> = {
      name: item.title, price, warehouse: input.sellerWarehouse ? "склад продавца" : "склад WB",
      orders_28d: input.orders28, orders_prev_28d: input.ordersPrev28, opens_28d: input.opens28, opens_prev_28d: input.opensPrev28,
      cart_pct: input.cartPct, cart_pct_prev: input.cartPctPrev, cart_to_order_pct: input.orderPct, cart_to_order_pct_prev: input.orderPctPrev,
      ...(avgMoved ? { avg_order_price: input.avgPrice, avg_order_price_prev: input.avgPricePrev } : {}),
      stock: input.stock, rating: fb?.ratingAvg ?? null, unanswered_questions: input.questions, recent_negative_reviews: input.negatives,
      content_score: input.contentScore, photos: input.photos, video: input.hasVideo,
      ad_spend_7d: input.adSpend, ad_orders_7d: input.adOrders, promotions_available: promos, signals: mine.map((t) => t.title),
    };
    return [{ nmId: nm, title: item.title || nm, input, campaigns, facts }];
  });
}
