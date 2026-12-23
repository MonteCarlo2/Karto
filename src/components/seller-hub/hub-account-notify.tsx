"use client";

import { motion, useReducedMotion } from "framer-motion";
import { ChevronDown } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { browserPermission, playChime, requestBrowserPermission, showBrowserNotification, type BrowserPermission } from "@/lib/seller-hub/browser-notify";
import { AgentSwitch } from "./hub-agents-ui";
import { hubSans } from "./hub-ui";
import { useUserSetting } from "./use-user-setting";
import { BUTTON } from "./hub-account-connect-manage";
import { ChannelChip, TelegramCard } from "./hub-account-notify-telegram";
import { Help, POP_STYLE } from "./hub-account-usage-bits";
import { FRAMED, FRAMED_STYLE } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";
import { useSellerHubDemo } from "./demo-context";

/**
 * «Уведомления»: сверху два канала (Telegram и браузер), ниже что присылать, тихие часы и правила ленты «События».
 * Настройки хранятся на сервере и сохраняются сразу. Объяснения под вопросиком.
 */

const hourLabel = (h: number) => `${String(h).padStart(2, "0")}:00`;
const SOFT = { color: SKIN.ink, backgroundColor: SKIN.panel, boxShadow: "inset 0 0 0 1px rgba(1,20,8,0.08)" } as const;

function Card({ title, help, side, children }: { title: string; help?: string[]; side?: ReactNode; children: ReactNode }) {
  return (
    <section aria-label={title} className={`${FRAMED} min-w-0 p-5`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <div className="flex items-center justify-between gap-3">
        <div className="flex min-w-0 items-center gap-2.5">
          <h2 className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: SKIN.ink }}>
            {title}
          </h2>
          {help ? <Help about={title} lines={help} /> : null}
        </div>
        {side}
      </div>
      <div className="mt-3">{children}</div>
    </section>
  );
}

