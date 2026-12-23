"use client";

import { useRouter } from "next/navigation";
import { demoMode, withDemoJam, type DemoMode } from "@/lib/seller-hub/demo-jam";
import { jamEvents } from "@/lib/seller-hub/jam";
import { useEffect, useMemo, useRef, useState } from "react";
import { createBrowserClient } from "@/lib/supabase/client";
import styles from "./demo.module.css";
import { Menu } from "lucide-react";
import { MotionConfig } from "framer-motion";
import { hub, hubSans, hubSerif, hubType } from "@/components/seller-hub/hub-ui";
import { HUB_RAIL_COLLAPSED, HUB_RAIL_EXPANDED } from "@/components/seller-hub/hub-sidebar";
import { DemoChatsProvider } from "@/components/seller-hub/demo-context";
import { demoTasks } from "@/lib/seller-hub/demo-tasks";
import { WorkshopPage } from "@/components/workshop/workshop-page";
import { HubOverview } from "@/components/seller-hub/hub-overview";
import { HubCatalog } from "@/components/seller-hub/hub-catalog";
import { HubAgentsOverview } from "@/components/seller-hub/hub-agents-overview";
import { HubTasks } from "@/components/seller-hub/hub-tasks";
import { HubEvents } from "@/components/seller-hub/hub-events";
import { HubAnalytics } from "@/components/seller-hub/hub-analytics";
import { HubKnowledge } from "@/components/seller-hub/hub-knowledge";
import { HubAccount } from "@/components/seller-hub/hub-account";
import { HubFulfillment } from "@/components/seller-hub/hub-fulfillment";
import { HubDeliveries } from "@/components/seller-hub/hub-deliveries";
import { HubLogistics } from "@/components/seller-hub/hub-logistics";
import { HubPromotions } from "@/components/seller-hub/hub-promotions";
import { HubOrders } from "@/components/seller-hub/hub-orders";
import { HubAds } from "@/components/seller-hub/hub-ads";
import { SellerHubDemoContext } from "@/components/seller-hub/demo-context";
import { HubSidebar } from "@/components/seller-hub/hub-sidebar";
import { canonicalArea, sellerHubArea } from "@/lib/seller-hub/nav";
import { demoSnapshot, demoEvents, demoLogistics, DEMO_DATE } from "@/lib/seller-hub/demo-snapshot";
import type { SellerHubConnection } from "@/lib/seller-hub/types";
import type { SellerTask } from "@/lib/seller-hub/task-engine/types";
import type { AiFeedItem } from "@/lib/seller-hub/client-api";

const sections = ["overview", "events", "tasks", "agents", "catalog", "analytics", "orders", "ads", "knowledge", "integration", "deliveries", "logistics"] as const;
type Section = typeof sections[number];
const demoConnection: SellerHubConnection = { marketplaceId: "wildberries", apiKey: "", status: "active", verifiedAt: DEMO_DATE, sellerName: "Форма и быт" };
const noAiItems: AiFeedItem[] = [];


