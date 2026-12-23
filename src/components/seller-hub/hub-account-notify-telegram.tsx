"use client";

import Image from "next/image";
import { Check, ExternalLink, Loader2, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import { hubSans } from "./hub-ui";
import { Help } from "./hub-account-usage-bits";
import { BUTTON } from "./hub-account-connect-manage";
import { FRAMED, FRAMED_STYLE } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/** Карточка Telegram: подключение бота, пробное сообщение и проверка по шагам. Подключение общее для всей платформы KARTO. */

type Status = { configured: boolean; linked: boolean; username: string | null; firstName: string | null };
type Step = { id: string; title: string; ok: boolean; detail: string };

const SOFT = { color: SKIN.ink, backgroundColor: SKIN.panel, boxShadow: "inset 0 0 0 1px rgba(1,20,8,0.08)" } as const;
const BLUE = { color: "#fff", background: "linear-gradient(180deg, #34AEE9, #1B8FCB)", boxShadow: "0 14px 24px -16px #1B8FCB" } as const;
/** Сколько ждём нажатия «Запустить» в боте, проверяя раз в две секунды. */
const WAIT_MS = 120_000;

export function ChannelChip({ on, children, bad }: { on: boolean; bad?: boolean; children: string }) {
  return (
    <span className="inline-flex h-8 max-w-full items-center gap-2 rounded-full px-3 text-[12.5px] font-semibold" style={on ? { color: SKIN.ink, backgroundColor: "#fff", boxShadow: "0 0 0 1px rgba(1,20,8,0.09), 0 8px 18px -12px rgba(1,20,8,0.35)" } : { color: bad ? SKIN.empty : SKIN.muted, backgroundColor: bad ? SKIN.emptyWash : SKIN.panel }}>
      <span aria-hidden className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: on ? "#22A55B" : bad ? SKIN.empty : SKIN.faint }} />
      <span className="truncate">{children}</span>
    </span>
  );
}

