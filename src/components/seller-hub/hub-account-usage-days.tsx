"use client";

import { motion, useReducedMotion } from "framer-motion";
import { useState } from "react";
import type { DayUsage, UsageReport } from "@/lib/seller-hub/tariffs/usage";
import { Help, POP_STYLE } from "./hub-account-usage-bits";
import { dayMonth, FRAMED, FRAMED_STYLE, monthDay, nthDate, plural } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";
import { formatInt, hubSans } from "./hub-ui";

/**
 * Расход по дням одним полем: снизу числа (от даты оплаты до той же даты), над каждым столбик скруглённых квадратиков.
 * Мало действий: столбик низкий и еле заметный, много: высокий и насыщенный. Кнопки сверху выбирают,
 * что показывать, разбивка дня видна при наведении. Только то, что человек делал сам.
 */

type Key = "agent" | "replies" | "tools";
type View = "all" | Key;

const SERIES: Array<{ key: Key; name: string }> = [
  { key: "agent", name: "Агент" },
  { key: "replies", name: "Отзывы" },
  { key: "tools", name: "Инструменты" },
];

const ROWS = 8;
const LEVELS = ["#D3F1A8", "#ADE56B", "#82D036", "#53AB10"];
const IDLE = "#EEF1EF";
const AHEAD = "#F7F9F8";
/** Подсказка встаёт сбоку от столбика, со стороны середины месяца, и не закрывает заголовок. */
const beside = (n: number, days: number) =>
  n <= days / 2 ? `min(calc(${n / days} * 100% + 8px), calc(100% - 172px))` : `max(calc(${(n - 1) / days} * 100% - 180px), 0px)`;
const level = (share: number) => LEVELS[share <= 0.25 ? 0 : share <= 0.5 ? 1 : share <= 0.75 ? 2 : 3]!;

