"use client";

import { useCallback, useEffect, useState } from "react";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import type { BillingView, Interval, PaidPlanId } from "@/lib/seller-hub/tariffs/checkout";
import { useSellerHubDemo } from "./demo-context";

/** Оплата тарифа глазами браузера: состояние, начало оплаты, отмена и проверка платежа после возвращения. */

const DEVICE_KEY = "karto.device";
const NO_LINK = "Нет связи. Попробуйте ещё раз.";

/** Номер этого браузера: проба даётся один раз на устройство. */
export function deviceId(): string {
  try {
    const saved = window.localStorage.getItem(DEVICE_KEY);
    if (saved) return saved;
    const fresh = window.crypto.randomUUID();
    window.localStorage.setItem(DEVICE_KEY, fresh);
    return fresh;
  } catch {
    return "";
  }
}

export type BuyRequest = { trial: true } | { plan: PaidPlanId; interval: Interval };
export type BillingAction = "cancel" | "resume" | "forget";

/** Начать оплату: при успехе браузер уходит на страницу ЮKassa. Возвращает текст ошибки. */
export async function startCheckout(request: BuyRequest): Promise<string | null> {
  try {
    const res = await autoRepliesAuthorizedFetch("/api/seller-hub/billing", { method: "POST", body: JSON.stringify({ ...request, consent: true, device: deviceId() }), timeoutMs: 30_000 });
    const data = (await res.json().catch(() => ({}))) as { ok?: boolean; url?: string; paymentId?: string; error?: string };
    if (!data.ok || !data.url) return data.error ?? "Не получилось начать оплату. Попробуйте ещё раз.";
    if (data.paymentId) document.cookie = `karto_pending_payment_id=${encodeURIComponent(data.paymentId)}; path=/; max-age=600; SameSite=Lax`;
    window.location.assign(data.url);
    return null;
  } catch {
    return NO_LINK;
  }
}

export function useBilling() {
  const demo = useSellerHubDemo();
  const [billing, setBilling] = useState<BillingView | null>(null);
  const load = useCallback(async () => {
    if (demo) return;
    try {
      const res = await autoRepliesAuthorizedFetch(`/api/seller-hub/billing?device=${encodeURIComponent(deviceId())}`, { method: "GET", timeoutMs: 20_000 });
      const data = (await res.json().catch(() => ({}))) as { billing?: BillingView };
      if (res.ok && data.billing) setBilling(data.billing);
    } catch {
      /* повторим при следующем обновлении расхода */
    }
  }, [demo]);

  useEffect(() => {
    if (demo) return;
    const first = window.setTimeout(() => void load(), 0);
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(tick, 60_000);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
    };
  }, [load, demo]);

  const act = useCallback(
    async (action: BillingAction): Promise<string | null> => {
      if (demo) return null;
      try {
        const res = await autoRepliesAuthorizedFetch("/api/seller-hub/billing", { method: "PATCH", body: JSON.stringify({ action }), timeoutMs: 20_000 });
        const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
        await load();
        return data.ok ? null : (data.error ?? "Не получилось. Попробуйте ещё раз.");
      } catch {
        return NO_LINK;
      }
    },
    [load, demo],
  );

  return { billing, reload: load, act };
}

export type PaymentReturn = { kind: "checking" | "success" | "canceled" | "trial_used" | "waiting"; message?: string; pack?: boolean };

/** Человек вернулся со страницы оплаты (?payment=tariff или pack): проверяем платёж и говорим, что вышло. */
export function usePaymentReturn(after: () => void) {
  const demo = useSellerHubDemo();
  const [result, setResult] = useState<PaymentReturn | null>(null);
  useEffect(() => {
    if (demo) return;
    const url = new URL(window.location.href);
    const from = url.searchParams.get("payment");
    if (from !== "tariff" && from !== "pack") return;
    const pack = from === "pack";
    let stop = false;
    const run = async () => {
      setResult({ kind: "checking", message: "Это займёт несколько секунд." });
      for (let attempt = 0; attempt < 5 && !stop; attempt += 1) {
        try {
          const res = await autoRepliesAuthorizedFetch("/api/payment/confirm", { method: "POST", body: "{}", timeoutMs: 30_000 });
          const data = (await res.json().catch(() => ({}))) as { success?: boolean; status?: string; error?: string };
          if (data.success || data.status === "canceled" || data.status === "trial_used") {
            setResult(data.success ? { kind: "success", message: pack ? "Пакет начислен." : "Тариф уже действует.", pack } : { kind: data.status === "trial_used" ? "trial_used" : "canceled", message: data.error });
            url.searchParams.delete("payment");
            window.history.replaceState(null, "", url.toString());
            after();
            return;
          }
        } catch {
          /* повторим */
        }
        await new Promise((resolve) => window.setTimeout(resolve, 4_000));
      }
      if (!stop) setResult({ kind: "waiting", message: pack ? "Если деньги списались, пакет начислится сам." : "Если деньги списались, тариф включится сам." });
    };
    const first = window.setTimeout(() => void run(), 0);
    return () => {
      stop = true;
      window.clearTimeout(first);
    };
  }, [after, demo]);
  const close = useCallback(() => setResult(null), []);
  return [result, close] as const;
}
