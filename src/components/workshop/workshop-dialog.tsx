"use client";

import { useEffect, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { motion } from "framer-motion";
import { X } from "lucide-react";
import { hubSerif } from "@/components/seller-hub/hub-ui";

/** Окно по центру: полные истории и пояснения «что это». Закрывается крестиком, фоном и клавишей Esc. */
export function WorkshopDialog({ title, subtitle, onClose, wide, children }: { title: string; subtitle?: string; onClose: () => void; wide?: boolean; children: ReactNode }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", onKey);
      document.body.style.overflow = prev;
    };
  }, [onClose]);

  if (typeof document === "undefined") return null;

  return createPortal(
    <div className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-6" style={{ fontFamily: "var(--font-inter), system-ui, sans-serif" }}>
      <motion.button type="button" aria-label="Закрыть" tabIndex={-1} className="absolute inset-0 bg-[#011408]/45" initial={{ opacity: 0 }} animate={{ opacity: 1 }} onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-label={title}
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 380, damping: 32 }}
        className={`relative flex max-h-[90vh] w-full flex-col overflow-hidden rounded-[30px] bg-white text-[#011408] shadow-[0_40px_100px_-30px_rgba(1,20,8,0.6)] ${wide ? "max-w-[1080px]" : "max-w-[620px]"}`}
      >
        <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[rgba(1,20,8,0.1)] px-5 py-5 sm:px-8">
          <div className="min-w-0">
            <h2 className="text-[26px] font-semibold leading-tight tracking-tight" style={hubSerif}>
              {title}
            </h2>
            {subtitle ? <p className="mt-1 text-[13.5px] text-[#5B6B62]">{subtitle}</p> : null}
          </div>
          <button type="button" autoFocus onClick={onClose} aria-label="Закрыть" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[rgba(1,20,8,0.06)] outline-none hover:bg-[rgba(1,20,8,0.12)] focus-visible:ring-2 focus-visible:ring-[#579400]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-8 sm:py-6">{children}</div>
      </motion.div>
    </div>,
    document.body
  );
}
