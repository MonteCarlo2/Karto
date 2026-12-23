import { buildFeedbacksSnapshot } from "./feedbacks/build-snapshot";
import type { SellerAdsStats, SellerCatalogItem, SellerCatalogSnapshot, SellerOrderRow, SellerRegionOrders, SellerWarehouseStocks } from "./types";
import type { SellerProductEvent } from "./event-engine/types";

const day = 86_400_000;
const today = Math.floor(Date.now() / day) * day;
const date = (ago: number) => new Date(today - ago * day).toISOString().slice(0, 10);
export const DEMO_DATE = date(0) + "T00:00:00.000Z";

const families = [
  { name: "Рюкзак городской для ноутбука", category: "Рюкзаки", code: "CITY", image: 3, variants: ["13 дюймов", "15 дюймов", "17 дюймов"], price: 2490, description: "Отдельный мягкий карман для ноутбука, наружный карман на молнии и регулируемые лямки." },
  { name: "Свеча соевая «Инжир»", category: "Свечи", code: "FIG", image: 2, variants: ["120 мл", "180 мл", "250 мл"], price: 690, description: "Соевый воск, хлопковый фитиль и аромат спелого инжира. Стеклянная банка с крышкой." },
  { name: "Рюкзак повседневный, графит", category: "Рюкзаки", code: "DAY", image: 4, variants: ["12 л", "16 л", "20 л"], price: 2190, description: "Водоотталкивающая ткань, боковые карманы и плотная спинка. Для города и коротких поездок." },
  { name: "Кашпо керамическое", category: "Кашпо", code: "POT", image: 1, variants: ["12 см", "14 см", "18 см"], price: 790, description: "Керамическое кашпо с матовой глазурью. Подходит для комнатных растений во внутреннем горшке." },
  { name: "Свеча в стекле «Кедр»", category: "Свечи", code: "CED", image: 5, variants: ["150 мл", "200 мл", "250 мл"], price: 890, description: "Древесный аромат кедра с тёплыми нотами смолы. Свеча в стекле для дома или подарка." },
];

const items: SellerCatalogItem[] = families.flatMap((family, group) => family.variants.map((variant, size) => {
  const index = group * 3 + size;
  const externalId = String(481901 + index);
  const price = family.price + size * (family.category === "Рюкзаки" ? 250 : 160);
  const discountPercent = [10, 15, 0, 20, 5][index % 5]!;
  const stockFbo = index === 8 ? 0 : 8 + (index * 29) % 163;
  const stockFbs = index === 8 ? 0 : 3 + (index * 7) % 21;
  const imageUrl = "/site/p" + family.image + ".webp";
  return {
    id: "demo-" + index, externalId, marketplaceId: "wildberries", title: family.name + ", " + variant,
    vendorCode: family.code + "-" + (size + 1), brand: "Форма и быт", category: family.category,
    description: family.description + " Вариант: " + variant + ".", imageUrl, imageUrls: [imageUrl],
    price, discountPercent, discountedPrice: Math.round(price * (100 - discountPercent) / 100),
    costPrice: Math.round(price * (0.32 + (index % 4) * 0.035)), stockFbo, stockFbs, totalStock: stockFbo + stockFbs,
    promotionIds: index < 6 ? ["501"] : index >= 9 ? ["502"] : [],
  };
}));

const orders: SellerOrderRow[] = Array.from({ length: 144 }, (_, i) => {
  const item = items[(i * 7 + Math.floor(i / 11)) % items.length]!;
  const status = i < 9 ? "new" : i < 18 ? "confirm" : i < 36 ? "complete" : i % 11 === 0 ? "cancel" : "complete";
  return {
    id: "demo-order-" + i, externalId: 950001 + i, nmId: Number(item.externalId), article: item.vendorCode,
    createdAt: new Date(today - (1 + Math.floor(i / 9)) * day + (19 - i % 9) * 3_600_000).toISOString(),
    price: item.discountedPrice, supplierStatus: status,
    wbStatus: status === "cancel" ? "canceled" : i >= 36 ? "sold" : "waiting", deliveryType: "FBS",
  };
});

const history = Array.from({ length: 90 }, (_, i) => {
  const orders = 21 + (i * 17 + i * i * 3) % 38 + (i % 7 >= 5 ? 16 : 0) + Math.floor(i / 14) * 3;
  const average = 1190 + (i * 37) % 323;
  return { date: date(90 - i), orders, revenue: orders * average, buyouts: Math.round(orders * (0.72 + (i % 5) * 0.035)) };
});
const daily = history.slice(-28);
const ordersTotal = daily.reduce((total, point) => total + point.orders, 0);
const revenueTotal = daily.reduce((total, point) => total + point.revenue, 0);

