"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import type { AutoRepliesMarketplaceId, AutoRepliesUsageId } from "@/lib/auto-replies/types";
import type { AutoRepliesMarketplaceSettings, AutoRepliesShopSettings } from "@/lib/auto-replies/settings-types";
import type { AnalyticsDataSource, AnalyticsPeriod } from "@/lib/auto-replies/inbox-analytics";
import {
  ANALYTICS_PERIOD_LABELS,
  computeInboxAnalytics,
  replyHistoryToAnalyticsItems,
} from "@/lib/auto-replies/inbox-analytics";
import {
  demoInboxItemsForMarketplace,
  shouldShowInboxDemo,
  type InboxReviewItem,
} from "@/lib/auto-replies/inbox-demo-data";
import { loadInboxClientCache } from "@/lib/auto-replies/inbox-client-cache";
import { listReplyHistory } from "@/lib/auto-replies/reply-history-store";
import {
  isMarketplaceLiveReady,
  syncMarketplaceInbox,
} from "@/lib/auto-replies/marketplace-live";
import { filterInboxItemsForMarketplace } from "@/lib/auto-replies/inbox-item-merge";
import { AnalyticsReport } from "./analytics-view";
import { HubGlassScope } from "@/components/seller-hub/hub-glass";
import { AnalyticsMotion, Card, EmptyNote, Segmented } from "@/components/seller-hub/hub-analytics-ui";
import { hub, hubSans, hubSerif, hubType } from "@/components/seller-hub/hub-ui";

const PERIODS: AnalyticsPeriod[] = ["day", "month", "quarter", "all"];

const MP_LOGO: Record<AutoRepliesMarketplaceId, string> = {
  wildberries: "/logos/marketplace-wildberries-app.png",
  ozon: "/logos/marketplace-ozon-app.png",
  yandex: "/logos/marketplace-yandex-market-app.png",
};

