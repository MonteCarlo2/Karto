"use client";

import { Plug, RefreshCw } from "lucide-react";
import type { SellerHubAreaId } from "@/lib/seller-hub/nav";
import type { SellerCatalogSnapshot, SellerHubConnection } from "@/lib/seller-hub/types";
import { HubButton, HubEmptyState, HubPanel } from "./hub-ui";
import type { SellerProductEvent } from "@/lib/seller-hub/event-engine/types";
import { HubOverviewBoard } from "./hub-overview-board";
import type { SellerTask } from "@/lib/seller-hub/task-engine/types";

export function HubOverview({
  snapshot,
  events,
  eventsReady,
  connection,
  syncing,
  onSync,
  onNavigate,
  onOpenReviews,
  demo = false,
  demoTasks,
}: {
  snapshot?: SellerCatalogSnapshot;
  events?: SellerProductEvent[];
  /** false, пока лента событий ещё читается: «событий нет» в это время писать нельзя. */
  eventsReady?: boolean;
  connection: SellerHubConnection;
  syncing: boolean;
  onSync: () => void;
  onNavigate: (area: SellerHubAreaId) => void;
  onOpenReviews: () => void;
  /** Изолированный просмотр: не загружать данные авторизованного кабинета. */
  demo?: boolean;
  demoTasks?: SellerTask[];
}) {
  const items = snapshot?.items ?? [];
  const isConnected = connection.status === "active" && Boolean(connection.verifiedAt);
  const hasStaleSnapshot = !isConnected && items.length > 0;

  if (!isConnected || items.length === 0) {
    return (
      <HubPanel className="flex min-h-[calc(100dvh-220px)] flex-col">
        <HubEmptyState
          icon={isConnected ? <RefreshCw className="h-7 w-7" /> : <Plug className="h-7 w-7" />}
          title={
            isConnected
              ? "Кабинет подключён — осталась выгрузка"
              : hasStaleSnapshot
                ? "Кабинет не подключён"
                : "Подключите личный кабинет"
          }
          description={
            isConnected
              ? "Запустите выгрузку: KARTO соберёт заказы, продажи, остатки, рекламу и отзывы в один обзор."
              : hasStaleSnapshot
                ? "В браузере лежит прошлая выгрузка. Пока кабинет не подключён, эти цифры скрыты — иначе они выглядят как живые данные магазина."
                : "Вставьте API-токен Wildberries в разделе «Кабинет и API». После выгрузки здесь появятся заказы, продажи и баланс."
          }
          action={
            isConnected ? (
              <HubButton onClick={onSync} loading={syncing}>
                <RefreshCw className="h-4 w-4" />
                Выгрузить каталог
              </HubButton>
            ) : (
              <HubButton onClick={() => onNavigate("integration")}>
                <Plug className="h-4 w-4" />
                Перейти к подключению
              </HubButton>
            )
          }
        />
      </HubPanel>
    );
  }

  return (
    <HubOverviewBoard demo={demo} demoTasks={demoTasks} eventsReady={eventsReady} snapshot={snapshot} events={events} onNavigate={onNavigate} onOpenReviews={onOpenReviews} />
  );
}
