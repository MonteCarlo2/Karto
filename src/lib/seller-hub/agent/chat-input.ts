import {jamReport,searchSummary} from "../jam";
import type { SupabaseClient } from "@supabase/supabase-js";
import { listOrders } from "@/lib/seller-hub/orders/repository";
import { orderSummary, scheduleText } from "@/lib/seller-hub/orders/types";
import { buildStockAnalytics } from "@/lib/seller-hub/stock-analytics";
import { frozenPurchase } from "@/lib/seller-hub/product-signal";
import { moscowToday, readStoreMetricRows } from "@/lib/seller-hub/history/refresh";
import { storeSeries } from "@/lib/seller-hub/metric-history";
import { buildWeekCompare } from "@/lib/seller-hub/events-overview";
import { loadScenarioProducts } from "./scenario-inputs";
import { composeSnapshot } from "@/lib/seller-hub/sync/derive";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import { listSellerHubTasks } from "@/lib/seller-hub/task-engine/repository";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import type { runChatTurn } from "./chat-run";
import { ensureTariff } from "@/lib/seller-hub/tariffs/guard";
import { tariffProducts } from "@/lib/seller-hub/tariffs/products";

const MARKETPLACE = "wildberries";

export type ChatTurnInput = Pick<Parameters<typeof runChatTurn>[0], "products" | "tasksByNm" | "taskList" | "stockReport" | "cabinetExtra" | "catalog" | "campaigns">;

/**
 * Всё, что агенту нужно знать о магазине для ответа: товары с фактами, задачи, остатки, поручения, продажи по дням, реклама, акции, отзывы.
 * Один сборщик на сайт и на Telegram: ответы там и там строятся на одних и тех же данных. Только чтение из нашей базы, к WB не обращается.
 * null, если данные кабинета ещё не загружены.
 */