export function DemoCabinet({ workshop = false }: { workshop?: boolean }) {
  const router = useRouter();
  const [prefill, setPrefill] = useState<{ text: string; n: number } | null>(null);
  function prepareReply() {
    setPrefill({ text: "Покажи вопросы и отзывы без ответа. Подготовь черновики ответов без отправки покупателям.", n: Date.now() });
    setArea("agents");
  }
  const viewport = useRef<HTMLDivElement>(null);
  const [mobile, setMobile] = useState(false);
  const [area, changeArea] = useState<Section>("overview");
  const [mode, setMode] = useState<DemoMode>("off");
  function updateUrl(next: Section, value: DemoMode) {
    window.history.replaceState(null, "", "/demo/agent?area=" + next + "&jam=" + value);
  }
  function setArea(next: Section) {
    changeArea(next);
    updateUrl(next, mode);
  }
  const [collapsed, setCollapsed] = useState(true);
  const [base, setSnapshot] = useState(demoSnapshot);
  const [now] = useState(Date.now);
  const snapshot = useMemo(()=>withDemoJam(base,mode,now),[base,mode,now]);
  const events = useMemo(()=>[...jamEvents(snapshot,now), ...demoEvents],[snapshot,now]);
  const [account, setAccount] = useState("");
  useEffect(() => {
    try {
      const { data } = createBrowserClient().auth.onAuthStateChange((_event, session) => setAccount(session?.user.id ?? ""));
      return () => data.subscription.unsubscribe();
    } catch { /* Демо доступно гостям */ }
  }, []);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    setMode(demoMode(params.get("jam")));
    const next = params.get("area");
    if (sections.some(id => id === next)) changeArea(next as Section);
  }, []);
  const [catalogView, setCatalogView] = useState<"matrix" | "stocks">("matrix");
  const [tasks, setTasks] = useState(demoTasks);
  const isFulfillment = area === "orders" || area === "deliveries" || area === "logistics";
  const meta = sellerHubArea(area);
  function navigate(next: string) {
    if (!sections.some(id => id === next)) return;
    setPrefill(null);
    setMobile(false);
    setCollapsed(true);
    if (workshop) router.push("/demo/agent?area=" + next);
    else setArea(next as Section);
  }
  const sidebar = (drawer: boolean) => <HubSidebar demo collapsed={!drawer && collapsed}
    onToggleCollapsed={() => drawer ? setMobile(false) : setCollapsed(!collapsed)}
    area={workshop ? null : canonicalArea(area)} onAreaChange={navigate} />;
  const header = <header className={area === "catalog" ? "shrink-0 px-2 py-3 sm:px-3" : "pb-6 pt-1"}>
    <h1 className={hubType.h1} style={{ ...hubSerif, color: hub.text }}>{meta.title}</h1>
    {area !== "overview" && area !== "catalog" && meta.description && <p className="mt-0.5 max-w-2xl text-[14px] leading-[1.55]" style={{ color: hub.textSubtle }}>{meta.description}</p>}
  </header>;
  return <SellerHubDemoContext.Provider value><DemoChatsProvider key={account}><MotionConfig reducedMotion="user">
    <div data-hub-root className="flex h-[100dvh] overflow-hidden [&_a]:text-inherit" style={{ backgroundColor: hub.canvas, color: hub.text, accentColor: "var(--hub-forest)", ...hubSans }}>
      <div className="hidden h-full shrink-0 motion-safe:transition-[width] duration-300 lg:block" style={{ width: collapsed ? HUB_RAIL_COLLAPSED : HUB_RAIL_EXPANDED }}>{sidebar(false)}</div>
      {mobile && <div className="fixed inset-0 z-50 flex lg:hidden">
        <button aria-label="Закрыть меню" className="absolute inset-0 bg-black/45" onClick={() => setMobile(false)} />
        <div className="relative h-full" style={{ width: HUB_RAIL_EXPANDED }}>{sidebar(true)}</div>
      </div>}
      <main className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <div className="flex h-10 shrink-0 items-center gap-3 bg-[#e9f8d3] px-3 text-sm font-semibold text-[#23452d] lg:px-5">
          <button aria-label="Открыть меню" className="grid size-10 place-items-center lg:hidden" onClick={() => setMobile(true)}><Menu size={20} /></button>
          Демо
          {!workshop && <label className="ml-auto flex min-w-0 items-center gap-2">
            <span className="hidden text-xs font-normal sm:inline">Пример подписки WB</span>
            <select aria-label="Режим Джема в демо" value={mode}
              className="h-8 max-w-full cursor-pointer rounded-lg border border-[#23452d30] bg-white/85 px-2 text-sm"
              onChange={e=>{const value=demoMode(e.target.value);setMode(value);updateUrl(area,value);viewport.current?.scrollTo({top:0,behavior:"instant"})}}>
              <option value="off">Без Джема</option>
              <option value="active">Джем подключён</option>
              <option value="archive">Джем · архив</option>
            </select>
          </label>}
        </div>
        {!workshop && area === "catalog" && header}
        <div ref={viewport} key={workshop ? "workshop" : area} className={"min-h-0 min-w-0 flex-1 overflow-y-auto " + (workshop ? "pt-4" : area === "agents" ? "" : area === "catalog" ? "px-2 py-4 sm:px-3 lg:py-5" : "px-3 sm:px-4 lg:px-5 " + (area === "overview" ? "pt-1" : "py-4 lg:py-5"))}>
        {workshop ? <WorkshopPage /> : <>
        {["overview","events","tasks","integration"].includes(area) && header}
        <div className={area === "agents" ? styles.frame : "w-full space-y-4 pb-4"}>
        {area === "overview" && <HubOverview demo demoTasks={tasks} snapshot={snapshot} events={events} connection={demoConnection} eventsReady syncing={false} onSync={() => undefined} onNavigate={navigate} onOpenReviews={prepareReply} />}
        {area === "agents" && <HubAgentsOverview prefill={prefill} snapshot={snapshot} events={events} onTab={() => navigate("tasks")} onOpenTasks={() => navigate("tasks")} onOpenSection={navigate} onOpenKb={() => navigate("knowledge")} />}
        {area === "catalog" && <HubCatalog demo snapshot={snapshot} marketplaceId="wildberries" connected syncing={false} canSync={false} onSync={() => undefined} onOpenIntegration={() => setArea("integration")} view={catalogView} onViewChange={setCatalogView} onItemsUpdate={items => setSnapshot(current => ({ ...current, items }))} onAsk={text => { setPrefill(text ? { text, n: Date.now() } : null); setArea("agents"); }} />}
        {area === "tasks" && <HubTasks demo snapshot={snapshot} connected previewTasks={tasks} previewAiItems={noAiItems} onDemoTasksChange={setTasks} onItemsUpdate={items => setSnapshot(current => ({ ...current, items }))} onOpenPrices={() => { setCatalogView("matrix"); setArea("catalog"); }} onOpenStocks={() => { setCatalogView("stocks"); setArea("catalog"); }} onOpenSupplies={() => setArea("deliveries")} onOpenPromotions={() => setArea("ads")} onOpenAds={() => setArea("ads")} onOpenReviews={prepareReply} onOpenQuestions={prepareReply} />}
        {area === "events" && <HubEvents demo events={events} snapshot={snapshot} loading={false} error={false} connected onRetry={() => undefined} onItemsUpdate={items => setSnapshot(current => ({ ...current, items }))} onOpenPrices={() => setArea("catalog")} onOpenTasks={() => setArea("tasks")} onNavigate={target => { if (target.kind === "reviews") prepareReply(); else if (target.area) navigate(target.area); }} onDemoCreateTask={(event, text) => setTasks(current => [...current, { id: `task-${event.id}`, storeId: "demo", nmId: event.nmId, itemId: event.itemId, productTitle: event.productTitle, vendorCode: event.vendorCode, type: "TASK_FROM_EVENT", category: event.group === "ads" ? "sales" : "stock", severity: "important", title: text?.title ?? event.title, description: text?.description ?? event.detail, recommendation: "Проверьте событие.", actionType: "NONE", businessImpactType: "OPERATIONAL", status: "active", reason: "Задача создана из демонстрационного события.", evidence: {}, score: 80, sourceEventId: event.id, createdAt: DEMO_DATE, updatedAt: DEMO_DATE, snoozeUntil: null, resolvedAt: null, resolution: null } as SellerTask])} />}
        {area === "analytics" && <HubAnalytics key={mode} snapshot={snapshot} connected />}
        {area === "integration" && <HubAccount jamSnapshot={snapshot} connection={demoConnection} wbTokenDraft="" onWbTokenDraftChange={() => undefined} onPatch={() => undefined} onVerify={() => undefined} onSync={() => undefined} onDisconnect={() => undefined} verifying={false} syncing={false} error={null} notice={null} phase="idle" onOpenCatalog={() => setArea("catalog")} />}
        {isFulfillment && (
          <HubFulfillment tab={area} onTab={setArea} snapshot={snapshot} connected onOpenTasks={() => setArea("tasks")}>
            {fulfillment => {
              if (area === "deliveries") return <HubDeliveries snapshot={snapshot} connected fulfillment={fulfillment} />;
              if (area === "logistics") return <HubLogistics snapshot={snapshot} connected preview={demoLogistics} />;
              return <HubOrders snapshot={snapshot} connected />;
            }}
          </HubFulfillment>
        )}
        {area === "ads" && <HubAds snapshot={snapshot} connected onOpenAgents={() => setArea("agents")} promotions={<HubPromotions snapshot={snapshot} connected catalogItems={snapshot.items} />} onUpdate={campaigns => setSnapshot(current => ({ ...current, ads: current.ads ? { ...current.ads, campaigns, activeCount: campaigns.filter(c => c.status === 9).length, pausedCount: campaigns.filter(c => c.status === 4).length, totalCount: campaigns.length } : undefined }))} onOpenTasks={() => setArea("tasks")} />}
        {area === "knowledge" && <HubKnowledge />}
        </div>
        </>}
        </div>
      </main>
    </div>
  </MotionConfig></DemoChatsProvider></SellerHubDemoContext.Provider>;
}