export function TelegramCard({ onLinked }: { onLinked: (linked: boolean) => void }) {
  const [status, setStatus] = useState<Status | null>(null);
  const [failed, setFailed] = useState(false);
  const [busy, setBusy] = useState<"connect" | "unlink" | "test" | "diag" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [botUrl, setBotUrl] = useState<string | null>(null);
  const [confirmOff, setConfirmOff] = useState(false);
  const [steps, setSteps] = useState<Step[] | null>(null);
  const poll = useRef<number | undefined>(undefined);

  const stopPoll = () => window.clearInterval(poll.current);

  const load = useCallback(async (): Promise<Status | null> => {
    try {
      const res = await autoRepliesAuthorizedFetch("/api/telegram/status?shopId=main&marketplaceId=wildberries", { timeoutMs: 20_000 });
      const data = (await res.json()) as Status;
      if (!res.ok) throw new Error();
      setStatus(data);
      setFailed(false);
      onLinked(data.linked);
      if (data.linked) {
        setBotUrl(null);
        window.clearInterval(poll.current);
      }
      return data;
    } catch {
      setFailed(true);
      return null;
    }
  }, [onLinked]);

  // Обновляемся сами: сразу, при возвращении на вкладку и раз в минуту (после сбоя чаще).
  useEffect(() => {
    const first = window.setTimeout(() => void load(), 0);
    const tick = () => {
      if (document.visibilityState === "visible") void load();
    };
    const timer = window.setInterval(tick, failed ? 8_000 : 60_000);
    document.addEventListener("visibilitychange", tick);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
    };
  }, [load, failed]);
  useEffect(() => stopPoll, []);

  const connect = async () => {
    setBusy("connect");
    setMessage(null);
    try {
      const res = await autoRepliesAuthorizedFetch("/api/telegram/link-token", { method: "POST", body: JSON.stringify({ shopId: "main", marketplaceId: "wildberries" }), timeoutMs: 15_000 });
      const data = (await res.json().catch(() => ({}))) as { url?: string };
      if (!res.ok || !data.url) throw new Error();
      // Браузер может не открыть вкладку сам, поэтому рядом остаётся кнопка со ссылкой.
      setBotUrl(data.url);
      window.open(data.url, "_blank", "noopener,noreferrer");
      stopPoll();
      const started = Date.now();
      poll.current = window.setInterval(() => {
        if (Date.now() - started > WAIT_MS) stopPoll();
        else void load();
      }, 2_000);
    } catch {
      setMessage({ ok: false, text: "Не получилось открыть бота. Повторите через минуту." });
    } finally {
      setBusy(null);
    }
  };

  const unlink = async () => {
    setBusy("unlink");
    setConfirmOff(false);
    setMessage(null);
    try {
      const res = await autoRepliesAuthorizedFetch("/api/telegram/unlink", { method: "POST", body: "{}", timeoutMs: 12_000 });
      if (!res.ok) throw new Error();
      setSteps(null);
      await load();
    } catch {
      setMessage({ ok: false, text: "Не получилось отключить. Повторите через минуту." });
    } finally {
      setBusy(null);
    }
  };

  const sendTest = async () => {
    setBusy("test");
    setMessage(null);
    try {
      const res = await autoRepliesAuthorizedFetch("/api/seller-hub/notify/test", { method: "POST", timeoutMs: 75_000 });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string };
      setMessage(data.ok ? { ok: true, text: "Отправили. Загляните в чат с ботом." } : { ok: false, text: data.error && /[а-яё]/i.test(data.error) ? data.error : "Не получилось отправить." });
    } catch {
      setMessage({ ok: false, text: "Нет связи с сервером. Повторите." });
    } finally {
      setBusy(null);
    }
  };

  const diagnose = async () => {
    setBusy("diag");
    setMessage(null);
    setSteps(null);
    try {
      const res = await autoRepliesAuthorizedFetch("/api/seller-hub/notify/diagnose", { method: "GET", timeoutMs: 85_000 });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; steps?: Step[] };
      if (!data.ok || !data.steps) throw new Error();
      setSteps(data.steps);
    } catch {
      setMessage({ ok: false, text: "Проверка не дошла до сервера. Повторите." });
    } finally {
      setBusy(null);
    }
  };

  const linked = Boolean(status?.linked);
  const name = status?.username ? `@${status.username}` : status?.firstName?.trim() || "подключён";
  const spin = <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />;

  return (
    <section aria-label="Telegram" className={`${FRAMED} min-w-0 p-5`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-3">
          <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-full" style={{ boxShadow: "0 12px 20px -12px rgba(36,161,222,0.9)" }}>
            <Image src="/images/telegram-logo.png?v=2" alt="" fill sizes="44px" className="object-cover" unoptimized />
          </span>
          <h2 className="text-[19px] font-bold tracking-[-0.02em]" style={{ color: SKIN.ink }}>
            Telegram
          </h2>
          <Help about="Telegram" lines={["Уведомления приходят в мессенджер, даже когда сайт закрыт.", "Боту можно написать и спросить, как дела в магазине.", "Сюда же приходят отзывы полуавтоматического режима.", "Подключение общее для всей платформы KARTO."]} />
        </div>
        <ChannelChip on={linked}>{status ? (linked ? name : "Не подключён") : "Проверяем"}</ChannelChip>
      </div>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {!status ? (
          <p className="text-[13px]" style={{ color: SKIN.muted }}>
            {failed ? "Статус отвечает дольше обычного, повторяем сами." : "Узнаём, подключён ли бот."}
          </p>
        ) : !status.configured && !linked ? (
          <p className="text-[13px]" style={{ color: SKIN.muted }}>
            Бот временно недоступен.
          </p>
        ) : linked ? (
          <>
            <button type="button" onClick={() => void sendTest()} disabled={busy !== null} className={BUTTON} style={BLUE}>
              {busy === "test" ? spin : null}
              Отправить пробное
            </button>
            <button type="button" onClick={() => void diagnose()} disabled={busy !== null} className={BUTTON} style={SOFT}>
              {busy === "diag" ? spin : null}
              Проверить по шагам
            </button>
            <button type="button" onClick={() => (confirmOff ? void unlink() : setConfirmOff(true))} onBlur={() => setConfirmOff(false)} disabled={busy !== null} className={`${BUTTON} ml-auto min-w-0`} style={confirmOff ? { color: "#fff", backgroundColor: SKIN.empty } : { color: SKIN.muted }}>
              {busy === "unlink" ? spin : null}
              {confirmOff ? "Точно отключить?" : "Отключить"}
            </button>
          </>
        ) : (
          <>
            <button type="button" onClick={() => void connect()} disabled={busy !== null} className={BUTTON} style={BLUE}>
              {busy === "connect" ? spin : null}
              Подключить бота
            </button>
            {botUrl ? (
              <a href={botUrl} target="_blank" rel="noopener noreferrer" className={BUTTON} style={SOFT}>
                Открыть Telegram
                <ExternalLink className="h-3.5 w-3.5" aria-hidden />
              </a>
            ) : (
              <button type="button" onClick={() => void diagnose()} disabled={busy !== null} className={BUTTON} style={SOFT}>
                {busy === "diag" ? spin : null}
                Проверить по шагам
              </button>
            )}
            {botUrl ? (
              <p className="basis-full text-[12.5px]" style={{ color: SKIN.muted }}>
                Нажмите в боте «Запустить»: подключение появится здесь само.
              </p>
            ) : null}
          </>
        )}
      </div>

      {message ? (
        <p role="status" className="hub-rise mt-3 rounded-[12px] px-3.5 py-2.5 text-[13px] leading-5" style={{ backgroundColor: message.ok ? SKIN.accentSoft : SKIN.emptyWash, color: message.ok ? SKIN.ink : SKIN.empty }}>
          {message.text}
        </p>
      ) : null}

      {steps ? (
        <div className="hub-rise mt-3 rounded-[16px] p-3.5" style={{ backgroundColor: SKIN.panel }}>
          <div className="flex items-center justify-between">
            <p className="text-[13px] font-semibold" style={{ color: SKIN.ink }}>
              Проверка по шагам
            </p>
            <button type="button" onClick={() => setSteps(null)} aria-label="Закрыть проверку" className={`relative flex h-6 w-6 items-center justify-center rounded-full after:absolute after:-inset-2 ${RING}`} style={{ color: SKIN.muted }}>
              <X className="h-3.5 w-3.5" aria-hidden />
            </button>
          </div>
          <ul className="mt-2 space-y-2">
            {steps.map((s) => (
              <li key={s.id} className="flex gap-2.5">
                <span aria-hidden className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: s.ok ? "#3E8A0B" : SKIN.empty }}>
                  {s.ok ? <Check className="h-3 w-3" strokeWidth={3.2} /> : <X className="h-3 w-3" strokeWidth={3} />}
                </span>
                <span className="min-w-0">
                  <span className="block text-[13px] font-semibold leading-5" style={{ color: SKIN.ink }}>
                    {s.title}
                    <span className="sr-only">{s.ok ? ": в порядке" : ": ошибка"}</span>
                  </span>
                  <span className="block break-words text-[12.5px] leading-[17px]" style={{ color: SKIN.muted }}>
                    {s.detail}
                  </span>
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </section>
  );
}