export async function buildChatInput(db: SupabaseClient, userId: string): Promise<{ input: ChatTurnInput; snapshot: SellerCatalogSnapshot } | null> {
  const built = await composeSnapshot(new SyncStore(db), db, { userId: userId, marketplaceId: MARKETPLACE });
  if (!built) return null;
  const nowMs = Date.now();
  const [everyProduct, tasks, plan] = await Promise.all([loadScenarioProducts(db, userId, built.snapshot, nowMs), listSellerHubTasks(userId, MARKETPLACE), ensureTariff(db, userId)]);
  // По тарифу агент разбирает самые продающиеся товары; список названий остаётся полным.
  const allowed = plan ? tariffProducts(built.snapshot, plan.products) : null;
  const products = allowed ? everyProduct.filter((p) => allowed.has(p.nmId)) : everyProduct;
  const tasksByNm = new Map<string, string[]>();
  for (const t of tasks) {
    if (!t.nmId || (t.status !== "active" && t.status !== "in_progress")) continue;
    tasksByNm.set(t.nmId, [...(tasksByNm.get(t.nmId) ?? []), t.title]);
  }
  const taskList = tasks
    .filter((t) => t.status === "active" || t.status === "in_progress")
    .map((t) => ({ id: t.id, nmId: t.nmId, title: t.title, severity: t.severity, category: t.category }));
  const stock = buildStockAnalytics(built.snapshot.stocksReport, built.snapshot.items);
  // Дни запаса по товару берём те же, что в «Остатках» и в карточке товара: отчёт WB по остаткам считает их иначе, и агент называл два разных срока.
  const ownDays = new Map(products.map((p) => [p.nmId, p.ai?.facts?.turnover_days]));
  const daysLeft = (r: { nmId?: string; saleRateDays: number | null }) => {
    const own = r.nmId ? ownDays.get(r.nmId) : undefined;
    const v = typeof own === "number" && Number.isFinite(own) ? own : r.saleRateDays;
    return v != null ? Math.round(v) : null;
  };
  const stockReport = stock
    ? {
        out_or_low_count: stock.rows.filter((r) => r.status === "out" || r.status === "low").length,
        overstock_count: stock.rows.filter((r) => r.status === "over").length,
        fewest_days_left: stock.rows.filter((r) => !r.noSales && daysLeft(r) != null).sort((a, b) => daysLeft(a)! - daysLeft(b)!).slice(0, 6).map((r) => ({ title: r.title.slice(0, 50), days_left: daysLeft(r), stock: r.stock })),
        most_overstocked: stock.rows.filter((r) => r.status === "over").sort((a, b) => (b.saleRateDays ?? 1e9) - (a.saleRateDays ?? 1e9)).slice(0, 6).map((r) => ({ title: r.title.slice(0, 50), days_left: daysLeft(r), stock: r.stock, no_sales: r.noSales })),
      }
    : undefined;
  const snap = built.snapshot;
  const ordersForChat = await (async () => {
    try {
      const list = await listOrders(db, userId);
      return list.filter((o) => o.status !== "done").slice(0, 20).map((o) => ({ id: o.id, title: o.title, what: orderSummary(o), when: scheduleText(o.schedule), status: o.status === "active" ? "идёт" : "на паузе", kind: o.kind, mode: o.mode, params: o.params, schedule: o.schedule, limits: o.limits }));
    } catch {
      return [];
    }
  })();
  // Заказы по дням из той же сохранённой истории воронки, что в «Событиях» и «Аналитике» (только чтение, к WB не обращаемся):
  // другой отчёт WB даёт чуть другие числа, и агент спорил бы с экраном.
  const dailySeries = await (async () => {
    try {
      const todayKey = moscowToday();
      const rows = storeSeries(await readStoreMetricRows(db, userId, todayKey))
        .filter((d) => d.orders != null && d.date < todayKey)
        .sort((x, y) => x.date.localeCompare(y.date));
      if (rows.length < 7) return null;
      const week = buildWeekCompare(rows.map((d) => ({ date: d.date, orders: d.orders, orderSum: d.orderSum })), todayKey);
      return {
        note: "Заказы по дням из воронки продаж WB, вместе с отменёнными: те же числа, что в разделах «События» и «Аналитика». Итог за 28 дней бери из store.orders_28d_total, дни не складывай.",
        daily_complete_days: rows.slice(-28).map((d) => ({ date: d.date, orders: d.orders ?? 0, revenue_rub: Math.round(d.orderSum ?? 0) })),
        last_7_complete_days: week ? { from: week.from, to: week.to, orders: week.orders, revenue_rub: Math.round(week.sum) } : null,
        previous_7_complete_days: week ? { orders: week.prevOrders, revenue_rub: Math.round(week.prevSum) } : null,
      };
    } catch {
      return null;
    }
  })();

  const cabinetExtra = {
    // Поручения владельца: чтобы агент мог ответить «что у меня запланировано» и не создавал дубли.
    standing_orders: ordersForChat,
    search_wb:(()=>{
      const report=jamReport(snap,Date.now(),true);
      if(!report)return undefined;
      const rows=Object.entries(report.rows);
      const named=new Map(snap.items.map(item=>[item.externalId,item.title]));
      const comparable=rows.filter(([id,r])=>(!allowed||allowed.has(id))&&r.position!=null);
      const describe=([nmId,r]:typeof comparable[number])=>({nmId,title:named.get(nmId)?.slice(0,80),
        position:r.position,previous:r.previous?.position,visibility:r.visibility,orders:r.orders,previous_orders:r.previous?.orders});
      const loss=(r:typeof comparable[number][1])=>r.previous?.position && r.position ? r.position-r.previous.position : 0;
      return {leaders:comparable.filter(([,r])=>r.position!<=10).sort((a,b)=>a[1].position!-b[1].position!).slice(0,10).map(describe),
        largest_drops:comparable.filter(([,r])=>loss(r)>0).sort((a,b)=>loss(b[1])-loss(a[1])).slice(0,10).map(describe),
        period:report.period,previous:report.prior,...searchSummary(report.rows),
        top10:rows.filter(([,r])=>r.position&&r.position<=10).length,top100:rows.filter(([,r])=>r.position&&r.position<=100).length,
        query_examples:rows.filter(([id,r])=>(!allowed||allowed.has(id))&&r.phrases?.length).slice(0,25).map(([nmId,r])=>({nmId,terms:r.phrases!.slice(0,3).map(p=>({query:p.text.slice(0,100),position:p.avgPosition,orders:p.orders}))}))};
    })(),
    orders_by_day: dailySeries,
    // Та же сумма, что «Зависший капитал» в разделе «Товары»: закупка штук сверх темпа продаж за 28 дней.
    frozen_capital_rub_by_cost: frozenPurchase(snap.items, snap.realization ?? null),
    frozen_capital_top_products_by_cost: snap.items
      .map((i) => ({ title: i.title.slice(0, 50), rub: frozenPurchase([i], snap.realization ?? null) ?? 0, stock: i.totalStock }))
      .filter((r) => r.rub > 0)
      .sort((a, b) => b.rub - a.rub)
      .slice(0, 6),
    // Одно число «за 7 дней»: по полным суткам, как в графике. Отчёт с неполным сегодняшним днём идёт, только если полных суток нет.
    sales_last_7_days: dailySeries?.last_7_complete_days ? null : snap.analytics ? { period: `${snap.analytics.periodStart} — ${snap.analytics.periodEnd}`, orders: snap.analytics.ordersTotal, revenue_rub: Math.round(snap.analytics.revenueTotal), avg_order_value_rub: snap.analytics.avgOrderValue != null ? Math.round(snap.analytics.avgOrderValue) : null, buyouts: snap.analytics.buyoutsTotal } : null,
    daily_sales_last_7_days: (snap.analytics?.daily ?? []).map((d) => ({ date: d.date, orders: d.orders, revenue_rub: Math.round(d.revenue) })),
    ads_last_7_days: snap.adsStats
      ? (() => {
          const names = new Map((snap.ads?.campaigns ?? []).map((c) => [String(c.id), c.name || `Кампания ${c.id}`]));
          const rows = snap.adsStats.campaigns.map((c) => ({ name: (names.get(c.advertId) ?? `Кампания ${c.advertId}`).slice(0, 40), spend_rub: Math.round(c.spend), orders: c.orders, order_sum_rub: Math.round(c.orderSum), drr_pct: c.orderSum > 0 ? Math.round((c.spend / c.orderSum) * 1000) / 10 : null }));
          const spend = rows.reduce((a, r) => a + r.spend_rub, 0);
          const sum = rows.reduce((a, r) => a + r.order_sum_rub, 0);
          return { period: `${snap.adsStats.dateFrom} — ${snap.adsStats.dateTo}`, spend_rub: spend, orders: rows.reduce((a, r) => a + r.orders, 0), order_sum_rub: sum, drr_pct: sum > 0 ? Math.round((spend / sum) * 1000) / 10 : null, campaigns: rows.sort((a, b) => b.spend_rub - a.spend_rub).slice(0, 6) };
        })()
      : null,
    unanswered_negative_reviews: Object.entries(snap.feedbacks?.byNm ?? {})
      .flatMap(([nm, st]) => st.staleNegatives.map((r) => ({ nmId: r.nmId || nm, rating: r.rating, date: r.createdAt.slice(0, 10), text: (r.cons || r.text || "").replace(/\s+/g, " ").slice(0, 240), answered: r.answered })))
      .sort((a, b) => b.date.localeCompare(a.date))
      .slice(0, 8),
    unanswered_reviews: snap.comms?.unansweredFeedbacks ?? null,
    unanswered_questions: snap.comms?.unansweredQuestions ?? null,
    promotions: (snap.promotions ?? []).slice(0, 8).map((p) => ({ name: p.name.slice(0, 60), starts: p.startAt ?? null, ends: p.endAt ?? null, products_in: p.participatingSkuCount ?? null })),
    supplies: snap.supplies ? { open: snap.supplies.openCount, closed: snap.supplies.closedCount } : null,
    // Список блокировок из отчёта WB «Скрытые товары»: null — отчёт ещё не получен, пустой список — заблокированных нет.
    cards_blocked_by_wb: snap.blockedCards ? snap.blockedCards.cards.slice(0, 20).map((c) => ({ nmId: c.nmId, title: (c.title || snap.items.find((i) => String(i.externalId) === c.nmId)?.title || c.vendorCode || c.nmId).slice(0, 60), reason: (c.reason ?? "").replace(/s+/g, " ").slice(0, 300) })) : null,
    fbs_orders: snap.orders ? { new: snap.orders.newCount, in_assembly: snap.orders.inAssembly, in_delivery: snap.orders.inDelivery, canceled: snap.orders.canceled } : null,
  };
  return {
    snapshot: built.snapshot,
    input: { products, tasksByNm, taskList, stockReport, cabinetExtra, catalog: built.snapshot.items.map((i) => ({ nmId: String(i.externalId), title: i.title })), campaigns: (built.snapshot.ads?.campaigns ?? []).map((c) => ({ id: String(c.id), name: c.name || `Кампания ${c.id}`, status: c.status ?? null, statusLabel: c.statusLabel ?? "", paymentType: c.paymentType ?? null, bids: (c.bids ?? []).map((b) => ({ nmId: b.nmId, searchRub: b.searchRub })), dailyLimit: c.dailyLimit ? { limitRub: c.dailyLimit.limitRub, carryOver: c.dailyLimit.carryOver } : null })) },
  };
}
