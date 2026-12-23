"use client";

import { type ReactNode, useEffect, useId, useRef } from "react";
import { X } from "lucide-react";
import type { PayMethod } from "@/lib/seller-hub/tariffs/usage";
import { HubButton, hubSans, hubSerif } from "./hub-ui";
import { RING, SKIN } from "./hub-account-usage-skin";

/** Общие детали оплаты: знаки способов, сохранённая карта и маленькое окно с вопросом. */

export type MethodId = PayMethod;

/** Способы, включённые в магазине ЮKassa. Знаки взяты из её официального набора, height — чтобы выглядели одного веса. */
export const METHOD: Record<MethodId, { title: string; logo: string; height: number }> = {
  card: { title: "Карта МИР", logo: "/pay/mir.svg", height: 11 },
  sbp: { title: "СБП", logo: "/pay/sbp.png", height: 18 },
  sberpay: { title: "SberPay", logo: "/pay/sberpay.svg", height: 17 },
  tpay: { title: "T-Pay", logo: "/pay/tpay.svg", height: 14 },
  yoomoney: { title: "ЮMoney", logo: "/pay/yoomoney.svg", height: 11 },
  alfa: { title: "Alfa Pay", logo: "/pay/alfa.svg", height: 12 },
};

export const METHODS: MethodId[] = ["card", "sbp", "sberpay", "tpay", "yoomoney", "alfa"];

/** Рамка окон оплаты: заметная чёрная. */
export const FRAME = "#0D120F";

export function PayMark({ id }: { id: MethodId }) {
  const m = METHOD[id];
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={m.logo} alt={m.title} className="block w-auto max-w-none shrink-0" style={{ height: m.height }} />;
}

/** Чем можно заплатить: только мелкие знаки, выбирают уже на странице ЮKassa. */
export function PayLogos({ className = "", boxed }: { className?: string; boxed?: boolean }) {
  return (
    <ul aria-label="Можно оплатить" className={`${boxed ? "grid grid-cols-3 gap-1.5" : "flex flex-wrap items-center gap-x-3 gap-y-2.5 max-sm:grid max-sm:grid-cols-3 max-sm:justify-items-center"} ${className}`}>
      {METHODS.map((id) => (
        <li key={id} className={boxed ? "flex h-9 items-center justify-center rounded-[10px] bg-white shadow-[inset_0_0_0_1px_#E6EAE7]" : "flex h-5 items-center"}>
          <PayMark id={id} />
        </li>
      ))}
    </ul>
  );
}

/** Сохранённый способ в виде самой карты: чип, метка, номер и банк. */
export function SavedCard({ id, mark, title, sub }: { id: MethodId; mark?: string; title: string; sub: string }) {
  const [name, tail] = title.split(" ·· ");
  return (
    <div className="mt-3 rounded-[16px] bg-white p-4" style={{ boxShadow: `inset 0 0 0 1.5px ${FRAME}`, color: SKIN.ink }}>
      <div className="flex items-center justify-between">
        <span aria-hidden className="grid h-6 w-8 grid-cols-2 gap-px overflow-hidden rounded-[6px] p-px" style={{ backgroundColor: SKIN.lineStrong }}>
          {[0, 1, 2, 3].map((i) => (
            <span key={i} style={{ backgroundColor: SKIN.panel }} />
          ))}
        </span>
        {mark ? (
          <span translate="no" className="text-[14px] font-extrabold tracking-[-0.01em]">
            {mark}
          </span>
        ) : (
          <PayMark id={id} />
        )}
      </div>
      <p className="mt-5 text-[19px] font-semibold leading-6 tracking-[0.06em] tabular-nums">{tail ? `•••• ${tail}` : name}</p>
      <p className="mt-1 text-[12px] leading-4" style={{ color: SKIN.muted }}>
        {tail ? `${name}, ${sub.charAt(0).toLowerCase()}${sub.slice(1)}` : sub}
      </p>
    </div>
  );
}

/** Окно поверх страницы: закрывается крестиком, по Esc и по нажатию мимо. locked держит окно, пока идёт действие. */
export function Sheet({ onClose, label, width = 400, locked, children }: { onClose: () => void; label: string; width?: number; locked?: boolean; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);
  return (
    <dialog ref={ref} onClose={onClose} onCancel={(e) => locked && e.preventDefault()} onClick={(e) => !locked && e.target === ref.current && ref.current.close()} aria-label={label} className="m-auto max-h-[calc(100dvh-24px)] overflow-y-auto rounded-[22px] border-2 p-0 shadow-[0_30px_80px_-30px_rgba(1,20,8,0.45)] backdrop:bg-[rgba(1,20,8,0.35)] backdrop:backdrop-blur-[3px]" style={{ ...hubSans, width: `min(${width}px, calc(100vw - 24px))`, borderColor: FRAME, backgroundColor: SKIN.surface, color: SKIN.ink }}>
      <div className="relative">
        <button type="button" onClick={() => ref.current?.close()} disabled={locked} aria-label="Закрыть" className={`absolute right-3 top-3 z-10 flex h-10 w-10 items-center justify-center rounded-full transition-[background-color,transform] duration-150 hover:bg-[#F5F7F6] active:scale-[0.96] disabled:opacity-40 ${RING}`} style={{ color: SKIN.muted }}>
          <X aria-hidden className="h-5 w-5" />
        </button>
        {children}
      </div>
    </dialog>
  );
}

/** Переспрос перед отменой или удалением: что произойдёт и две кнопки, безопасная главная. */
export function ConfirmSheet({ title, lines, keep, act, onAct, onClose }: { title: string; lines: string[]; keep: string; act: string; onAct: () => void; onClose: () => void }) {
  const id = useId();
  return (
    <Sheet onClose={onClose} label={title}>
      <div className="hub-fade-in p-6">
        <h3 id={id} className="pr-10 text-[26px] leading-8 tracking-[-0.02em] [text-wrap:balance]" style={hubSerif}>
          {title}
        </h3>
        <ul className="mt-3 space-y-2">
          {lines.map((line) => (
            <li key={line} className="flex items-start gap-2.5 text-[14px] leading-5" style={{ color: SKIN.muted }}>
              <span aria-hidden className="mt-[7px] h-1.5 w-1.5 shrink-0 rounded-full" style={{ backgroundColor: FRAME }} />
              {line}
            </li>
          ))}
        </ul>
        <HubButton className="mt-5 w-full !h-11" onClick={onClose}>
          {keep}
        </HubButton>
        <button
          type="button"
          onClick={() => {
            onClose();
            onAct();
          }}
          className={`mt-1.5 flex h-10 w-full items-center justify-center rounded-full text-[13.5px] font-semibold hover:bg-[#FDEDEB] ${RING}`}
          style={{ color: SKIN.empty }}
        >
          {act}
        </button>
      </div>
    </Sheet>
  );
}
