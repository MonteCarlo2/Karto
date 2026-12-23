"use client";

import { motion, useReducedMotion } from "framer-motion";
import { type CSSProperties, useEffect, useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { RING, SKIN } from "./hub-account-usage-skin";
import { hubSans } from "./hub-ui";

/** Общий вид всплывающих окошек раздела: вопросики и подсказка над днём расхода. */
export const POP_STYLE: CSSProperties = { backgroundColor: "#FFFFFF", borderRadius: 14, boxShadow: "0 0 0 1px rgba(1,20,8,0.09), 0 4px 10px -4px rgba(1,20,8,0.12), 0 22px 40px -18px rgba(1,20,8,0.32)" };

type Spot = { left: number; width: number; arrow: number; top?: number; bottom?: number };

/**
 * Круглый вопросик. Окошко встаёт под кнопкой (или над ней, если снизу тесно) и не выходит за края экрана.
 * Закрывается нажатием мимо, прокруткой и по Esc.
 */
export function Help({ about, lines }: { about: string; lines: Array<string | false | null | undefined> }) {
  const [spot, setSpot] = useState<Spot | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const id = useId();
  const calm = useReducedMotion();
  const open = spot !== null;

  const toggle = () => {
    const r = button.current?.getBoundingClientRect();
    if (open || !r) {
      setSpot(null);
      return;
    }
    const width = Math.min(268, window.innerWidth - 24);
    const centre = r.left + r.width / 2;
    const left = Math.max(12, Math.min(centre - width / 2, window.innerWidth - 12 - width));
    const below = window.innerHeight - r.bottom > 240 || r.top < 240;
    setSpot({ left, width, arrow: centre - left, ...(below ? { top: r.bottom + 10 } : { bottom: window.innerHeight - r.top + 10 }) });
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setSpot(null);
    const away = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!button.current?.contains(at) && !pop.current?.contains(at)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button ref={button} type="button" aria-label={`Что это: ${about}`} aria-expanded={open} aria-controls={open ? id : undefined} onClick={toggle} className={`relative flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[12.5px] font-semibold transition-[background-color,box-shadow] duration-150 after:absolute after:-inset-2 ${RING}`} style={{ color: SKIN.ink, backgroundColor: open ? SKIN.fill.bottom : "rgba(255,255,255,0.85)", boxShadow: "0 0 0 1px rgba(1,20,8,0.12), 0 4px 10px -6px rgba(1,20,8,0.4)" }}>
        ?
      </button>
      {spot
        ? createPortal(
            <motion.div ref={pop} id={id} role="note" initial={calm ? false : { opacity: 0, y: spot.top == null ? 4 : -4, scale: 0.97 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.16, ease: [0.2, 0, 0, 1] }} className="fixed z-[90] text-left" style={{ ...hubSans, ...POP_STYLE, left: spot.left, width: spot.width, top: spot.top, bottom: spot.bottom }}>
              <span aria-hidden className="absolute h-2.5 w-2.5 rotate-45 bg-white" style={{ left: spot.arrow - 5, ...(spot.top == null ? { bottom: -5, boxShadow: "1px 1px 0 rgba(1,20,8,0.09)" } : { top: -5, boxShadow: "-1px -1px 0 rgba(1,20,8,0.09)" }) }} />
              <p className="flex items-center gap-2 px-4 pt-3.5 text-[13.5px] font-semibold leading-5" style={{ color: SKIN.ink }}>
                <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: SKIN.accent }} />
                {about}
              </p>
              <div className="space-y-1.5 px-4 pb-4 pt-2">
                {lines.filter(Boolean).map((line) => (
                  <p key={String(line)} className="text-[13px] leading-[19px] [text-wrap:pretty]" style={{ color: SKIN.muted }}>
                    {line}
                  </p>
                ))}
              </div>
            </motion.div>,
            document.body,
          )
        : null}
    </>
  );
}
