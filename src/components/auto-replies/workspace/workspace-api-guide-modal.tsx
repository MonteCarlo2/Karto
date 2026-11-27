"use client";

import { useEffect } from "react";
import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { ExternalLink, X } from "lucide-react";
import type { MarketplaceApiGuide } from "@/lib/auto-replies/marketplace-api-guide";
import { wsSans } from "./settings-ui";

function ApiGuideStep({ step, index, last }: { step: MarketplaceApiGuide["steps"][number]; index: number; last: boolean }) {
  return (
    <li className="relative flex gap-4 pb-9 last:pb-0 sm:gap-5">
      {last ? null : <span className="absolute left-[17px] top-10 h-[calc(100%-44px)] w-px bg-[rgba(1,20,8,0.12)]" aria-hidden />}
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[#011408] text-[14px] font-bold tabular-nums text-[#B9FF4B]">
        {index + 1}
      </span>
      <div className="min-w-0 flex-1 pt-1">
        <h4 className="text-[17px] font-bold tracking-[-0.02em] text-[#011408]">{step.title}</h4>
        <p className="mt-2 max-w-[68ch] text-[14.5px] leading-relaxed text-[#45564C]">{step.description}</p>
        {step.bullets?.length ? (
          <ul className="mt-3 flex flex-wrap gap-2">
            {step.bullets.map((item) => (
              <li key={item} className="rounded-full bg-[#F0F6EC] px-3 py-1.5 text-[13px] font-medium text-[#1F4E3D]">
                {item}
              </li>
            ))}
          </ul>
        ) : null}
        {step.imageSrc ? (
          <a href={step.imageSrc} target="_blank" rel="noopener noreferrer" title="Открыть скриншот крупно" className="mt-4 block overflow-hidden rounded-[16px] border border-[rgba(1,20,8,0.12)] transition-colors hover:border-[#2E5A43]">
            <Image
              src={step.imageSrc}
              alt={step.imageAlt ?? step.title}
              width={2100}
              height={1350}
              className="h-auto w-full"
              sizes="(max-width: 1024px) 100vw, 820px"
              priority={index === 0}
            />
          </a>
        ) : null}
      </div>
    </li>
  );
}

type WorkspaceApiGuideModalProps = {
  open: boolean;
  onClose: () => void;
  marketplaceLabel: string;
  guide: MarketplaceApiGuide;
};

export function WorkspaceApiGuideModal({
  open,
  onClose,
  marketplaceLabel,
  guide,
}: WorkspaceApiGuideModalProps) {
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open, onClose]);

  return (
    <AnimatePresence>
      {open ? (
        <>
          <motion.button
            type="button"
            aria-label="Закрыть инструкцию"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 z-[90] cursor-default border-0 bg-[#011408]/55 backdrop-blur-[3px]"
          />
          <motion.div
            role="dialog"
            aria-modal="true"
            aria-labelledby="api-guide-title"
            initial={{ opacity: 0, y: 16, scale: 0.985 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 12, scale: 0.985 }}
            transition={{ type: "spring", stiffness: 380, damping: 34 }}
            className="fixed inset-x-3 top-[4vh] z-[91] mx-auto flex max-h-[92vh] w-[min(920px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-[28px] bg-white shadow-[0_32px_90px_-24px_rgba(1,20,8,0.5)] sm:inset-x-6"
            style={wsSans}
          >
            <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[rgba(1,20,8,0.1)] px-5 py-5 sm:px-8">
              <div className="min-w-0">
                <h2 id="api-guide-title" className="text-[22px] font-bold tracking-[-0.03em] text-[#011408]">
                  Как получить ключ {marketplaceLabel}
                </h2>
                <p className="mt-1 text-[13.5px] text-[#5B6B62]">Нажмите на скриншот, чтобы открыть его крупно.</p>
              </div>
              <button
                type="button"
                aria-label="Закрыть"
                onClick={onClose}
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[rgba(1,20,8,0.06)] text-[#011408] transition-colors hover:bg-[rgba(1,20,8,0.12)]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-6 sm:px-8 sm:py-7">
              <ol>
                {guide.steps.map((step, index) => (
                  <ApiGuideStep key={step.title} step={step} index={index} last={index === guide.steps.length - 1} />
                ))}
              </ol>
              <div className="mt-8 flex flex-wrap items-center gap-2.5 border-t border-[rgba(1,20,8,0.1)] pt-5">
                <span className="mr-1 text-[13.5px] font-semibold text-[#011408]">Официальная справка:</span>
                {guide.officialDocs.map((doc) => (
                  <a
                    key={doc.url}
                    href={doc.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(1,20,8,0.14)] px-3.5 py-2 text-[13px] font-semibold text-[#011408] transition-colors hover:border-[#011408]"
                  >
                    {doc.label}
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                ))}
              </div>
            </div>

            <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[rgba(1,20,8,0.1)] px-5 py-4 sm:px-8">
              <p className="text-[13.5px] text-[#5B6B62]">Скопируйте ключ и вставьте в поле на странице подключения.</p>
              <button type="button" onClick={onClose} className="h-11 rounded-full bg-[#B9FF4B] px-7 text-[14.5px] font-bold text-[#011408] transition-colors hover:bg-[#A8F032]">
                Понятно
              </button>
            </div>
          </motion.div>
        </>
      ) : null}
    </AnimatePresence>
  );
}