function Toggle({ title, help, checked, onChange, disabled }: { title: string; help?: string; checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) {
  return (
    <div className="flex min-h-[52px] items-center justify-between gap-3 border-t py-2.5 first:border-t-0" style={{ borderColor: SKIN.line }}>
      <div className="flex min-w-0 items-center gap-2.5">
        <p className="text-[14px] font-medium leading-5 [text-wrap:balance]" style={{ color: SKIN.ink }}>
          {title}
        </p>
        {help ? <Help about={title} lines={[help]} /> : null}
      </div>
      <AgentSwitch label={title} checked={checked} onChange={onChange} disabled={disabled} />
    </div>
  );
}

/** Выбор часа своей сеткой вместо системного списка. */
function HourPick({ value, onChange, label }: { value: number; onChange: (h: number) => void; label: string }) {
  const [spot, setSpot] = useState<{ left: number; top?: number; bottom?: number } | null>(null);
  const button = useRef<HTMLButtonElement>(null);
  const pop = useRef<HTMLDivElement>(null);
  const open = spot !== null;

  const toggle = () => {
    const r = button.current?.getBoundingClientRect();
    if (open || !r) {
      setSpot(null);
      return;
    }
    const left = Math.max(12, Math.min(r.left, window.innerWidth - 12 - 248));
    setSpot({ left, ...(window.innerHeight - r.bottom > 220 ? { top: r.bottom + 8 } : { bottom: window.innerHeight - r.top + 8 }) });
  };

  useEffect(() => {
    if (!open) return;
    const close = () => setSpot(null);
    const away = (e: PointerEvent) => {
      const at = e.target as Node;
      if (!button.current?.contains(at) && !pop.current?.contains(at)) close();
    };
    const key = (e: KeyboardEvent) => {
      if (e.key === "Escape") close();
    };
    document.addEventListener("pointerdown", away);
    document.addEventListener("keydown", key);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", away);
      document.removeEventListener("keydown", key);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  return (
    <>
      <button ref={button} type="button" aria-label={`${label}: ${hourLabel(value)}`} aria-expanded={open} onClick={toggle} className={`inline-flex h-10 items-center gap-1.5 rounded-[11px] px-3.5 text-[15px] font-semibold tabular-nums transition-transform duration-150 active:scale-[0.96] ${RING}`} style={SOFT}>
        {hourLabel(value)}
        <ChevronDown className={`h-3.5 w-3.5 transition-transform duration-200 ${open ? "rotate-180" : ""}`} aria-hidden />
      </button>
      {spot
        ? createPortal(
            <div ref={pop} className="hub-rise fixed z-[90] grid w-[248px] grid-cols-4 gap-1 p-2.5" style={{ ...hubSans, ...POP_STYLE, left: spot.left, top: spot.top, bottom: spot.bottom }}>
              {Array.from({ length: 24 }, (_, h) => (
                <button key={h} type="button" onClick={() => { onChange(h); setSpot(null); }} aria-pressed={h === value} className={`h-8 rounded-[8px] text-[13px] font-medium tabular-nums transition-colors duration-100 ${h === value ? "" : "hover:bg-[#F5F7F6]"} ${RING}`} style={{ color: SKIN.ink, backgroundColor: h === value ? SKIN.fill.bottom : undefined }}>
                  {hourLabel(h)}
                </button>
              ))}
            </div>,
            document.body,
          )
        : null}
    </>
  );
}

/** Сутки полоской: закрашенные часы тихие. */
function DayStrip({ from, to, on }: { from: number; to: number; on: boolean }) {
  const quiet = (h: number) => (from === to ? false : from < to ? h >= from && h < to : h >= from || h < to);
  return (
    <div aria-hidden>
      <div className="flex gap-[3px]">
        {Array.from({ length: 24 }, (_, h) => (
          <span key={h} className="h-8 flex-1 rounded-[4px] transition-colors duration-300" style={{ backgroundColor: quiet(h) ? (on ? "#82D036" : SKIN.lineStrong) : SKIN.panel }} />
        ))}
      </div>
      <div className="mt-1.5 flex justify-between text-[11.5px] tabular-nums" style={{ color: SKIN.faint }}>
        {[0, 6, 12, 18, 24].map((h) => (
          <span key={h}>{h}</span>
        ))}
      </div>
    </div>
  );
}

type Choice = { id: string; label: string; note: string; color: string; wash: string; mark: ReactNode };

const dot = (color: string, count: number) => (
  <span className="flex gap-[3px]">
    {Array.from({ length: count }, (_, i) => (
      <span key={i} className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color }} />
    ))}
  </span>
);
const bars = (color: string, count: number) => (
  <span className="flex h-3.5 items-end gap-[3px]">
    {[6, 10, 14].map((h, i) => (
      <span key={h} className="w-[5px] rounded-[2px]" style={{ height: h, backgroundColor: i < count ? color : SKIN.lineStrong }} />
    ))}
  </span>
);

const LEVELS: Choice[] = [
  { id: "off", label: "Нет", note: "События не приходят", color: "#8B958E", wash: "#F5F7F6", mark: <span className="h-[3px] w-3.5 rounded-full" style={{ backgroundColor: "#8B958E" }} /> },
  { id: "critical", label: "Срочные", note: "Только срочное", color: "#C93A2B", wash: "#FDF0EE", mark: dot("#C93A2B", 1) },
  { id: "important", label: "Важные", note: "Важное и срочное", color: "#D88A00", wash: "#FFF6E0", mark: dot("#E59A12", 2) },
  { id: "all", label: "Все", note: "Все события", color: "#2F6FC4", wash: "#EDF4FF", mark: dot("#3B78C9", 3) },
];

const SENSITIVITY: Choice[] = [
  { id: "low", label: "Низкая", note: "Только резкое", color: "#2F6FC4", wash: "#EDF4FF", mark: bars("#3B78C9", 1) },
  { id: "normal", label: "Обычная", note: "Заметное", color: "#2F6FC4", wash: "#EDF4FF", mark: bars("#3B78C9", 2) },
  { id: "high", label: "Высокая", note: "Даже мелкое", color: "#2F6FC4", wash: "#EDF4FF", mark: bars("#3B78C9", 3) },
];

function Choices({ label, options, value, onChange }: { label: string; options: Choice[]; value: string; onChange: (id: string) => void }) {
  return (
    <div role="radiogroup" aria-label={label} className={`grid grid-cols-2 gap-2 ${options.length === 4 ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
      {options.map((o) => {
        const on = o.id === value;
        return (
          <button key={o.id} type="button" role="radio" aria-checked={on} onClick={() => onChange(o.id)} className={`flex min-w-0 flex-col items-start gap-2 rounded-[14px] px-3 py-3 text-left transition-[background-color,box-shadow,transform] duration-150 active:scale-[0.97] ${on ? "" : "hover:bg-[#F5F7F6]"} ${RING}`} style={on ? { backgroundColor: o.wash, boxShadow: `inset 0 0 0 1.5px ${o.color}, 0 12px 20px -16px ${o.color}` } : { boxShadow: "inset 0 0 0 1px rgba(1,20,8,0.1)" }}>
            <span aria-hidden className="flex h-3.5 items-center">
              {o.mark}
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold leading-[18px]" style={{ color: SKIN.ink }}>
                {o.label}
              </span>
              <span className="block text-[11.5px] leading-4" style={{ color: SKIN.muted }}>
                {o.note}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

export function HubAccountNotify({search=false}:{search?:boolean}={}) {
  const demo = useSellerHubDemo();
  const [tg, setTg] = useUserSetting<boolean>("notify.tg", true);
  const [level, setLevel] = useUserSetting<string>("notify.tg.events", "important");
  const [ordersOn, set_orders] = useUserSetting<boolean>("notify.tg.orders", true);
  const [cancellationsOn, set_cancellations] = useUserSetting<boolean>("notify.tg.cancellations", true);
  const [supplyCreatedOn, set_supplyCreated] = useUserSetting<boolean>("notify.tg.supplyCreated", true);
  const [supplyClosedOn, set_supplyClosed] = useUserSetting<boolean>("notify.tg.supplyClosed", true);
  const [pricesOn, set_prices] = useUserSetting<boolean>("notify.tg.prices", true);
  const [searchOn,setSearch]=useUserSetting<boolean>("notify.tg.search",true);
  const [salesOn, set_sales] = useUserSetting<boolean>("notify.tg.sales", true);
  const [newsOn, set_news] = useUserSetting<boolean>("notify.tg.news", true);
  const [tgTasks, setTgTasks] = useUserSetting<boolean>("notify.tg.tasks", true);
  const [tgAgent, setTgAgent] = useUserSetting<boolean>("notify.tg.agent", true);
  const [tgToken, setTgToken] = useUserSetting<boolean>("notify.tg.token", true);
  const [quiet, setQuiet] = useUserSetting<boolean>("notify.quiet", false);
  const [quietFrom, setQuietFrom] = useUserSetting<number>("notify.quietFrom", 23);
  const [quietTo, setQuietTo] = useUserSetting<number>("notify.quietTo", 8);
  const [browserOn, setBrowserOn] = useUserSetting<boolean>("notify.browser", true);
  const [sound, setSound] = useUserSetting<boolean>("notify.sound", true);

  const [sensitivity, setSensitivity] = useUserSetting<string>("events.sensitivity", "normal");
  const [newsGeneral, setNewsGeneral] = useUserSetting<boolean>("events.newsGeneral", false);
  const [newsPersonalOnly, setNewsPersonalOnly] = useUserSetting<boolean>("events.newsPersonalOnly", false);
  const [groupBursts, setGroupBursts] = useUserSetting<boolean>("events.groupBursts", true);
  const [autoRead, setAutoRead] = useUserSetting<boolean>("events.autoRead", true);

  const calm = useReducedMotion();
  const [linked, setLinked] = useState<boolean | null>(null);
  const onLinked = useCallback((v: boolean) => setLinked(v), []);
  const [perm, setPerm] = useState<BrowserPermission>("default");
  // Разрешение браузера можно сменить в соседней вкладке настроек: перечитываем при возвращении.
  useEffect(() => {
    if (demo) return;
    const read = () => setPerm(browserPermission());
    const first = window.setTimeout(read, 0);
    window.addEventListener("focus", read);
    return () => {
      window.clearTimeout(first);
      window.removeEventListener("focus", read);
    };
  }, [demo]);

  const blocked = perm === "denied" || perm === "unsupported";
  const browserLive = browserOn && perm === "granted";

  const enableBrowser = async (on: boolean) => {
    setBrowserOn(on);
    if (demo) return;
    if (on && perm === "default") setPerm(await requestBrowserPermission());
  };

  const testBrowser = async () => {
    if (demo) return;
    let p = perm;
    if (p === "default") {
      p = await requestBrowserPermission();
      setPerm(p);
    }
    if (p !== "granted") return;
    showBrowserNotification({ title: "KARTO: пробное уведомление", body: "Так будут выглядеть уведомления, когда вы на другой вкладке.", tag: "karto-test" });
    if (sound) playChime();
  };

  return (
    <div className="space-y-4" style={hubSans}>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <div className="min-w-0 space-y-4">
          {demo ? <Card title="Telegram"><p>Демонстрационное подключение: сообщения не отправляются.</p></Card> : <TelegramCard onLinked={onLinked} />}
          <Card title="Что присылать в Telegram" help={["Всё и так попадает в раздел «События».", "Здесь выбирается, что вдобавок приходит в мессенджер.", "Помощник в чате отвечает и при выключенных уведомлениях."]} side={<AgentSwitch label="Присылать в Telegram" checked={tg} onChange={setTg} />}>
            {linked === false ? (
              <p className="mb-3 rounded-[12px] px-3.5 py-2.5 text-[13px] leading-5" style={{ backgroundColor: SKIN.lowWash, color: SKIN.low }}>
                Пока Telegram не подключён, сообщения не приходят.
              </p>
            ) : null}
            <motion.div animate={{ opacity: tg ? 1 : 0.45 }} transition={{ duration: calm ? 0 : 0.2 }}>
              <p className="text-[13px] font-semibold" style={{ color: SKIN.muted }}>
                События магазина
              </p>
              <div className="mb-2 mt-2">
                <Choices label="События в Telegram" options={LEVELS} value={level} onChange={setLevel} />
              </div>
              {level !== "off" && (
                <details className="mb-3 rounded-xl border border-black/10 px-3" open={typeof window !== "undefined" && new URLSearchParams(window.location.search).get("account") === "notify" || undefined}>
                  <summary className="cursor-pointer py-3 text-sm font-semibold">Какие события присылать</summary>
                  <p className="mb-2 text-[13px] leading-relaxed" style={{ color: SKIN.muted }}>
                    Действуют фильтры раздела «События». Для новых заказов и поставок выберите все уровни важности.
                  </p>
                  <Toggle title="Новые заказы FBS" checked={ordersOn} onChange={set_orders} />
                  <Toggle title="Отмены заказов FBS" checked={cancellationsOn} onChange={set_cancellations} />
                  <Toggle title="Создание поставок" checked={supplyCreatedOn} onChange={set_supplyCreated} />
                  <Toggle title="Закрытие поставок" checked={supplyClosedOn} onChange={set_supplyClosed} />
                  <Toggle title="Цены и скидки" checked={pricesOn} onChange={set_prices} />
                  {search&&<Toggle title="Поиск и позиции WB" checked={searchOn} onChange={setSearch} />}
                  <Toggle title="Изменения продаж" checked={salesOn} onChange={set_sales} />
                  <Toggle title="Новости Wildberries" checked={newsOn} onChange={set_news} />
                </details>
              )}
              <Toggle title="Срочные задачи" checked={tgTasks} onChange={setTgTasks} />
              <Toggle title="Итоги и напоминания агента" checked={tgAgent} onChange={setTgAgent} />
              <Toggle title="Срок токена Wildberries" checked={tgToken} onChange={setTgToken} />
            </motion.div>
          </Card>
        </div>
        <div className="min-w-0 space-y-4">
          <section aria-label="В браузере" className={`${FRAMED} flex min-w-0 flex-col p-5`} style={FRAMED_STYLE}>
            <div className="flex items-center justify-between gap-3">
              <div className="flex min-w-0 items-center gap-2.5">
                <h2 className="flex h-11 items-center text-[19px] font-bold tracking-[-0.02em]" style={{ color: SKIN.ink }}>
                  В браузере
                </h2>
                </div>
              <ChannelChip on={browserLive} bad={perm === "denied"}>
                {perm === "denied" ? "Запрещено" : perm === "unsupported" ? "Не поддерживается" : browserLive ? "Включено" : "Выключено"}
              </ChannelChip>
            </div>
            <div className="mt-2">
              <Toggle title="Уведомления браузера" checked={browserOn && !blocked} disabled={blocked} onChange={(v) => void enableBrowser(v)} />
              <Toggle title="Звук" checked={sound} onChange={setSound} />
            </div>
            {perm === "denied" ? (
              <p className="mt-2 rounded-[12px] px-3.5 py-2.5 text-[13px] leading-5" style={{ backgroundColor: SKIN.emptyWash, color: SKIN.empty }}>
                Браузер запретил уведомления. Разрешите их по значку замка рядом с адресом сайта.
              </p>
            ) : null}
            <div className="pt-3">
              <button type="button" onClick={() => void testBrowser()} disabled={blocked} className={BUTTON} style={SOFT}>
                Показать пробное
              </button>
            </div>
          </section>
          <Card title="Лента «События»">
            <div className="flex items-center gap-2.5">
              <p className="text-[13px] font-semibold" style={{ color: SKIN.muted }}>
                Чувствительность
              </p>
              <Help about="Чувствительность" lines={["Насколько заметное отклонение продаж считать событием.", "Выше значит больше уведомлений."]} />
            </div>
            <div className="mb-3 mt-2">
            <Choices label="Чувствительность" options={SENSITIVITY} value={sensitivity} onChange={setSensitivity} />
          </div>
          <Toggle title="Общие новости Wildberries" help="По умолчанию в ленте только персональные и важные новости. Включите, чтобы видеть и общие." checked={newsGeneral} onChange={setNewsGeneral} />
            <Toggle title="Только для вашего кабинета" help="Показывать лишь те новости, которые Wildberries адресовал именно вам." checked={newsPersonalOnly} onChange={setNewsPersonalOnly} />
            <Toggle title="Похожие события вместе" help="Например, цены изменились у 30 товаров: придёт одно уведомление со списком, а не 30." checked={groupBursts} onChange={setGroupBursts} />
            <Toggle title="Открытое считать прочитанным" checked={autoRead} onChange={setAutoRead} />
          </Card>
        </div>
      </div>

      <Card title="Тихие часы" help={["Время по Москве.", "В тихие часы приходит только срочное, остальное придёт сразу после них."]} side={<AgentSwitch label="Не беспокоить ночью" checked={quiet} onChange={setQuiet} />}>
        <div className="grid gap-x-8 gap-y-3 lg:grid-cols-[minmax(0,1fr)_auto] lg:items-center">
          <DayStrip from={quietFrom} to={quietTo} on={quiet} />
          <div className="flex flex-wrap items-center gap-2.5 text-[13.5px] lg:pb-5" style={{ color: SKIN.muted }}>
            с
            <HourPick value={quietFrom} onChange={setQuietFrom} label="Тихие часы с" />
            до
            <HourPick value={quietTo} onChange={setQuietTo} label="Тихие часы до" />
            <span className="ml-auto text-[12.5px] lg:ml-1">{!quiet ? "выключено" : quietFrom === quietTo ? "начало и конец совпадают" : "тихо ночью по Москве"}</span>
          </div>
        </div>
      </Card>
    </div>
  );
}
