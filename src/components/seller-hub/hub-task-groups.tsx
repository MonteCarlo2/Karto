"use client";

import { useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { hub, hubSans, hubSerif } from "./hub-ui";

const DOT = { critical: hub.danger, important: hub.warn, opportunity: "#3b82f6" } as const;
const PAGE = 8;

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

/** Задачи того же товара под его планом: приставка к карточке, тёмная полоса и счётчик. Лайм здесь не нужен: он для главных действий. */
export function PlanTasksFold({ count, children }: { count: number; children: ReactNode }) {
  const [open, setOpen] = useState(false);
  return (
    <li className="!mt-0 pl-6">
      <div className="border-l-[3px] pl-5 pt-2" style={{ borderColor: hub.ink }}>
        <button type="button" aria-expanded={open} onClick={() => setOpen((v) => !v)} className="flex w-full items-center gap-3 rounded-[14px] px-4 py-3 text-left outline-none transition-colors hover:brightness-[0.98] focus-visible:shadow-[0_0_0_2px_var(--hub-lime-ring)]" style={{ ...hubSans, backgroundColor: hub.surfaceMuted }}>
          <span className="inline-flex h-7 min-w-7 shrink-0 items-center justify-center rounded-full px-2 text-[13px] font-semibold text-white" style={{ backgroundColor: hub.ink }}>{count}</span>
          <span className="min-w-0 flex-1 text-[14.5px] font-semibold" style={{ color: hub.text }}>Что ещё замечено по этому товару</span>
          <span className="shrink-0 text-[13px] font-medium" style={{ color: hub.textMuted }}>{open ? "Свернуть" : "Показать"}</span>
          <ChevronDown className={`h-4 w-4 shrink-0 transition-transform ${open ? "rotate-180" : ""}`} strokeWidth={1.75} style={{ color: hub.textMuted }} />
        </button>
        {open ? <ul className="mt-3 space-y-3 pb-1">{children}</ul> : null}
      </div>
    </li>
  );
}
