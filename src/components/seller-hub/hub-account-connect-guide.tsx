"use client";

import { Check, ExternalLink, UserRound } from "lucide-react";
import { useState, type ReactNode } from "react";
import type { SellerHubApiGuide } from "@/lib/seller-hub/api-guide";
import { WB_CATEGORIES, WB_SERVICE_REGISTERED } from "@/lib/seller-hub/wb-token-info";
import { hubSans } from "./hub-ui";
import { Help } from "./hub-account-usage-bits";
import { FRAMED, FRAMED_STYLE } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/**
 * «Как получить токен»: по одному шагу за раз, рядом рисунок экрана Wildberries.
 * Это рисунки, а не снимки: названия кнопок и порядок взяты из документации WB, нужное место обведено.
 */

const WB = "#7A2BC4";
const WB_SOFT = "#F3EBFC";
const ring = { boxShadow: `0 0 0 2px ${WB}, 0 0 0 6px rgba(122,43,196,0.14)` } as const;

function Screen({ path, children }: { path: string; children: ReactNode }) {
  return (
    <div aria-hidden className="min-w-0 select-none overflow-hidden rounded-[14px] bg-white" style={{ boxShadow: "0 0 0 1px rgba(1,20,8,0.09), 0 18px 32px -24px rgba(1,20,8,0.45)" }}>
      <div className="flex items-center gap-2 border-b px-3 py-2" style={{ borderColor: SKIN.line, backgroundColor: SKIN.panel }}>
        <span className="flex gap-1">
          {[0, 1, 2].map((i) => (
            <span key={i} className="h-2 w-2 rounded-full" style={{ backgroundColor: SKIN.lineStrong }} />
          ))}
        </span>
        <span className="min-w-0 flex-1 truncate rounded-[6px] bg-white px-2 py-0.5 text-[11.5px]" style={{ color: SKIN.muted }}>
          {path}
        </span>
      </div>
      <div className="min-h-[200px] p-5 text-[13.5px]" style={{ color: SKIN.ink }}>
        {children}
      </div>
    </div>
  );
}

const Line = ({ w }: { w: string }) => <span className="block h-2 rounded-full" style={{ width: w, backgroundColor: SKIN.line }} />;

function MenuShot() {
  return (
    <Screen path="seller.wildberries.ru">
      <div className="flex items-start justify-between gap-4">
        <div className="flex-1 space-y-2.5 pt-1">
          <Line w="55%" />
          <Line w="80%" />
          <Line w="68%" />
          <Line w="40%" />
        </div>
        <div className="w-[170px] shrink-0">
          <div className="ml-auto flex w-fit items-center gap-1.5 rounded-full border px-2.5 py-1" style={{ borderColor: SKIN.line }}>
            <UserRound className="h-3.5 w-3.5" /> Профиль
          </div>
          <div className="mt-2 space-y-1 rounded-[10px] border p-1.5" style={{ borderColor: SKIN.line }}>
            <p className="px-2 py-1" style={{ color: SKIN.faint }}>Настройки</p>
            <p className="rounded-[7px] px-2 py-1.5 font-semibold" style={ring}>Интеграции по API</p>
            <p className="px-2 py-1" style={{ color: SKIN.faint }}>Выйти</p>
          </div>
        </div>
      </div>
    </Screen>
  );
}

function CreateShot() {
  return (
    <Screen path="Интеграции по API">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-[14px] font-semibold">Интеграции по API</p>
        <span className="rounded-[8px] px-2.5 py-1.5 font-semibold text-white" style={{ backgroundColor: WB, ...ring }}>+ Создать токен</span>
      </div>
      <div className="mt-5 rounded-[10px] border p-3" style={{ borderColor: SKIN.line }}>
        <p className="font-semibold">Создание токена</p>
        <div className="mt-2.5 flex flex-wrap gap-2">
          <span className="rounded-[7px] border px-2.5 py-1" style={{ borderColor: SKIN.line, color: SKIN.faint }}>Для сервиса из каталога</span>
          <span className="rounded-[7px] px-2.5 py-1 font-semibold" style={ring}>Для интеграции вручную</span>
        </div>
      </div>
    </Screen>
  );
}

