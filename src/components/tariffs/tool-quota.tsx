"use client";

import { useCallback, useEffect, useState } from "react";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import { brandCreation, newBrandCreation, QUOTA_EVENT, quotaChanged } from "@/lib/brand/creation-id";
import { BRAND_LOGO_TRIES } from "@/lib/seller-hub/tariffs/plans";
import type { UsageReport } from "@/lib/seller-hub/tariffs/usage";

/**
 * Строка остатка прямо в инструменте: SEO-описания или создание бренда. Тихая, пока запас есть; жёлтая, когда его мало.
 * У кого тарифы не действуют (или расход не прочитался), строки нет совсем.
 */

type Data = { report: UsageReport; brand: { logoLeft: number; started: boolean } | null };

export function ToolQuota({ tool, className = "" }: { tool: "seo" | "brand"; className?: string }) {
  const [data, setData] = useState<Data | null>(null);

  const load = useCallback(async () => {
    try {
      const query = tool === "brand" ? `?brand=${encodeURIComponent(brandCreation())}` : "";
      const res = await autoRepliesAuthorizedFetch(`/api/seller-hub/usage${query}`, { method: "GET", timeoutMs: 20_000 });
      const body = (await res.json().catch(() => null)) as ({ ok?: boolean } & Partial<Data>) | null;
      if (res.ok && body?.report) setData({ report: body.report, brand: body.brand ?? null });
    } catch {
      /* без остатка инструмент работает как обычно */
    }
  }, [tool]);

  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const again = () => void load();
    window.addEventListener(QUOTA_EVENT, again);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener(QUOTA_EVENT, again);
    };
  }, [load]);

  const meter = data?.report.tools.find((t) => t.id === tool);
  if (!data || !meter) return null;
  const left = Math.max(0, meter.main.limit - meter.main.used);
  const low = left <= meter.main.limit * 0.2;
  const today = meter.today ? Math.max(0, meter.today.limit - meter.today.used) : null;
  const tries = tool === "brand" ? data.brand : null;

  const text =
    tool === "seo"
      ? left === 0
        ? "Описаний в этом месяце больше нет, новые 1-го числа"
        : `Осталось ${left} из ${meter.main.limit} описаний в этом месяце${today != null && today < left ? `, сегодня ещё ${today}` : ""}`
      : tries?.started
        ? `Для этого бренда ${tries.logoLeft ? `осталось попыток логотипа: ${tries.logoLeft} из ${BRAND_LOGO_TRIES}` : "попытки логотипа закончились"}. Брендов в месяце ещё ${left}`
        : left === 0
          ? "Новых брендов в этом месяце больше нет, запас появится 1-го числа"
          : `Осталось ${left} из ${meter.main.limit} брендов в этом месяце, в каждом ${BRAND_LOGO_TRIES} попытки логотипа`;
  const warn = tries?.started ? tries.logoLeft === 0 : low;

  return (
    <p role="status" className={`flex flex-wrap items-center justify-center gap-x-3 gap-y-1 text-[13px] leading-5 ${warn ? "rounded-full bg-[#FFF3D6] px-3.5 py-1.5 font-medium text-[#7A4A00]" : "text-[#55625A]"} ${className}`}>
      {text}
      {tries?.started && tries.logoLeft === 0 && left > 0 ? (
        <button
          type="button"
          onClick={() => {
            newBrandCreation();
            quotaChanged();
          }}
          className="font-semibold underline underline-offset-4"
        >
          Начать новый бренд
        </button>
      ) : null}
    </p>
  );
}
