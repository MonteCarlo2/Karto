"use client";

import { type InputHTMLAttributes, type ReactNode, useState } from "react";
import { Eye, EyeOff, type LucideIcon } from "lucide-react";
import { RING, SKIN } from "@/components/seller-hub/hub-account-usage-skin";

/**
 * Общие детали страницы «Аккаунт»: раздел с подписью слева, строки настроек со значком, кнопки и поле ввода.
 * Без белых карточек, разделы делит тонкая линия. Раскладка по мотивам Account Settings с 21st.
 */

export function Section({ id, title, sub, children }: { id: string; title: string; sub: string; children: ReactNode }) {
  return (
    <section id={id} aria-label={title} className="grid scroll-mt-4 gap-x-10 gap-y-3 border-t py-8 md:grid-cols-[230px_minmax(0,1fr)]" style={{ borderColor: SKIN.line }}>
      <div>
        <h2 className="text-[18px] font-semibold leading-6 tracking-[-0.018em]">{title}</h2>
        <p className="mt-1 max-w-[30ch] text-[13.5px] leading-[19px] [text-wrap:pretty]" style={{ color: SKIN.muted }}>
          {sub}
        </p>
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** Квадрат под значок. */
export function Tile({ icon: Icon, tone = "plain", children }: { icon?: LucideIcon; tone?: "plain" | "danger"; children?: ReactNode }) {
  const fill = tone === "danger" ? "#FDEDEB" : SKIN.panel;
  return (
    <span aria-hidden className="flex h-12 w-12 shrink-0 items-center justify-center rounded-[15px]" style={{ backgroundColor: fill, color: tone === "danger" ? SKIN.empty : SKIN.ink, boxShadow: "inset 0 0 0 1px rgba(1,20,8,0.07)" }}>
      {Icon ? <Icon className="h-[21px] w-[21px]" strokeWidth={1.7} /> : children}
    </span>
  );
}

/** Строка настройки: значок, название с пояснением и действие справа (на узком экране под текстом). */
export function Row({ tile, title, sub, children }: { tile: ReactNode; title: ReactNode; sub: ReactNode; children?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2.5 border-t py-4 first:border-t-0 first:pt-0 last:pb-0" style={{ borderColor: SKIN.line }}>
      {tile}
      <div className="min-w-0 flex-1 basis-[150px]">
        <p className="break-words text-[15.5px] font-semibold leading-[22px] tracking-[-0.008em]">{title}</p>
        <p className="mt-0.5 break-words text-[13.5px] leading-[19px] [text-wrap:pretty]" style={{ color: SKIN.muted }}>
          {sub}
        </p>
      </div>
      {children ? <div className="shrink-0 max-sm:basis-full max-sm:pl-16">{children}</div> : null}
    </div>
  );
}

const LOOK = {
  plain: "bg-white text-[#011408] shadow-[inset_0_0_0_1px_#D3DAD5,0_1px_2px_rgba(1,20,8,0.06)] hover:bg-[#F5F7F6] hover:shadow-[inset_0_0_0_1px_#8B958E,0_6px_14px_-10px_rgba(1,20,8,0.5)]",
  danger: "bg-white text-[#B3261E] shadow-[inset_0_0_0_1px_#F0C3BE,0_1px_2px_rgba(1,20,8,0.05)] hover:bg-[#B3261E] hover:text-white hover:shadow-[0_8px_18px_-10px_rgba(179,38,30,0.8)]",
};

export function Action({ children, onClick, icon: Icon, danger, disabled }: { children: ReactNode; onClick: () => void; icon?: LucideIcon; danger?: boolean; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`inline-flex h-11 min-w-[128px] items-center justify-center gap-2 rounded-full px-5 text-[14px] font-semibold transition-[background-color,box-shadow,color,transform] duration-150 hover:-translate-y-px active:translate-y-0 active:scale-[0.96] disabled:opacity-50 ${danger ? LOOK.danger : LOOK.plain} ${RING}`}>
      {Icon ? <Icon className="h-[17px] w-[17px] shrink-0" strokeWidth={2} aria-hidden /> : null}
      {children}
    </button>
  );
}

export const On = ({ text }: { text: string }) => (
  <span className="inline-flex h-9 items-center gap-2 rounded-full px-3.5 text-[13px] font-semibold" style={{ backgroundColor: SKIN.accentSoft }}>
    <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: SKIN.accent }} />
    {text}
  </span>
);

export function Field({ label, secret, ...input }: { label: string; secret?: boolean } & InputHTMLAttributes<HTMLInputElement>) {
  const [shown, setShown] = useState(false);
  return (
    <label className="block">
      <span className="text-[13px] font-medium" style={{ color: SKIN.muted }}>
        {label}
      </span>
      <span className="relative mt-1 block">
        <input {...input} type={secret && !shown ? "password" : "text"} className={`h-12 w-full rounded-[13px] bg-white px-4 text-[15px] shadow-[inset_0_0_0_1px_#D3DAD5] outline-none transition-shadow focus:shadow-[inset_0_0_0_2px_#011408] ${secret ? "pr-12" : ""}`} />
        {secret ? (
          <button type="button" onClick={() => setShown((v) => !v)} aria-label={shown ? "Скрыть пароль" : "Показать пароль"} className={`absolute right-1 top-1 flex h-10 w-10 items-center justify-center rounded-[10px] ${RING}`} style={{ color: SKIN.faint }}>
            {shown ? <EyeOff className="h-[18px] w-[18px]" aria-hidden /> : <Eye className="h-[18px] w-[18px]" aria-hidden />}
          </button>
        ) : null}
      </span>
    </label>
  );
}
