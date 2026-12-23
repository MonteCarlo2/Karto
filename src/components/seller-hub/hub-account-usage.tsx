"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import type { CardInfo, UsageReport } from "@/lib/seller-hub/tariffs/usage";
import { hubSans } from "./hub-ui";
import { HubAccountPayment, HubAccountPlan } from "./hub-account-billing";
import { type BillingAction, useBilling, usePaymentReturn } from "./hub-account-billing-data";
import { PaymentHistory } from "./hub-account-history";
import { PaymentResult } from "./hub-account-result";
import { UsageDays } from "./hub-account-usage-days";
import { UsageLimits } from "./hub-account-usage-hero";
import { DEMO_PAY, PREVIEW_ON, type PreviewPay, type PreviewPlan, PreviewSwitch, sampleBilling, sampleReport } from "./hub-account-usage-preview";
import { SKIN } from "./hub-account-usage-skin";
import type { AccountCtx } from "./hub-account";
import { useSellerHubDemo } from "./demo-context";

/**
 * «Использование и оплата»: слева три остатка и расход по дням, справа тариф и под ним способ оплаты.
 * Только штуки и остатки. Всё обновляется само: при возвращении на вкладку и раз в минуту, после сбоя чаще.
 */

function Loading({ failed }: { failed: boolean }) {
  return (
    <div aria-busy className="space-y-3" style={hubSans}>
      <span className="sr-only">Считаем расход</span>
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px]">
        {[[272, 360], [280, 340]].map((column, i) => (
          <div key={i} className="space-y-4">
            {column.map((h) => (
              <span key={h} aria-hidden className="block animate-pulse rounded-[20px] motion-reduce:animate-none" style={{ height: h, backgroundColor: SKIN.panel }} />
            ))}
          </div>
        ))}
      </div>
      {failed ? (
        <p role="status" className="text-[13.5px]" style={{ color: SKIN.muted }}>
          Расход считается дольше обычного, повторяем сами. Всё сохранено.
        </p>
      ) : null}
    </div>
  );
}

export function HubAccountUsage({ ctx }: { ctx: AccountCtx }) {
  const demo = useSellerHubDemo();
  const [mine, setMine] = useState<UsageReport | null>(null);
  const [mineCard, setMineCard] = useState<CardInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [preview, setPreview] = useState<PreviewPlan>(demo ? "trial" : "mine");
  const [pay, setPay] = useState<PreviewPay>(demo ? "card" : "mine");
  const [demoCard, setDemoCard] = useState<CardInfo>(DEMO_PAY.card);
  const [cancelled, setCancelled] = useState(false);
  const { reloadSub, subFailed } = ctx;

  const load = useCallback(async () => {
    if (demo) return;
    try {
      const res = await autoRepliesAuthorizedFetch("/api/seller-hub/usage", { method: "GET", timeoutMs: 20_000 });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; report?: UsageReport; card?: CardInfo | null };
      if (res.ok && data.report?.days) {
        setMine(data.report);
        setMineCard(data.card ?? null);
        setFailed(false);
      } else setFailed(true);
    } catch {
      setFailed(true);
    }
  }, [demo]);

  useEffect(() => {
    if (demo) return;
    const first = window.setTimeout(() => void load(), 0);
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(tick, 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load, demo]);

  // Не получилось: повторяем сами, без кнопок.
  useEffect(() => {
    if (!failed && !subFailed) return;
    const timer = window.setInterval(() => {
      if (document.visibilityState !== "visible") return;
      if (failed) void load();
      if (subFailed) void reloadSub();
    }, 8_000);
    return () => window.clearInterval(timer);
  }, [failed, subFailed, load, reloadSub]);

  const { billing: mineBilling, reload: reloadBilling, act } = useBilling();
  const [actionError, setActionError] = useState<string | null>(null);
  const afterPayment = useCallback(() => {
    void load();
    void reloadBilling();
  }, [load, reloadBilling]);
  const [returned, closeReturned] = usePaymentReturn(afterPayment);

  const [openedAt] = useState(() => Date.now());
  const sample = useMemo(() => ((demo || PREVIEW_ON) && preview !== "mine" ? sampleReport(preview, openedAt, cancelled) : null), [preview, openedAt, cancelled, demo]);
  const report = sample ?? mine;
  // Выдуманный способ оплаты бывает только в показе для проверки, когда его выбрали; иначе всегда настоящий.
  const faked = (demo || PREVIEW_ON) && pay !== "mine";
  const card = faked ? demoCard : mineCard;
  const choosePlan = (id: PreviewPlan) => {
    setPreview(id);
    setCancelled(false);
  };
  const choosePay = (id: PreviewPay) => {
    setPay(id);
    if (id !== "mine") setDemoCard(DEMO_PAY[id]);
  };

  const billing = sample && preview !== "mine" ? sampleBilling(preview, openedAt, cancelled) : mineBilling;
  // В показе кнопки меняют только картинку.
  const onAction = (action: BillingAction) => {
    setActionError(null);
    if (sample) setCancelled(action !== "resume");
    else void act(action).then((error) => (error ? setActionError(error) : void load()));
  };

  if (!report) return <Loading failed={failed} />;

  return (
    <div className="space-y-4" style={hubSans}>
      {returned ? <PaymentResult result={returned} billing={mineBilling} onClose={closeReturned} /> : null}
      {actionError ? (
        <p role="status" className="rounded-[14px] px-4 py-3 text-[14px] font-medium" style={{ backgroundColor: SKIN.panel, color: SKIN.ink }}>
          {actionError}
        </p>
      ) : null}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_340px] xl:items-start">
        <div className="min-w-0 space-y-4">
          <UsageLimits key={preview} report={report} demo={Boolean(sample)} />
          <UsageDays report={report} />
          <PaymentHistory key={`history-${preview}`} payments={billing?.payments ?? null} />
        </div>
        <div className="min-w-0 space-y-4">
          <HubAccountPlan key={preview} report={report} billing={billing} demo={Boolean(sample)} onAction={onAction} onCancelTrial={report.trial ? () => onAction("cancel") : undefined} />
          <HubAccountPayment key={`${preview}-${pay}`} ctx={ctx} card={card} reload={load} demo={faked ? setDemoCard : undefined} billing={faked ? null : billing} onAction={onAction} />
          {PREVIEW_ON ? <PreviewSwitch plan={preview} onPlan={choosePlan} pay={pay} onPay={choosePay} /> : null}
        </div>
      </div>
      {failed ? (
        <p className="text-[13px]" style={{ color: SKIN.faint }}>
          Цифры могли чуть отстать, обновим сами.
        </p>
      ) : null}
    </div>
  );
}
