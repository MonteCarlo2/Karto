"use client";

import { useReducedMotion } from "framer-motion";
import Image from "next/image";
import { Check, ChevronDown, X } from "lucide-react";
import { useState, type ReactNode } from "react";
import { tokenDaysText, tokenExpiryLevel } from "@/lib/seller-hub/token-expiry";
import { WB_CATEGORIES, WB_TOKEN_TYPE_NAME, type WbTokenInfo } from "@/lib/seller-hub/wb-token-info";
import { formatInt, hubSans } from "./hub-ui";
import { Help } from "./hub-account-usage-bits";
import { FRAMED, FRAMED_STYLE, plural } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/** Верх «Подключений»: кабинет, четыре плитки (срок, тип, товары, доступы) и предупреждения. */

// Без «г.» на конце: дата стоит в конце фраз, иначе получается «2027 г..».
export const fmtDay = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", year: "numeric" }).replace(/\s*г\.$/, "");

type Tone = "ok" | "low" | "empty";

/** Ячейка сводки: подпись, крупное значение и одна строка под ним. Цвет появляется, только когда есть что поправить. */
function Fact({ title, value, sub, help, tone = "ok" }: { title: string; value: string; sub?: ReactNode; help?: string[]; tone?: Tone }) {
  const ink = tone === "empty" ? SKIN.empty : tone === "low" ? SKIN.low : null;
  return (
    <li className="flex min-w-0 flex-col px-4 py-4 sm:px-5" style={{ backgroundColor: tone === "empty" ? SKIN.emptyWash : tone === "low" ? SKIN.lowWash : "#fff" }}>
      <div className="flex min-h-6 items-center gap-2">
        <h3 className="text-[13px] font-medium leading-5" style={{ color: ink ?? SKIN.muted }}>
          {title}
        </h3>
        {help ? <Help about={title} lines={help} /> : null}
      </div>
      <p className={`mt-1.5 whitespace-nowrap font-bold leading-8 tracking-[-0.03em] tabular-nums ${value.length > 9 ? "text-[17px] sm:text-[23px]" : "text-[27px]"}`} style={{ color: ink ?? SKIN.ink }}>
        {value}
      </p>
      <div className="mt-0.5 text-[12.5px] leading-[18px]" style={{ color: ink ?? SKIN.muted }}>
        {sub}
      </div>
    </li>
  );
}

export type StatusProps = {
  logo: string;
  marketName: string;
  sellerName: string | null;
  connected: boolean;
  failed: boolean;
  syncedAt: string | null;
  info: WbTokenInfo | null | undefined;
  isWb: boolean;
  days: number | null;
  expiresAt?: string;
  products: { used: number | null; limit: number | null };
  onReplace: () => void;
};