export function UsageDays({ report }: { report: UsageReport }) {
  const [view, setView] = useState<View>("all");
  const [over, setOver] = useState<number | null>(null);
  const calm = useReducedMotion();
  const { today, start, day, daysInMonth } = report.calendar;
  const shown = view === "all" ? SERIES : SERIES.filter((s) => s.key === view);
  const sum = (d: DayUsage) => shown.reduce((acc, s) => acc + d[s.key], 0);
  const total = report.days.reduce((acc, d) => acc + sum(d), 0);
  const peak = Math.max(1, ...report.days.map(sum));
  const byDay = new Map(report.days.map((d) => [d.day, d]));
  const active = over != null ? byDay.get(over) : undefined;
  const parts = active ? shown.filter((s) => active[s.key] > 0) : [];

  return (
    <section aria-label="Расход по дням" className={`min-w-0 p-5 sm:p-6 ${FRAMED}`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[17px] font-semibold leading-6 tracking-[-0.015em]" style={{ color: SKIN.ink }}>
            Расход по дням
          </h2>
          <Help about="Расход по дням" lines={["Только то, что вы делали сами: сообщения агенту, ответы на отзывы и инструменты.", "Чем выше и ярче столбик, тем больше действий в этот день.", today.startsWith("2026-12") && "Ответы и инструменты считаются с 4 декабря."]} />
        </div>
        <p className="flex items-baseline gap-2" style={{ color: SKIN.muted }}>
          <span className="text-[28px] font-semibold leading-8 tracking-[-0.025em] tabular-nums" style={{ color: SKIN.ink }}>
            {formatInt(total)}
          </span>
          <span className="text-[13px]">
            {plural(total, "действие", "действия", "действий")} с {dayMonth(start)}
          </span>
        </p>
      </div>

      <div role="group" aria-label="Что показывать" className="mt-4 inline-flex max-w-full flex-wrap gap-0.5 rounded-[12px] p-0.5" style={{ backgroundColor: SKIN.panel }}>
        {[{ key: "all" as const, name: "Всё" }, ...SERIES].map((s) => {
          const on = view === s.key;
          const count = s.key === "all" ? null : report.days.reduce((acc, d) => acc + d[s.key], 0);
          return (
            <button key={s.key} type="button" aria-pressed={on} onClick={() => setView(s.key)} className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-medium transition-[background-color,box-shadow,color] duration-150 ${RING}`} style={{ color: on ? SKIN.ink : SKIN.muted, backgroundColor: on ? SKIN.surface : "transparent", boxShadow: on ? "0 0 0 1px rgba(1,20,8,0.08), 0 1px 3px rgba(1,20,8,0.1)" : undefined }}>
              {s.name}
              {count == null ? null : (
                <span className="tabular-nums" style={{ color: SKIN.faint }}>
                  {formatInt(count)}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <div className="relative mt-5" onMouseLeave={() => setOver(null)}>
        <div className="grid gap-x-[2px] sm:gap-x-[3px] 2xl:gap-x-1" style={{ gridTemplateColumns: `repeat(${daysInMonth}, minmax(0, 1fr))` }}>
          {Array.from({ length: daysInMonth }, (_, i) => {
            const n = i + 1;
            const future = n > day;
            const now = n === day;
            const date = Number(nthDate(start, n).slice(8, 10));
            const d = byDay.get(n);
            const value = d ? sum(d) : 0;
            const share = value / peak;
            const lit = value ? Math.max(1, Math.round(Math.sqrt(share) * ROWS)) : 0;
            // На узком экране подписываем каждое пятое число, чтобы они не слипались.
            const sparse = n !== 1 && date % 5 !== 0 && !now;
            const body = (
              <>
                <motion.span key={view} aria-hidden initial={calm || !value ? false : { opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, ease: [0.2, 0, 0, 1], delay: n * 0.012 }} className="flex w-full flex-col items-center gap-[2px] sm:gap-[3px]">
                  {Array.from({ length: ROWS }, (_, row) => (
                    <span key={row} className="block aspect-square w-full max-w-[24px] rounded-[30%]" style={{ backgroundColor: row >= ROWS - lit ? level(share) : future ? AHEAD : IDLE }} />
                  ))}
                </motion.span>
                <span aria-hidden className={`mt-2 flex h-[18px] min-w-[18px] items-center justify-center rounded-full text-[10px] leading-none tabular-nums sm:text-[11px] ${sparse ? "invisible sm:visible" : ""}`} style={{ color: now || over === n ? SKIN.ink : SKIN.faint, fontWeight: now || over === n ? 700 : 500, backgroundColor: now ? SKIN.fill.bottom : undefined }}>
                  {date}
                </span>
              </>
            );
            return future ? (
              <span key={n} aria-hidden className="flex min-w-0 flex-col items-center py-1">
                {body}
              </span>
            ) : (
              <button key={n} type="button" aria-label={`${monthDay(start, n)}: ${value} ${plural(value, "действие", "действия", "действий")}`} onMouseEnter={() => setOver(n)} onFocus={() => setOver(n)} onBlur={() => setOver(null)} onClick={() => setOver(n)} className="flex min-w-0 flex-col items-center rounded-[8px] py-1 outline-none transition-colors duration-150 focus-visible:shadow-[0_0_0_2px_#53AB10]" style={{ backgroundColor: over === n ? SKIN.panel : undefined }}>
                {body}
              </button>
            );
          })}
        </div>

        {active && over != null ? (
          <div role="status" className="pointer-events-none absolute top-1 z-20 w-[172px] px-3.5 py-3" style={{ ...POP_STYLE, left: beside(over, daysInMonth) }}>
            <p className="text-[12px] leading-4" style={{ color: SKIN.muted }}>
              {monthDay(start, over)}
            </p>
            <p className="text-[15px] font-semibold leading-6 tabular-nums" style={{ color: SKIN.ink }}>
              {sum(active) ? `${formatInt(sum(active))} ${plural(sum(active), "действие", "действия", "действий")}` : "Расхода не было"}
            </p>
            {view === "all" && parts.length ? (
              <div className="mt-1.5 space-y-1 border-t pt-2" style={{ borderColor: SKIN.line }}>
                {parts.map((s) => (
                  <p key={s.key} className="flex justify-between gap-3 text-[12.5px] leading-4" style={{ color: SKIN.muted }}>
                    {s.name}
                    <span className="font-semibold tabular-nums" style={{ color: SKIN.ink }}>
                      {formatInt(active[s.key])}
                    </span>
                  </p>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <p aria-hidden className="mt-3 flex items-center justify-end gap-1.5 text-[11.5px]" style={{ color: SKIN.faint }}>
        <span className="mr-1">меньше</span>
        {[IDLE, ...LEVELS].map((c) => (
          <span key={c} className="block h-3 w-3 rounded-[4px]" style={{ backgroundColor: c }} />
        ))}
        <span className="ml-1">больше</span>
      </p>
    </section>
  );
}
