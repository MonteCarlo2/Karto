"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { hub, hubSans, hubSerif } from "./hub-ui";

const DOT = { critical: hub.danger, important: hub.warn, opportunity: "#3b82f6" } as const;
const PAGE = 8;
const LIME = "#a5e83a";

/** Объединённые одинаковые задачи: сначала проблема, затем что делать; товары раскрываются. */
export function TaskGroupRow({ title, problem, action, level, count, children }: { title: string; problem: string; action: string; level: keyof typeof DOT; count: number; children: (limit: number) => ReactNode }) {
  const [open, setOpen] = useState(false);
  const [limit, setLimit] = useState(PAGE);
  return (
    <li className="rounded-[20px] border" style={{ borderColor: hub.border }}>
      <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full flex-wrap items-center gap-x-8 gap-y-3 rounded-[20px] px-6 py-5 text-left outline-none focus-visible:shadow-[0_0_0_2px_var(--hub-lime-ring)]">
        <span className="min-w-0 flex-1 basis-[320px]">
          <span className="flex items-center gap-2.5 text-[20px] font-semibold leading-[1.25] tracking-[-0.01em]" style={{ ...hubSerif, color: hub.text }}>
            <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: DOT[level] }} />
            {title}
          </span>
          <span className="mt-2 block max-w-[70ch] text-[14px] leading-[1.5]" style={{ ...hubSans, color: hub.textMuted }}>{problem}</span>
          <span className="mt-1 block max-w-[70ch] text-[14px] leading-[1.5]" style={{ ...hubSans, color: hub.text }}>{action}</span>
        </span>
        <span className="inline-flex h-10 shrink-0 items-center gap-2 rounded-full border px-5 text-[13px] font-semibold" style={{ ...hubSans, borderColor: hub.border, color: hub.text }}>
          {open ? "Свернуть" : "Показать товары"}
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.75} />
        </span>
      </button>
      {open ? (
        <div className="border-t px-3 pb-3 pt-3" style={{ borderColor: hub.borderSoft }}>
          <ul className="space-y-3">{children(limit)}</ul>
          {count > limit ? (
            <button type="button" onClick={() => setLimit((v) => v + PAGE)} className="mt-3 w-full rounded-full border py-2.5 text-[13px] font-semibold" style={{ ...hubSans, borderColor: hub.border, color: hub.text }}>
              Показать ещё {Math.min(PAGE, count - limit)} из {count - limit}
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Задачи того же товара под его планом. Лаймовая линия идёт от плана к ним: видно, что это всё один товар. */
export function PlanTasksFold({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="!mt-0 pl-7">
      <div className="relative border-l-[3px] pl-5 pt-2.5" style={{ borderColor: LIME }}>
        <span aria-hidden className="absolute left-0 top-[27px] h-[3px] w-4 -translate-y-1/2" style={{ backgroundColor: LIME }} />
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="inline-flex items-center gap-2.5 rounded-full border py-1.5 pl-4 pr-3 text-[14px] font-semibold outline-none transition-colors hover:bg-[var(--hub-surface-muted)] focus-visible:shadow-[0_0_0_2px_var(--hub-lime-ring)]" style={{ ...hubSans, color: hub.text, borderColor: LIME, backgroundColor: hub.limeWash }}>
          Что ещё замечено по этому товару
          <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full px-1.5 text-[12px]" style={{ backgroundColor: LIME }}>{count}</span>
          <ChevronDown className={`h-4 w-4 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.75} />
        </button>
        {open ? <ul className="mt-3 space-y-3 pb-1">{children}</ul> : null}
      </div>
    </li>
  );
}
