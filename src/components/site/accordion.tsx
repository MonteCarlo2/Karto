"use client";

import { useId, useState } from "react";
import a from "./accordion.module.css";

/** Аккордеон с плавным раскрытием: одна открытая строка за раз, закрытое содержимое недоступно для фокуса. */
export function Accordion({ items, variant = "plain", first = true }: { items: [string, string][]; variant?: "plain" | "panel"; first?: boolean }) {
  const uid = useId();
  const [open, setOpen] = useState<number | null>(first ? 0 : null);
  return (
    <div className={a.list} data-v={variant}>
      {items.map(([q, text], i) => {
        const on = open === i;
        return (
          <div key={q} className={a.item} data-open={on}>
            <h3>
              <button type="button" id={`${uid}-b${i}`} aria-expanded={on} aria-controls={`${uid}-p${i}`} onClick={() => setOpen(on ? null : i)}>
                <span>{q}</span>
                <i aria-hidden />
              </button>
            </h3>
            <div className={a.body} id={`${uid}-p${i}`} role="region" aria-labelledby={`${uid}-b${i}`} inert={!on}>
              <div><p>{text}</p></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