export function ConnectStatus({ logo, marketName, sellerName, connected, failed, syncedAt, info, isWb, days, expiresAt, products, onReplace }: StatusProps) {
  const calm = useReducedMotion();
  const [showAccess, setShowAccess] = useState(false);
  const level = tokenExpiryLevel(days);
  const dayTone: Tone = level === "expired" || level === "urgent" ? "empty" : level === "soon" ? "low" : "ok";
  const open = connected ? (info?.categories ?? null) : null;
  const missing = open ? WB_CATEGORIES.filter((c) => !open.includes(c.id)) : [];
  const { used, limit } = products;
  const over = used != null && limit != null && used > limit;
  const free = used != null && limit != null ? limit - used : null;
  const label = connected ? "Подключён" : failed ? "Ошибка подключения" : "Не подключён";

  return (
    <section aria-label="Подключение" className={`${FRAMED} min-w-0 p-4 sm:p-5`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex min-w-0 items-center gap-3.5">
          <span className="relative h-[52px] w-[52px] shrink-0 overflow-hidden rounded-[15px]" style={{ outline: "1px solid rgba(0,0,0,0.1)", outlineOffset: -1, boxShadow: "0 12px 20px -14px rgba(122,43,196,0.8)" }}>
            <Image src={logo} alt="" fill className="object-cover" sizes="52px" unoptimized />
          </span>
          <div className="min-w-0">
            <h2 className="truncate text-[22px] font-bold leading-7 tracking-[-0.025em]" style={{ color: SKIN.ink }}>
              {sellerName || marketName}
            </h2>
            <p className="text-[13px] leading-5" style={{ color: SKIN.muted }}>
              {connected ? (syncedAt ? `${marketName}. Товары обновлены ${new Date(syncedAt).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" })}` : marketName) : "Вставьте токен, и мы сразу загрузим товары"}
            </p>
          </div>
        </div>
        <span className="inline-flex h-9 items-center gap-2.5 rounded-full bg-white pl-3.5 pr-4 text-[13px] font-medium" style={{ color: failed && !connected ? SKIN.empty : SKIN.ink, boxShadow: "0 0 0 1px rgba(1,20,8,0.09), 0 8px 18px -12px rgba(1,20,8,0.35)" }}>
          <span aria-hidden className="relative flex h-[7px] w-[7px]">
            {connected && !calm ? <span className="absolute inset-0 animate-ping rounded-full [animation-duration:2.4s]" style={{ backgroundColor: "#22A55B", opacity: 0.55 }} /> : null}
            <span className="relative h-[7px] w-[7px] rounded-full" style={{ backgroundColor: connected ? "#22A55B" : failed ? SKIN.empty : SKIN.faint }} />
          </span>
          {label}
        </span>
      </div>

      {connected ? (
        <ul className="mt-4 grid grid-cols-2 gap-px overflow-hidden rounded-[16px] lg:grid-cols-4" style={{ backgroundColor: SKIN.line, boxShadow: `0 0 0 1px ${SKIN.line}` }}>
          <Fact
            title="Срок токена"
            tone={dayTone}
            value={days == null ? "—" : days <= 0 ? "Истёк" : tokenDaysText(days)}
            sub={
              <>
                {expiresAt ? `${days != null && days <= 0 ? "с" : "до"} ${fmtDay(expiresAt)}` : "дату прочитаем из токена"}
                {dayTone !== "ok" ? (
                  <button type="button" onClick={onReplace} className={`ml-2 rounded-[4px] font-bold underline underline-offset-2 ${RING}`}>
                    Заменить
                  </button>
                ) : null}
              </>
            }
            help={["Wildberries выдаёт токен на полгода.", "Напомним в «Событиях» за 14, 7 и 3 дня.", "Когда срок кончится, данные кабинета перестанут обновляться."]}
          />
          <Fact
            title="Тип токена"
            tone={info && info.type !== "base" && info.type !== "personal" && info.type !== "unknown" ? "low" : "ok"}
            value={info ? WB_TOKEN_TYPE_NAME[info.type] : info === undefined ? "…" : "—"}
            sub={info?.readOnly == null ? (info === undefined ? "проверяем" : null) : info.readOnly ? "только чтение" : "чтение и запись"}
          />
          <Fact
            title={limit == null ? "Товаров в каталоге" : "Товары по тарифу"}
            tone={over ? "low" : "ok"}
            value={used == null ? "—" : limit == null ? formatInt(used) : `${formatInt(used)} из ${formatInt(limit)}`}
            sub={limit == null ? null : over ? `на ${formatInt(-free!)} больше, чем входит` : free === 0 ? "мест больше нет" : free != null ? `можно ещё ${formatInt(free)}` : null}
          />
          <Fact
            title="Доступы"
            tone={missing.length ? "low" : "ok"}
            value={open ? `${open.length} из ${WB_CATEGORIES.length}` : info === undefined ? "…" : "—"}
            sub={
              isWb ? (
                <button type="button" onClick={() => setShowAccess((v) => !v)} aria-expanded={showAccess} className={`relative inline-flex items-center gap-1 rounded-[4px] font-semibold after:absolute after:-inset-2 ${RING}`} style={{ color: missing.length ? SKIN.low : "#6A1FB5" }}>
                  {showAccess ? "Свернуть" : "Что открыто"}
                  <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${showAccess ? "rotate-180" : ""}`} aria-hidden />
                </button>
              ) : null
            }
          />
        </ul>
      ) : null}

      {connected && isWb && showAccess ? (
        <ul className="hub-rise mt-3 grid gap-x-6 gap-y-3 rounded-[16px] p-4 sm:grid-cols-2 lg:grid-cols-3" style={{ backgroundColor: SKIN.panel }}>
          {WB_CATEGORIES.map((c) => {
            const has = open ? open.includes(c.id) : null;
            return (
              <li key={c.id} className="flex gap-2.5">
                <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-[6px]" style={{ backgroundColor: has ? SKIN.fill.bottom : has === false ? SKIN.emptyWash : "#fff", color: has === false ? SKIN.empty : SKIN.ink }}>
                  {has ? <Check className="h-3 w-3" strokeWidth={3.2} /> : has === false ? <X className="h-3 w-3" strokeWidth={3} /> : null}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13.5px] font-semibold leading-5" style={{ color: SKIN.ink }}>
                    {c.label}
                    <span className="sr-only">{has ? ": открыто" : has === false ? ": нет доступа" : ""}</span>
                  </span>
                  <span className="block text-[12.5px] leading-[17px]" style={{ color: SKIN.muted }}>
                    {c.purpose}
                    {c.required ? ". Без неё не подключить" : ""}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}

      {connected && over ? (
        <p className="mt-3 rounded-[16px] px-4 py-3 text-[13.5px] leading-5" style={{ backgroundColor: SKIN.lowWash, color: SKIN.low }}>
          <span className="font-semibold">Товаров больше, чем в тарифе:</span> {formatInt(used!)} {plural(used!, "товар", "товара", "товаров")} из {formatInt(limit!)}.
        </p>
      ) : null}
    </section>
  );
}