function TypeShot() {
  const options: Array<[string, boolean]> = [
    ["Базовый токен", true],
    ["Персональный токен", false],
    ["Тестовый токен", false],
  ];
  return (
    <Screen path="Создание токена">
      <p style={{ color: SKIN.muted }}>Тип токена</p>
      <div className="mt-2 space-y-2">
        {options.map(([name, on]) => (
          <div key={name} className="flex items-center gap-2.5 rounded-[9px] border px-2.5 py-1.5" style={on ? { borderColor: "transparent", ...ring } : { borderColor: SKIN.line, color: SKIN.faint }}>
            <span className="h-3.5 w-3.5 shrink-0 rounded-full border-2" style={{ borderColor: on ? WB : SKIN.lineStrong, background: on ? `radial-gradient(circle, ${WB} 0 3px, #fff 4px)` : "#fff" }} />
            <span className={on ? "font-semibold" : ""}>{name}</span>
          </div>
        ))}
      </div>
      <p className="mt-3" style={{ color: SKIN.muted }}>Название</p>
      <p className="mt-1 rounded-[8px] border px-2.5 py-1.5" style={{ borderColor: SKIN.line }}>KARTO</p>
    </Screen>
  );
}

function CategoriesShot() {
  return (
    <Screen path="Категории и доступ">
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5">
        {WB_CATEGORIES.map((c) => (
          <li key={c.id} className="flex min-w-0 items-center gap-2">
            <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] text-white" style={{ backgroundColor: WB }}>
              <Check className="h-3 w-3" strokeWidth={3} />
            </span>
            <span className="min-w-0 leading-4">{c.label}</span>
          </li>
        ))}
      </ul>
      <div className="mt-3.5 flex flex-wrap gap-2">
        <span className="rounded-[7px] px-2.5 py-1 font-semibold" style={ring}>Чтение и запись</span>
        <span className="rounded-[7px] border px-2.5 py-1" style={{ borderColor: SKIN.line, color: SKIN.muted }}>Только чтение</span>
      </div>
    </Screen>
  );
}

function CopyShot() {
  return (
    <Screen path="Готово">
      <p className="text-[14px] font-semibold">Ваш токен</p>
      <p className="mt-2 break-all rounded-[9px] border px-3 py-2.5 font-mono text-[11.5px] leading-[18px]" style={{ borderColor: SKIN.line, backgroundColor: SKIN.panel, color: SKIN.muted }}>
        eyJhbGciOiJFUzI1NiIsImtpZCI6IjIwMjYwMzAydjEiLCJ0eXAiOiJKV1QifQ.eyJhY2MiOjEsImVudCI6MSwiZXhwIjoxNzk1…
      </p>
      <p className="mt-2 text-[11.5px]" style={{ color: SKIN.muted }}>После закрытия окна токен посмотреть нельзя</p>
      <span className="mt-3 inline-block rounded-[8px] px-3 py-1.5 font-semibold text-white" style={{ backgroundColor: WB, ...ring }}>Скопировать и закрыть</span>
    </Screen>
  );
}

const SHOTS = [MenuShot, CreateShot, TypeShot, CategoriesShot, CopyShot];

const NAV = `inline-flex h-10 items-center justify-center rounded-[11px] px-4 text-[13.5px] font-semibold transition-[background-color,transform,opacity] duration-150 active:scale-[0.96] disabled:pointer-events-none disabled:opacity-0 ${RING}`;

