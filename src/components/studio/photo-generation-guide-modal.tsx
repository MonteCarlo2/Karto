"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { X, ImageIcon } from "lucide-react";

interface PhotoGenerationGuideModalProps {
  isOpen: boolean;
  onClose: () => void;
}

const STEPS: Array<{ title: string; text: string; tips?: string[] }> = [
  {
    title: "Опишите, что нужно",
    text: "Пишите конкретно: где находится предмет, какой свет, фон и настроение. Одна главная идея за раз: лишние детали дают кашу.",
    tips: ["«Кружка на деревянном столе у окна, мягкий утренний свет»", "Стиль называйте словами: реализм, студийное фото, иллюстрация"],
  },
  {
    title: "Добавьте референс",
    text: "Кнопка «+» рядом с полем, перетаскивание файла или вставка Ctrl+V. Фото товара помогает сохранить форму и материалы. Лучше чёткий снимок без лишнего фона.",
    tips: ["Можно добавить до четырёх референсов", "Любую готовую работу из ленты можно взять как референс кнопкой «+»"],
  },
  {
    title: "Выберите формат",
    text: "Чип с форматом слева от кнопки запуска. Для карточки маркетплейса обычно 3:4, для историй 9:16, для квадрата 1:1. Заранее подумайте, как кадр обрежется на площадке.",
  },
  {
    title: "Можно продиктовать",
    text: "Кнопка с микрофоном записывает речь и вписывает её в поле. Работает в Chrome, Edge и Safari, браузер попросит доступ к микрофону.",
  },
  {
    title: "Запускайте и дорабатывайте",
    text: "Enter запускает генерацию, Shift+Enter переносит строку. Если результат близко, нажмите «Повторить» под работой: описание вернётся в поле, останется поправить его.",
  },
];

export function PhotoGenerationGuideModal({ isOpen, onClose }: PhotoGenerationGuideModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onClick={onClose} className="fixed inset-0 z-[220] bg-black/40 backdrop-blur-sm" />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="photo-guide-title"
            initial={{ opacity: 0, x: 420 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: 420 }}
            transition={{ type: "spring", damping: 32, stiffness: 320 }}
            className="fixed bottom-0 right-0 top-0 z-[221] flex w-full max-w-[480px] flex-col border-l border-[var(--hub-border-strong)] shadow-[-24px_0_60px_-30px_rgba(0,0,0,0.35)]"
            style={{ backgroundColor: "var(--hub-canvas)", fontFamily: "Inter, system-ui, sans-serif" }}
            onClick={(e) => e.stopPropagation()}
          >
            <header className="flex items-start justify-between gap-4 px-7 pb-4 pt-7">
              <div>
                <p className="mb-2 flex items-center gap-2 text-[13px] font-medium uppercase tracking-[0.14em] text-[var(--hub-text-subtle)]">
                  <ImageIcon className="h-4 w-4" />
                  Фото
                </p>
                <h2 id="photo-guide-title" className="text-[30px] font-semibold leading-[1.05] tracking-[-0.04em] text-[var(--hub-text)]">
                  Перед генерацией
                </h2>
                <p className="mt-2 text-[15px] leading-snug text-[var(--hub-text-muted)]">Пять коротких советов, чтобы с первого раза получилось лучше.</p>
              </div>
              <button type="button" onClick={onClose} className="shrink-0 rounded-full border border-[var(--hub-border-strong)] p-2.5 text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]" aria-label="Закрыть">
                <X className="h-5 w-5" />
              </button>
            </header>

            <div className="min-h-0 flex-1 overflow-y-auto px-7 pb-6">
              <ol className="divide-y divide-[var(--hub-border-card)] border-t border-[var(--hub-border-card)]">
                {STEPS.map((st, i) => (
                  <li key={st.title} className="flex gap-4 py-5">
                    <span className="mt-0.5 w-6 shrink-0 text-[14px] font-semibold tabular-nums text-[var(--hub-text-subtle)]">0{i + 1}</span>
                    <div className="min-w-0">
                      <h3 className="text-[18px] font-semibold tracking-[-0.02em] text-[var(--hub-text)]">{st.title}</h3>
                      <p className="mt-1.5 text-[15px] leading-[1.6] text-[var(--hub-text-muted)]">{st.text}</p>
                      {st.tips ? (
                        <ul className="mt-2.5 space-y-1.5">
                          {st.tips.map((t) => (
                            <li key={t} className="rounded-[12px] bg-black/[0.04] px-3 py-2 text-[14px] leading-snug text-[var(--hub-text)]">
                              {t}
                            </li>
                          ))}
                        </ul>
                      ) : null}
                    </div>
                  </li>
                ))}
              </ol>

              <div className="mt-2 rounded-[18px] border border-[var(--hub-border-card)] p-4 text-[14px] leading-[1.6] text-[var(--hub-text-muted)]">
                <p className="mb-1 font-semibold text-[var(--hub-text)]">Что важно помнить</p>
                Нейросеть интерпретирует описание и может ошибаться: лишние пальцы, искажённый текст, шум в мелких деталях. Проверяйте результат глазами. Важные надписи, логотипы и цены лучше добавлять отдельно. Правила Wildberries, Ozon и других площадок к фото остаются на стороне площадки.
              </div>
            </div>

            <footer className="px-7 pb-7 pt-3">
              <button type="button" onClick={onClose} className="h-12 w-full rounded-full bg-[var(--hub-lime)] text-[16px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)]">
                Понятно
              </button>
            </footer>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

/** Оставлен для совместимости: кнопка вызова теперь встроена в страницу. */
export function PhotoGenerationGuideTrigger({ onOpen }: { onOpen: () => void; highlight?: boolean }) {
  return (
    <button type="button" onClick={onOpen} className="rounded-full border border-[var(--hub-border-strong)] px-4 py-2 text-[14px] font-semibold text-[var(--hub-text)]">
      Перед генерацией
    </button>
  );
}
