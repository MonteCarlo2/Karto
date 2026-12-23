"use client";

import { Check, ExternalLink, Loader2 } from "lucide-react";
import { useState, type ReactNode } from "react";
import { connectError } from "@/lib/seller-hub/connect-errors";
import { hubSans } from "./hub-ui";
import { FRAMED, FRAMED_STYLE } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/** Управление подключением. Итог каждой кнопки виден прямо в её строке: идёт, получилось или почему нет. */

export type ManageResult = { kind: "sync" | "check"; busy: boolean; error: string | null; notice: string | null; done: boolean } | null;

export const BUTTON = `inline-flex h-10 min-w-[128px] items-center justify-center gap-2 rounded-[11px] px-4 text-[13.5px] font-semibold transition-[filter,transform,opacity,background-color] duration-150 hover:brightness-[0.97] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-45 ${RING}`;
const SOFT = { color: SKIN.ink, backgroundColor: SKIN.panel, boxShadow: "inset 0 0 0 1px rgba(1,20,8,0.08)" } as const;

function Row({ title, text, tone = "idle", children }: { title: string; text: string; tone?: "idle" | "busy" | "good" | "bad"; children: ReactNode }) {
  return (
    <li className="flex flex-wrap items-center gap-x-5 gap-y-2.5 border-t py-3.5 first:border-t-0" style={{ borderColor: SKIN.line }}>
      <div className="min-w-0 flex-1 basis-[240px]">
        <p className="text-[14.5px] font-semibold leading-5" style={{ color: SKIN.ink }}>
          {title}
        </p>
        <p role="status" className="mt-0.5 flex items-start gap-1.5 text-[12.5px] leading-[18px]" style={{ color: tone === "bad" ? SKIN.empty : tone === "good" ? "#2F6E0A" : SKIN.muted }}>
          {tone === "good" ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0" strokeWidth={3} aria-hidden /> : null}
          <span className="min-w-0">{text}</span>
        </p>
        {tone === "busy" ? (
          <span aria-hidden className="mt-2 block h-1 max-w-[280px] overflow-hidden rounded-full" style={{ backgroundColor: SKIN.line }}>
            <span className="block h-full w-1/2 animate-pulse rounded-full motion-reduce:animate-none" style={{ backgroundColor: "#3B78C9" }} />
          </span>
        ) : null}
      </div>
      <div className="flex shrink-0 flex-wrap gap-2">{children}</div>
    </li>
  );
}

export function ConnectManage({ marketName, cabinetUrl, result, busy, connected, canDisconnect, disconnectError, onSync, onCheck, onDisconnect }: { marketName: string; cabinetUrl: string; result: ManageResult; busy: boolean; connected: boolean; canDisconnect: boolean; disconnectError: string | null; onSync: () => void; onCheck: () => void; onDisconnect: () => void }) {
  const [confirmOff, setConfirmOff] = useState(false);

  const state = (kind: "sync" | "check", idle: string, working: string, success: string) => {
    if (result?.kind !== kind) return { text: idle, tone: "idle" as const };
    if (result.busy) return { text: result.notice ?? working, tone: "busy" as const };
    if (result.error) {
      const e = connectError(result.error);
      return { text: `${e.title}. ${e.text}`, tone: "bad" as const };
    }
    return result.done ? { text: result.notice ?? success, tone: "good" as const } : { text: idle, tone: "idle" as const };
  };
  const sync = state("sync", "Карточки, цены и остатки, не дожидаясь расписания", "Читаем кабинет, это занимает до минуты", "Товары обновлены");
  const check = state("check", "Действует ли токен и что по нему открыто", "Спрашиваем у Wildberries", "Токен работает");
  const spin = <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />;

  return (
    <section aria-label="Управление" className={`${FRAMED} min-w-0 px-5 pb-1.5 pt-5`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <h2 className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: SKIN.ink }}>
        Управление
      </h2>
      <ul className="mt-1.5">
        <Row title="Обновить товары из кабинета" text={sync.text} tone={sync.tone}>
          <button type="button" onClick={onSync} disabled={!connected || busy} className={BUTTON} style={{ color: "#234E82", backgroundColor: "#E4F0FF" }}>
            {sync.tone === "busy" ? spin : null}
            {sync.tone === "busy" ? "Обновляем" : "Обновить"}
          </button>
        </Row>
        <Row title="Проверить подключение" text={check.text} tone={check.tone}>
          <button type="button" onClick={onCheck} disabled={!connected || busy} className={BUTTON} style={{ color: "#5B179E", backgroundColor: "#F3EBFC" }}>
            {check.tone === "busy" ? spin : null}
            {check.tone === "busy" ? "Проверяем" : "Проверить"}
          </button>
        </Row>
        <Row title="Токены в кабинете Wildberries" text="Создать новый, посмотреть срок или удалить старый">
          <a href={cabinetUrl} target="_blank" rel="noopener noreferrer" className={BUTTON} style={SOFT}>
            Открыть
            <ExternalLink className="h-3.5 w-3.5" aria-hidden />
          </a>
        </Row>
        <Row title={`Отключить ${marketName}`} tone={disconnectError ? "bad" : "idle"} text={disconnectError ? connectError(disconnectError).text : confirmOff ? "Точно? Токен удалится с сервера. Товары в KARTO и кабинет Wildberries не изменятся" : "Товары в KARTO останутся, подключить можно снова"}>
          {confirmOff ? (
            <>
              <button type="button" onClick={() => setConfirmOff(false)} className={BUTTON} style={SOFT}>
                Оставить
              </button>
              <button type="button" onClick={() => { setConfirmOff(false); onDisconnect(); }} className={BUTTON} style={{ color: "#fff", backgroundColor: SKIN.empty }}>
                Да, отключить
              </button>
            </>
          ) : (
            <button type="button" onClick={() => setConfirmOff(true)} disabled={!canDisconnect || busy} className={BUTTON} style={{ color: SKIN.empty, backgroundColor: SKIN.emptyWash }}>
              Отключить
            </button>
          )}
        </Row>
      </ul>
    </section>
  );
}
