"use client";

import { Check, ReceiptText } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import type { PaymentLine } from "@/lib/seller-hub/tariffs/checkout";
import { formatInt, hubSans } from "./hub-ui";
import { dayMonth, FRAMED, FRAMED_STYLE } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/** История платежей и документы. Список короткий, остальное по кнопке: у кого платежей много, экран не растягивается. */

const SHOWN = 4;
const LINKS = [
  { href: "/terms", label: "Оферта" },
  { href: "/payments-policy", label: "Оплата и возвраты" },
  { href: "/privacy", label: "Персональные данные" },
];

export function PaymentHistory({ payments }: { payments: PaymentLine[] | null }) {
  const [all, setAll] = useState(false);
  const list = payments ?? [];
  const shown = all ? list : list.slice(0, SHOWN);
  const year = new Date().getFullYear();
  return (
    <section aria-label="Платежи" className={`min-w-0 p-5 ${FRAMED}`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <h2 className="text-[17px] font-semibold leading-6 tracking-[-0.015em]" style={{ color: SKIN.ink }}>
        Платежи
      </h2>
      {payments == null ? (
        <p role="status" className="mt-2 animate-pulse text-[13px] motion-reduce:animate-none" style={{ color: SKIN.muted }}>
          Загружаем платежи
        </p>
      ) : list.length === 0 ? (
        <div className="mt-3 flex items-center gap-3 rounded-[14px] px-4 py-4" style={{ backgroundColor: SKIN.panel }}>
          <span aria-hidden className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-white" style={{ color: SKIN.faint, boxShadow: `inset 0 0 0 1px ${SKIN.line}` }}>
            <ReceiptText className="h-[18px] w-[18px]" strokeWidth={1.7} />
          </span>
          <p className="text-[13.5px]" style={{ color: SKIN.muted }}>
            Платежей пока не было.
          </p>
        </div>
      ) : (
        <ul className="mt-2">
          {shown.map((p) => (
            <li key={p.id} className="flex items-center gap-3 border-t py-2.5 first:border-t-0" style={{ borderColor: SKIN.line }}>
              <span aria-hidden className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: SKIN.fill.top, color: SKIN.ink }}>
                <Check className="h-4 w-4" strokeWidth={2.5} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block break-words text-[14px] font-semibold leading-[18px]" style={{ color: SKIN.ink }}>
                  {p.title}
                </span>
                <span className="block text-[12.5px] leading-4 tabular-nums" style={{ color: SKIN.muted }}>
                  {dayMonth(p.paidAt)}
                  {new Date(p.paidAt).getFullYear() !== year ? ` ${new Date(p.paidAt).getFullYear()}` : ""}
                </span>
              </span>
              <span className="shrink-0 text-[15px] font-semibold tabular-nums" style={{ color: SKIN.ink }}>
                {formatInt(p.amountRub)} ₽
              </span>
            </li>
          ))}
        </ul>
      )}
      {list.length > SHOWN ? (
        <button type="button" onClick={() => setAll((v) => !v)} className={`inline-flex h-10 items-center rounded-[8px] text-[13px] font-medium underline underline-offset-4 ${RING}`} style={{ color: SKIN.muted }}>
          {all ? "Свернуть" : `Все платежи: ${list.length}`}
        </button>
      ) : null}
      <nav aria-label="Документы" className="mt-2 flex flex-wrap gap-x-4 border-t pt-2" style={{ borderColor: SKIN.line }}>
        {LINKS.map((l) => (
          <Link key={l.href} href={l.href} target="_blank" className={`inline-flex h-9 items-center rounded-[8px] text-[13px] underline decoration-[rgba(1,20,8,0.22)] underline-offset-4 hover:decoration-current ${RING}`} style={{ color: SKIN.muted }}>
            {l.label}
          </Link>
        ))}
      </nav>
    </section>
  );
}
