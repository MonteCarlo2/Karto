"use client";
/* eslint-disable @next/next/no-img-element */

import { motion } from "framer-motion";
import { useSyncExternalStore } from "react";
import { useCalm } from "./shared";

/** Товары выдуманы для примера. Фото вырезаны из настоящего экрана «Отзывы». */
export const PRODUCTS = {
  backpack: { name: "Рюкзак городской женский для ноутбука", short: "Рюкзак городской женский", photo: "/site/p3.webp", art: "ART-481901" },
  inzhir: { name: "Свеча соевая «Инжир», 180 мл", short: "Свеча соевая «Инжир»", photo: "/site/p2.webp", art: "ART-481902" },
  graphite: { name: "Рюкзак повседневный, графит", short: "Рюкзак повседневный, графит", photo: "/site/p4.webp", art: "ART-481903" },
  planter: { name: "Кашпо керамическое, 14 см", short: "Кашпо керамическое", photo: "/site/p1.webp", art: "ART-481904" },
  cedar: { name: "Свеча в стекле «Кедр», 250 мл", short: "Свеча в стекле «Кедр»", photo: "/site/p5.webp", art: "ART-481905" },
} as const;

export type ProductKey = keyof typeof PRODUCTS;

export function Photo({ id, size = 48, radius = 12 }: { id: ProductKey; size?: number; radius?: number }) {
  return <img src={PRODUCTS[id].photo} alt="" width={size} height={size} style={{ width: size, height: size, borderRadius: radius, objectFit: "cover", flex: "none" }} />;
}

/** 1 688 ₽ с неразрывными пробелами. Минус настоящий. */
export function rub(n: number, sign = false) {
  const abs = Math.abs(Math.round(n));
  const body = String(abs).replace(/\B(?=(\d{3})+(?!\d))/g, " ");
  const mark = n < 0 && abs !== 0 ? "−" : sign && abs !== 0 ? "+" : "";
  return `${mark}${body} ₽`;
}

/** Галочка из знака KARTO: рисуется линией. */
export function Tick({ size = 18, stroke = 3, color = "currentColor", delay = 0, show = true }: { size?: number; stroke?: number; color?: string; delay?: number; show?: boolean }) {
  const calm = useCalm();
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" aria-hidden style={{ flex: "none" }}>
      <motion.path
        d="M4.5 12.8l5 5L19.5 7"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeLinejoin="round"
        initial={calm ? false : { pathLength: 0 }}
        animate={{ pathLength: show ? 1 : 0 }}
        transition={{ duration: 0.5, delay, ease: [0.22, 1, 0.36, 1] }}
      />
    </svg>
  );
}

export function Mark({ size = 28 }: { size?: number }) {
  return <img src="/karto-assets/karto-mark-primary.svg" alt="" width={size} height={size} style={{ width: size, height: size, flex: "none" }} />;
}

const NARROW = "(max-width: 860px)";
const subscribe = (cb: () => void) => {
  const m = window.matchMedia(NARROW);
  m.addEventListener("change", cb);
  return () => m.removeEventListener("change", cb);
};
/** Узкий экран (телефон или маленький планшет). На сервере false. */
export function useNarrow() {
  return useSyncExternalStore(
    subscribe,
    () => window.matchMedia(NARROW).matches,
    () => false,
  );
}