export function WorkspaceAnalytics({
  marketplaceId,
  marketplaceLabel,
  connectionOk,
  shopId,
  usage,
  mpSettings,
  shopSettings,
  brandName,
  active,
}: {
  marketplaceId: AutoRepliesMarketplaceId;
  marketplaceLabel: string;
  connectionOk: boolean;
  shopId: string;
  usage: AutoRepliesUsageId;
  mpSettings: AutoRepliesMarketplaceSettings;
  shopSettings: AutoRepliesShopSettings;
  brandName?: string | null;
  active?: boolean;
}) {
  const [period, setPeriod] = useState<AnalyticsPeriod>("month");
  const [dataSource, setDataSource] = useState<AnalyticsDataSource>("cabinet");
  const [items, setItems] = useState<InboxReviewItem[]>([]);
  const [isDemo, setIsDemo] = useState(false);
  const [historyTick, setHistoryTick] = useState(0);

  const liveReady = isMarketplaceLiveReady(marketplaceId, usage, mpSettings.connection);
  const showDemo = shouldShowInboxDemo(usage) || !liveReady;
  const textMode = dataSource === "text";

  const manualHistory = useMemo(() => {
    void historyTick;
    return listReplyHistory(shopId, marketplaceId);
  }, [shopId, marketplaceId, historyTick]);

  const manualItems = useMemo(
    () => replyHistoryToAnalyticsItems(manualHistory, marketplaceId),
    [manualHistory, marketplaceId]
  );

  const loadFromCache = useCallback(() => {
    const cached = loadInboxClientCache(shopId, marketplaceId, mpSettings.connection.apiKey);
    if (cached?.items.length) {
      setItems(filterInboxItemsForMarketplace(cached.items, marketplaceId));
      return true;
    }
    return false;
  }, [shopId, marketplaceId, mpSettings.connection.apiKey]);

  const refreshLive = useCallback(async () => {
    if (showDemo || !connectionOk) return;
    try {
      const result = await syncMarketplaceInbox({
        marketplaceId,
        connection: mpSettings.connection,
        tab: "semi",
        usage,
        shopSettings,
        mpSettings,
        brandName,
        sellerName: mpSettings.connection.sellerName ?? null,
      });
      setItems(filterInboxItemsForMarketplace(result.items, marketplaceId));
      setIsDemo(false);
    } catch {
      loadFromCache();
    }
  }, [marketplaceId, showDemo, connectionOk, mpSettings, shopSettings, usage, brandName, loadFromCache]);

  useEffect(() => {
    if (showDemo) {
      setItems(demoInboxItemsForMarketplace(marketplaceId));
      setIsDemo(true);
      return;
    }
    if (!loadFromCache()) setItems([]);
    setIsDemo(false);
  }, [marketplaceId, showDemo, loadFromCache]);

  useEffect(() => {
    if (!active || showDemo || !connectionOk) return;
    void refreshLive();
    const id = window.setInterval(() => void refreshLive(), 60_000);
    return () => window.clearInterval(id);
  }, [active, marketplaceId, showDemo, connectionOk, refreshLive]);

  useEffect(() => {
    if (!active) return;
    const bump = () => setHistoryTick((t) => t + 1);
    bump();
    window.addEventListener("focus", bump);
    return () => window.removeEventListener("focus", bump);
  }, [active, shopId, marketplaceId]);

  const analyticsItems = textMode ? manualItems : items;
  const analyticsDemo = textMode ? false : isDemo;

  const s = useMemo(
    () =>
      computeInboxAnalytics({
        items: analyticsItems,
        marketplaceId,
        period,
        isDemo: analyticsDemo,
      }),
    [analyticsItems, marketplaceId, period, analyticsDemo]
  );

  return (
    <HubGlassScope className="ar-flat min-h-full w-full flex-1 space-y-4 px-5 pb-20 pt-6 sm:px-7 sm:pt-7 lg:px-9">
      <AnalyticsMotion />
      <header className="flex flex-wrap items-center justify-between gap-x-8 gap-y-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <img src={MP_LOGO[marketplaceId]} alt="" className="h-11 w-11 shrink-0 object-contain" />
          <div className="min-w-0">
            <h1 className={hubType.h1} style={{ ...hubSerif, color: hub.text }}>
              Аналитика отзывов
            </h1>
            <p className="text-[13.5px]" style={{ ...hubSans, color: hub.textMuted }}>
              {textMode ? "По ответам, созданным вручную по тексту отзыва" : marketplaceLabel}
              {isDemo && !textMode ? " · пример данных" : ""}
            </p>
          </div>
        </div>
        <div className="flex min-w-0 max-w-full flex-wrap items-center gap-3">
          <Segmented<AnalyticsDataSource>
            layoutId="ar-analytics-source"
            label="Источник данных"
            value={dataSource}
            onChange={setDataSource}
            options={[
              { id: "cabinet", label: "Кабинет" },
              { id: "text", label: manualHistory.length > 0 ? `По тексту · ${manualHistory.length}` : "По тексту" },
            ]}
          />
          <Segmented<AnalyticsPeriod> layoutId="ar-analytics-period" size="sm" label="Период" value={period} onChange={setPeriod} options={PERIODS.map((p) => ({ id: p, label: ANALYTICS_PERIOD_LABELS[p] }))} />
        </div>
      </header>

      {!connectionOk && !showDemo && !textMode ? (
        <p className="rounded-xl px-4 py-3 text-[14px]" style={{ ...hubSans, backgroundColor: hub.warnSoft, color: hub.warn }}>
          Подключите кабинет в разделе «Кабинет и API» — статистика обновится сама.
        </p>
      ) : null}

      <div key={`${dataSource}-${period}-${marketplaceId}`} className="hub-fade-in">
        {!s.hasData ? (
          <Card>
            <EmptyNote title="За этот период отзывов нет">
              {textMode
                ? "Создайте ответы в режиме «По тексту» — они появятся здесь."
                : connectionOk || showDemo
                  ? `Выберите период побольше или откройте «Ответы»: ${marketplaceLabel} подтянется сам.`
                  : `Подключите ${marketplaceLabel} в разделе «Кабинет и API».`}
            </EmptyNote>
          </Card>
        ) : (
          <AnalyticsReport s={s} textMode={textMode} />
        )}
      </div>
    </HubGlassScope>
  );
}