export function demoRegionOrders(days: number): SellerRegionOrders {
  const daily = history.slice(-Math.max(1, days)).map(row => ({
    date: row.date, orders: row.orders, cancelled: Math.floor(row.orders * 0.06), sum: row.revenue,
  }));
  const regions = [["Центральный", "Московская область"], ["Приволжский", "Республика Татарстан"], ["Северо-Западный", "Санкт-Петербург"]];
  const rows = items.flatMap((item, index) => regions.map(([district, region], regionIndex) => ({
    nmId: item.externalId, district: district!, region: region!,
    orders: Math.round(days * (0.22 + ((index * 3 + regionIndex) % 8) * 0.12)), cancelled: (index + regionIndex) % 4,
  })));
  return { loadedAt: DEMO_DATE, dateFrom: daily[0]?.date ?? date(1), dateTo: date(1), truncated: false, rows, daily };
}

const warehouseStocks: SellerWarehouseStocks = {
  loadedAt: DEMO_DATE,
  rows: items.flatMap(item => {
    const total = item.stockFbo ?? 0;
    const first = Math.round(total * 0.58);
    return [["Коледино", first], ["Электросталь", total - first]].map(([name, quantity], index) => ({
      nmId: item.externalId, warehouseId: index + 1, warehouseName: String(name), regionName: "Центральный",
      quantity: Number(quantity), inWayToClient: 0, inWayFromClient: 0,
    }));
  }),
};
export const demoLogistics = { stocks: warehouseStocks, regions: demoRegionOrders };

export function demoSupplyOrders(supplyId: string) {
  const selected = supplyId === "WB-GI-45110" ? orders.slice(9, 18) : orders.slice(18, 36);
  return selected.map(row => ({ id: row.externalId, createdAt: row.createdAt, nmId: row.nmId, article: row.article }));
}

const campaigns = items.filter((_, index) => index % 3 === 0).map((item, i) => ({
  id: String(712300 + i), name: item.title + (i % 2 ? " · Рекомендации" : " · Поиск"),
  status: i === 3 ? 4 : 9, statusLabel: i === 3 ? "На паузе" : "Активна",
  type: 9, paymentType: "cpm", budget: 2500 + i * 1500,
  placements: { search: i % 2 === 0, recommendations: i % 2 === 1 },
  bids: [{ nmId: item.externalId, searchRub: 210 + i * 25, recommendationsRub: 180 + i * 20 }],
}));

function adStats(offset: number): SellerAdsStats {
  return { loadedAt: DEMO_DATE, dateFrom: date(offset + 28), dateTo: date(offset + 1), campaigns: campaigns.map((campaign, i) => {
    const item = items[i * 3]!;
    const days = Array.from({ length: 28 }, (_, d) => {
      const views = 380 + ((d + offset) * 113 + i * 49) % 490;
      const clicks = Math.round(views * (0.027 + (d % 4) * 0.006));
      const orders = i === 1 && offset === 0 ? 0 : Math.round(clicks * (0.07 + (d % 3) * 0.03));
      return { date: date(offset + 28 - d), views, clicks, orders, spend: Math.round(views * (0.23 + i * 0.025)), orderSum: orders * (item.discountedPrice ?? 0), addToCart: Math.round(clicks * 0.21) };
    });
    const total = days.reduce((total, row) => ({ views: total.views + row.views, clicks: total.clicks + row.clicks, orders: total.orders + row.orders, spend: total.spend + row.spend, orderSum: total.orderSum + row.orderSum, addToCart: total.addToCart + row.addToCart }), { views: 0, clicks: 0, orders: 0, spend: 0, orderSum: 0, addToCart: 0 });
    return { advertId: campaign.id, ...total, days, byNm: { [item.externalId]: { name: item.title, ...total } } };
  }) };
}

const changes = [
  ["price_changed", "price", "Изменена цена", "В кабинете обновили цену выбранного варианта."],
  ["ad_bid_changed", "ads", "Обновлена ставка в поиске", "Ставку пересмотрели после проверки расходов и заказов."],
  ["card_description_changed", "content", "Уточнено описание карточки", "В описание добавили размеры и комплектацию."],
  ["orders_new", "orders", "Поступил заказ", "Новый заказ появился в очереди на сборку."],
  ["rating_changed", "reviews", "Изменился рейтинг товара", "Новая оценка покупателя появилась в карточке."],
  ["photos_changed", "content", "Обновлены фотографии", "В галерею карточки добавили снимок товара крупным планом."],
  ["discount_changed", "price", "Обновлена скидка", "В карточке появилась новая цена со скидкой."],
  ["card_characteristics_changed", "content", "Уточнены характеристики товара", "Обновили параметры варианта в карточке."],
] as const;

