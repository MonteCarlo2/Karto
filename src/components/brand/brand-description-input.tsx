"use client";

import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { HubVoiceButton } from "@/components/seller-hub/hub-voice-button";

/** Примеры для поля «Описание» — смена каждые ~5 с, пока поле пустое */
export const BRAND_DESCRIPTION_PLACEHOLDER_VARIANTS = [
  "Натуральная косметика для девушек 25–35. Хочется ощущение чистоты, заботы и спокойной премиальности…",
  "Инженерные решения для малого бизнеса: автоматизация отчётов, склады и маркетплейсы без хаоса в таблицах…",
  "Детская одежда из хлопка: ярко, удобно на каждый день и без лишнего «крича» в принтах…",
  "Кофейня с акцентом на спешелти и дружелюбный сервис — человек приходит за ритуалом, а не только за кофеином…",
  "Онлайн-курсы по дизайну: короткие модули, практика в домашках и разбор портфолио наставником…",
];

type Props = {
  value: string;
  onChange: (next: string) => void;
  /** Сброс записи при уходе со страницы шага */
  isActive: boolean;
};

export function BrandDescriptionInput({ value, onChange, isActive }: Props) {
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const empty = !value.trim();

  useEffect(() => {
    if (!isActive || !empty) return;
    const id = window.setInterval(() => {
      setPlaceholderIdx((i) => (i + 1) % BRAND_DESCRIPTION_PLACEHOLDER_VARIANTS.length);
    }, 5000);
    return () => window.clearInterval(id);
  }, [isActive, empty]);

  return (
    <div className="w-full max-w-4xl">
      <div className="relative w-full">
        <textarea
          value={value}
          onChange={(e) => onChange(e.target.value)}
          aria-label="Описание бренда"
          className="relative z-10 block min-h-[18.5rem] w-full resize-none rounded-[2rem] border border-white/60 bg-white/28 px-6 py-5 pb-[4.5rem] pr-6 text-3xl leading-snug tracking-[-0.045em] text-[#070907] outline-none focus:border-[#B9FF4B]/80 focus:bg-white/38 md:min-h-[20rem] md:text-4xl"
        />
        {empty ? (
          <div className="pointer-events-none absolute left-6 top-5 z-[11] max-h-[min(14rem,calc(100%-5rem))] overflow-hidden pr-6 md:max-h-[min(15.5rem,calc(100%-5rem))]" aria-hidden>
            <AnimatePresence mode="wait">
              <motion.p
                key={placeholderIdx}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -8 }}
                transition={{ duration: 0.38, ease: [0.22, 1, 0.36, 1] }}
                className="text-3xl leading-snug tracking-[-0.045em] text-neutral-300 md:text-4xl"
              >
                {BRAND_DESCRIPTION_PLACEHOLDER_VARIANTS[placeholderIdx]}
              </motion.p>
            </AnimatePresence>
          </div>
        ) : null}
        <HubVoiceButton value={value} onChange={onChange} disabled={!isActive} size={52} className="absolute bottom-3 right-3 z-20" />
      </div>
    </div>
  );
}
