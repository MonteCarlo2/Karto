"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Check } from "lucide-react";
import { useEffect, useState } from "react";
import { formatInt, hubSans } from "./hub-ui";
import { SKIN } from "./hub-account-usage-skin";

/**
 * Пока кабинет подключается. WB не говорит заранее, сколько всего товаров, поэтому процентов не рисуем:
 * показываем этап, сколько времени прошло и чего ждать, если кабинет большой.
 */

const CARD_TINTS = ["#EBDDFB", "#FBD9F2", "#DCE6FF", "#FFE9C7", "#D9F2E6"];

/** Лента карточек, которые «переезжают» из кабинета. */
function Shelf() {
  const calm = useReducedMotion();
  const cards = [...CARD_TINTS, ...CARD_TINTS, ...CARD_TINTS, ...CARD_TINTS];
  return (
    <div aria-hidden className="relative h-[92px] overflow-hidden" style={{ maskImage: "linear-gradient(90deg, transparent, #000 18%, #000 82%, transparent)" }}>
      <motion.div className="absolute left-0 top-1.5 flex w-max gap-3" animate={calm ? undefined : { x: ["-50%", "0%"] }} transition={{ duration: 14, ease: "linear", repeat: Infinity }}>
        {cards.map((tint, i) => (
          <span key={i} className="flex h-20 w-16 shrink-0 flex-col gap-1.5 rounded-[11px] bg-white p-1.5" style={{ boxShadow: "0 0 0 1px rgba(1,20,8,0.08), 0 10px 18px -14px rgba(1,20,8,0.45)" }}>
            <span className="block flex-1 rounded-[7px]" style={{ backgroundColor: tint }} />
            <span className="block h-1.5 w-full rounded-full" style={{ backgroundColor: SKIN.line }} />
            <span className="block h-1.5 w-2/3 rounded-full" style={{ backgroundColor: SKIN.line }} />
          </span>
        ))}
      </motion.div>
    </div>
  );
}

const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;

export function ConnectLoading({ stage, lastCount }: { stage: "checking" | "loading"; /** Сколько товаров было в прошлый раз, если известно. */ lastCount?: number }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => setSeconds(Math.floor((Date.now() - started) / 1000)), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const step = stage === "checking" ? 0 : 1;
  const hint =
    stage === "checking"
      ? "Спрашиваем у Wildberries, всё ли открыто"
      : seconds < 30
        ? "Обычно меньше минуты, чем больше товаров, тем дольше"
        : seconds < 90
          ? "Читаем карточки, цены и остатки, всё идёт"
          : "Кабинет большой, это нормально. Можно перейти в другой раздел, загрузка продолжится";

  return (
    <div role="status" aria-live="polite" className="hub-rise mt-4 overflow-hidden rounded-[18px] pb-5 pt-4" style={{ ...hubSans, background: "linear-gradient(180deg, #F7F1FE, #FFFFFF)", boxShadow: "inset 0 0 0 1px rgba(122,43,196,0.14)" }}>
      <Shelf />
      <div className="px-5">
        <div className="mt-3 flex items-baseline justify-between gap-3">
          <p className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: SKIN.ink }}>
            {stage === "checking" ? "Проверяем токен" : "Загружаем товары"}
          </p>
          <span aria-hidden className="text-[13px] font-medium tabular-nums" style={{ color: SKIN.faint }}>
            {clock(seconds)}
          </span>
        </div>
        <p className="mt-0.5 text-[13px] leading-5 [text-wrap:pretty]" style={{ color: SKIN.muted }}>
          {hint}
          {stage === "loading" && lastCount ? `. В прошлый раз товаров было ${formatInt(lastCount)}` : ""}
        </p>
        <ol className="mt-4 grid grid-cols-3 gap-2">
          {["Токен", "Товары", "Готово"].map((label, i) => {
            const done = step > i;
            const active = step === i;
            return (
              <li key={label} className="min-w-0">
                <span aria-hidden className="relative block h-1.5 overflow-hidden rounded-full" style={{ backgroundColor: "#EAE1F6" }}>
                  {done ? <span className="absolute inset-0 rounded-full" style={{ backgroundColor: "#7A2BC4" }} /> : null}
                  {active ? <motion.span className="absolute inset-y-0 w-1/3 rounded-full" style={{ background: "linear-gradient(90deg, #CB11AB, #7A2BC4)" }} initial={{ left: "-33%" }} animate={{ left: "100%" }} transition={{ duration: 1.4, ease: "easeInOut", repeat: Infinity }} /> : null}
                </span>
                <span className="mt-1.5 flex items-center gap-1 text-[12.5px] font-semibold" style={{ color: done || active ? SKIN.ink : SKIN.faint }}>
                  {done ? <Check className="h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden /> : null}
                  {label}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </div>
  );
}