export const demoEvents: SellerProductEvent[] = Array.from({ length: 40 }, (_, index) => {
  const [kind, group, title, detail] = changes[index % changes.length]!;
  const item = items[(index * 7) % items.length]!;
  return { id: "demo-event-" + index, createdAt: new Date(today - (index + 1) * 14_400_000).toISOString(),
    kind, group, title, detail, severity: index % 7 === 0 ? "important" : "info",
    productTitle: item.title, vendorCode: item.vendorCode, nmId: item.externalId, itemId: item.id };
});

const feedbacks = buildFeedbacksSnapshot({
  nowIso: DEMO_DATE, dateFrom: date(180), dateTo: date(0), status: "ok",
  feedbacks: items.flatMap((item, i) => Array.from({ length: 40 + i }, (_, j) => {
    const complaint = j === 0 && i === 10;
    return {
      id: "review-" + i + "-" + j, nmId: item.externalId,
      rating: complaint ? 2 : (j % 10 < 9 - (i % 9) ? 4 : 5),
      createdAt: date(2 + j * 3) + "T10:00:00Z", answered: !complaint,
      answeredAt: complaint ? null : date(2 + j * 3) + "T12:00:00Z",
      text: complaint ? "Кашпо пришло со сколом на краю. Как оформить замену?" : "",
      pros: "", cons: "", orderStatus: null, state: null, imtId: null,
      parentFeedbackId: null, childFeedbackId: null, countsOnCard: true,
    };
  })),
  questions: [
    { nmId: items[1]!.externalId, text: "Поместится ли ноутбук 15,6 дюйма в отделение для ноутбука?" },
    { nmId: items[5]!.externalId, text: "На сколько часов горения рассчитана свеча объёмом 250 мл?" },
  ].map((question, i) => ({ ...question, id: "question-" + i, createdAt: date(i + 2) + "T12:00:00Z", answered: false, answeredAt: null })),
});

export const demoSnapshot: SellerCatalogSnapshot = {
  feedbacks,
  marketplaceId: "wildberries", syncedAt: DEMO_DATE, totalCount: items.length, items,
  analytics: { periodStart: date(28), periodEnd: date(1), ordersTotal, revenueTotal,
    buyoutsTotal: daily.reduce((total, point) => total + point.buyouts, 0), avgOrderValue: Math.round(revenueTotal / ordersTotal), currency: "RUB", daily },
  orders: { newCount: 9, inAssembly: 9, inDelivery: 18, delivered: orders.filter(row => row.wbStatus === "sold").length, canceled: orders.filter(row => row.wbStatus === "canceled").length, total: orders.length, orders },
  supplies: { openCount: 2, closedCount: 2, supplies: [
    { id: "WB-GI-45110", name: "Отгрузка в Коледино", done: false, type: "fbs", createdAt: date(1), ordersCount: 9 },
    { id: "45111", name: "Пополнение в Электростали", done: false, type: "fbw", createdAt: date(3), plannedAt: date(-2), quantity: 192, warehouseName: "Электросталь" },
    { id: "WB-GI-45072", name: "Отгрузка в Подольск", done: true, type: "fbs", createdAt: date(4), closedAt: date(3), ordersCount: 18 },
    { id: "45053", name: "Пополнение в Коледино", done: true, type: "fbw", createdAt: date(9), closedAt: date(7), quantity: 318, warehouseName: "Коледино" },
  ] },
  ads: { activeCount: 4, pausedCount: 1, totalCount: campaigns.length, accountNet: 12500, balance: 18400, campaigns },
  adsStats: adStats(0), adsStatsPrev: adStats(28),
  promotions: [
    { id: "501", name: "Уют дома", startAt: date(4), endAt: date(-6), participatingSkuCount: 6, participantNmIds: items.slice(0, 6).map(item => Number(item.externalId)), canManageProducts: false },
    { id: "502", name: "Находки недели", startAt: date(2), endAt: date(-9), participatingSkuCount: 6, participantNmIds: items.slice(9).map(item => Number(item.externalId)), canManageProducts: false },
  ],
  funnel: { loadedAt: DEMO_DATE, version: 2, status: "ok", dateFrom: date(28), dateTo: date(1),
    byNm: Object.fromEntries(items.map((item, i) => {
      const n = Math.floor(ordersTotal / items.length) + i - 7;
      const price = item.discountedPrice ?? 0;
      return [item.externalId, { orders: n, priorOrders: Math.round(n * 0.9), feedbackRating: 4.1 + (i % 9) / 10, ordersPerDay: n / 28, selected: { openCount: n * 20, cartCount: n * 4, orderCount: n, orderSum: n * price, buyoutCount: Math.round(n * 0.76), cancelCount: 3, avgOrdersCountPerDay: n / 28, avgPrice: price, addToCartPercent: 20, cartToOrderPercent: 25, buyoutPercent: 76 }, past: null }];
    })) },
};