export function ConnectGuide({ guide, isWb, onDone }: { guide: SellerHubApiGuide; isWb: boolean; /** Последний шаг: перейти к полю токена. */ onDone: () => void }) {
  const [at, setAt] = useState(0);
  const total = guide.steps.length;
  const index = Math.min(at, total - 1);
  const step = guide.steps[index]!;
  const last = index === total - 1;
  const Shot = isWb ? SHOTS[index] : undefined;
  return (
    <section id="token-guide" aria-label="Как получить токен" className={`${FRAMED} flex min-w-0 flex-col p-5`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: SKIN.ink }}>
            Как получить токен
          </h2>
          <Help about="Как получить токен" lines={[`${total} шагов в кабинете, пара минут.`, isWb && "Рисунки показывают, где нажать. Названия кнопок взяты из документации Wildberries."]} />
        </div>
        <a href={guide.cabinetUrl} target="_blank" rel="noopener noreferrer" className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[13px] font-semibold transition-[filter] duration-150 hover:brightness-[0.97] ${RING}`} style={{ color: "#5B179E", backgroundColor: WB_SOFT }}>
          {isWb ? "Открыть Wildberries" : "Открыть кабинет"}
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>

      <ol className="mt-4 flex gap-1.5">
        {guide.steps.map((s, i) => (
          <li key={s.title} className="min-w-0 flex-1">
            <button type="button" onClick={() => setAt(i)} aria-label={`Шаг ${i + 1}: ${s.title}`} aria-current={i === index ? "step" : undefined} className={`flex h-10 w-full flex-col justify-end gap-1.5 rounded-[6px] text-left ${RING}`}>
              <span className="text-[13px] font-semibold tabular-nums" style={{ color: i === index ? SKIN.ink : SKIN.faint }}>
                {i + 1}
              </span>
              <span aria-hidden className="block h-1.5 rounded-full transition-colors duration-300" style={{ backgroundColor: i <= index ? WB : SKIN.line }} />
            </button>
          </li>
        ))}
      </ol>

      <div key={index} className="hub-rise mt-4 flex-1">
        <h3 className="text-[17.5px] font-semibold leading-6 [text-wrap:balance]" style={{ color: SKIN.ink }}>
          {step.title}
        </h3>
        <p className="mt-1.5 max-w-[60ch] text-[14.5px] leading-[22px] [text-wrap:pretty] sm:min-h-[66px]" style={{ color: SKIN.muted }}>
          {step.description}
        </p>
        {isWb && index === 2 && !WB_SERVICE_REGISTERED ? (
          <p className="mt-2 rounded-[10px] px-3 py-2 text-[12.5px] leading-[18px]" style={{ backgroundColor: SKIN.lowWash, color: SKIN.low }}>
            Пока KARTO не зарегистрирован в Wildberries как сервис, по базовому токену часть данных обновляется всего несколько раз в час.
          </p>
        ) : null}
        {!isWb && step.bullets ? (
          <p className="mt-2 text-[13.5px]" style={{ color: SKIN.ink }}>
            {step.bullets.join(", ")}
          </p>
        ) : null}
        {Shot ? (
          <div className="mt-3">
            <Shot />
          </div>
        ) : null}
      </div>

      <div className="mt-4 flex items-center justify-between gap-3">
        <button type="button" onClick={() => setAt(index - 1)} disabled={index === 0} className={`${NAV} hover:bg-[#EDF1EE]`} style={{ color: SKIN.muted, backgroundColor: SKIN.panel }}>
          Назад
        </button>
        <button type="button" onClick={() => (last ? onDone() : setAt(index + 1))} className={`${NAV} hover:brightness-[0.97]`} style={{ color: "#5B179E", backgroundColor: WB_SOFT }}>
          {last ? "Вставить токен" : "Дальше"}
        </button>
      </div>

      {isWb && !WB_SERVICE_REGISTERED && (
        <p className="mt-4 text-[13px] leading-relaxed" style={{ color: SKIN.muted }}>
          Сейчас для подключения KARTO используйте базовый токен. Мы планируем стать официальным партнёром Wildberries и готовим подключение через сервисный токен.
        </p>
      )}
      <p className="mt-3 flex flex-wrap gap-x-4 gap-y-1 border-t pt-3" style={{ borderColor: SKIN.line }}>
        {guide.officialDocs.map((d) => (
          <a key={d.url} href={d.url} target="_blank" rel="noopener noreferrer" className={`inline-flex min-h-8 items-center gap-1.5 text-[12.5px] font-medium hover:underline ${RING}`} style={{ color: SKIN.muted }}>
            {d.label}
            <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        ))}
      </p>
    </section>
  );
}
