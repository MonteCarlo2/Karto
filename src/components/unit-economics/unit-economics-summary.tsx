"use client";

import type { UnitEconFulfillmentResult } from "@/lib/unit-economics";

/** Три главные цифры над таблицей: сколько остаётся, какая маржа и сколько забирает площадка. По самой выгодной схеме. */

const formatRub = (v: number) => `${v.toLocaleString("ru-RU", { maximumFractionDigits: 2 })} ₽`;

const mono = { fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.05em" } as const;

const score = (r: UnitEconFulfillmentResult) => r.profitRub ?? r.payoutRub;

function Tile({ label, value, note, color }: { label: string; value: string; note: string; color: string }) {
  return (
    <div className="min-w-0 rounded-[20px] border p-4" style={{ borderColor: `${color}55`, background: `linear-gradient(165deg, ${color}1A 0%, #FFFFFF 70%)` }}>
      <p className="flex items-center gap-2 text-[12.5px] font-semibold text-[#3E4C3F]">
        <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ backgroundColor: color }} aria-hidden />
        {label}
      </p>
      <p className="mt-2 break-words text-[28px] font-semibold leading-none text-[#011408]" style={mono}>
        {value}
      </p>
      <p className="mt-2 text-[12px] leading-snug text-[#5B6B62]">{note}</p>
    </div>
  );
}

export function UnitEconomicsSummary({ results }: { results: UnitEconFulfillmentResult[] }) {
  if (!results.length) return null;
  const best = results.reduce((a, b) => (score(b) > score(a) ? b : a), results[0]!);
  const price = best.lines.find((l) => l.id === "price")?.amountRub ?? 0;
  const money = score(best);
  const share = price > 0 ? (money / price) * 100 : null;
  const mpShare = price > 0 ? (best.mpCostsRub / price) * 100 : null;
  const pct = (v: number | null) => (v == null || !Number.isFinite(v) ? "—" : `${v.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`);

  return (
    <div className="mb-6 grid gap-3 sm:grid-cols-3">
      <Tile
        label={best.profitRub != null ? "Прибыль с единицы" : "К переводу за товар"}
        value={formatRub(money)}
        note={results.length > 1 ? `Выгоднее всего: ${best.modelLabel}` : best.modelLabel}
        color={money >= 0 ? "#10B981" : "#EF4444"}
      />
      <Tile label={best.marginPercent != null ? "Маржа" : "Доля от цены"} value={pct(best.marginPercent ?? share)} note={`Из цены ${formatRub(price)}`} color="#4F5BEA" />
      <Tile label="Расходы площадки" value={formatRub(Math.abs(best.mpCostsRub))} note={mpShare == null ? "С одной продажи" : `${pct(Math.abs(mpShare))} от цены`} color="#F97316" />
    </div>
  );
}
