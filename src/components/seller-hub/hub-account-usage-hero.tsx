"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Plus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { type Limit, pace, type UsageReport } from "@/lib/seller-hub/tariffs/usage";
import { formatInt, hub, hubSans } from "./hub-ui";
import { type TopUpKind, TopUpSheet } from "./hub-account-topup";
import { Help } from "./hub-account-usage-bits";
import { RING, SKIN } from "./hub-account-usage-skin";

/**
 * Три остатка тремя зелёными сосудами: крупный процент, внизу плашкой настоящий счёт. Уровень жидкости и есть остаток.
 * Объяснения спрятаны под вопросиком. Остальные нормы на экране не живут: о них говорит полоска ниже
 * и только тогда, когда запас заканчивается. Жёлтый и красный значат «мало» и «кончилось».
 */

/** Палитра соседнего раздела «Подключения», пока он не переделан. */
export const NEUTRAL = {
  ink: "#1C1B18",
  muted: "#6B675E",
  faint: "#9B968B",
  line: "#E6E2D8",
  beige: "#F6F4EF",
  track: "#EAE6DC",
  surface: "#FDFDFB",
  low: "#8F5500",
  empty: "#A8261B",
} as const;

export const FOCUS = "outline-none focus-visible:shadow-[0_0_0_2px_#1C1B18]";
/** Общая рамка блоков раздела: волосяная линия и мягкая тень. */
export const BOX = { borderColor: NEUTRAL.line, backgroundColor: NEUTRAL.surface, boxShadow: "0 1px 2px rgba(28,27,24,0.04), 0 12px 32px -24px rgba(28,27,24,0.3)" } as const;
export const INK_FILL = "linear-gradient(90deg,#27251F,#5C584D)";

export const dayMonth = (iso: string) => new Date(iso.length === 10 ? `${iso}T00:00:00Z` : iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });
/** Дата n-го дня «месяца», начавшегося start. */
export const nthDate = (start: string, n: number) => new Date(Date.parse(`${start}T00:00:00Z`) + (n - 1) * 86_400_000).toISOString().slice(0, 10);
export const monthDay = (start: string, n: number) => dayMonth(nthDate(start, n));

export const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};

export function SectionHead({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex min-h-[58px] flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b px-5 py-3 sm:px-6" style={{ borderColor: NEUTRAL.line, backgroundColor: NEUTRAL.beige }}>
      <h2 className="text-[17px] font-semibold tracking-[-0.01em]" style={{ color: NEUTRAL.ink }}>
        {title}
      </h2>
      {children}
    </div>
  );
}

/** Рамка блока, та же, что у диаграмм в «Аналитике». */
export const FRAMED = "rounded-[20px] border";
export const FRAMED_STYLE = { borderColor: "rgba(1, 20, 8, 0.13)", background: hub.canvas } as const;

type Tone = "ok" | "low" | "empty";

const toneOf = (left: number, limit: number): Tone => (left <= 0 ? "empty" : limit > 0 && left / limit <= 0.2 ? "low" : "ok");

type Balance = { key: string; title: string; tone: Tone; left: number; limit: number; unit: string; help: Array<string | false> };

const WAVE = "M0 12 Q25 2 50 12 T100 12 T150 12 T200 12 T250 12 T300 12 T350 12 T400 12 V24 H0 Z";

function Vessel({ item, index, onTopUp }: { item: Balance; index: number; onTopUp: (() => void) | null }) {
  const calm = useReducedMotion();
  const { title, tone, left, limit, unit, help } = item;
  const share = limit > 0 ? Math.max(0, Math.min(1, left / limit)) : 0;
  const raw = Math.round(share * 100);
  // Сто и ноль пишем, только когда это правда: чуть початый запас не «100%», а остаток не «0%».
  const percent = left < limit && raw === 100 ? 99 : left > 0 && raw === 0 ? 1 : raw;
  const level = left > 0 ? 8 + share * 76 : 0;
  const liquid = tone === "low" ? SKIN.fillLow : SKIN.fill;
  return (
    <li className="relative flex min-h-[246px] min-w-0 flex-col rounded-[24px] p-4 sm:min-h-[272px]" style={{ backgroundColor: tone === "empty" ? SKIN.emptyWash : liquid.back, boxShadow: `inset 0 0 0 1px rgba(1,20,8,0.08), 0 20px 34px -28px ${tone === "empty" ? SKIN.empty : liquid.bottom}` }}>
      <span aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden rounded-[24px]">
        {level > 0 ? (
          <motion.span className="absolute inset-x-0 bottom-0 block" initial={calm ? false : { height: "0%" }} animate={{ height: `${level}%` }} transition={{ duration: 1, ease: [0.2, 0, 0, 1], delay: index * 0.08 }} style={{ background: `linear-gradient(180deg, ${liquid.top}, ${liquid.bottom})` }}>
            <motion.svg viewBox="0 0 400 24" preserveAspectRatio="none" className="absolute left-0 h-[18px] w-[200%]" style={{ bottom: "calc(100% - 1px)" }} initial={false} animate={calm ? undefined : { x: ["0%", "-50%"] }} transition={{ duration: 10 + index * 1.5, ease: "linear", repeat: Infinity }}>
              <path d={WAVE} fill={liquid.top} />
            </motion.svg>
          </motion.span>
        ) : null}
      </span>
      <div className="relative z-10 flex items-start justify-between gap-2 px-1 pt-0.5">
        <h3 className="text-[16px] font-semibold leading-6 tracking-[-0.015em] [text-wrap:balance]" style={{ color: SKIN.ink }}>
          {title}
        </h3>
        <Help about={title} lines={help} />
      </div>
      <p role="meter" aria-label={`${title}: осталось ${percent}%`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} className="relative flex flex-1 items-center justify-center py-3 text-[60px] font-bold leading-[1.2] tracking-[-0.03em] tabular-nums" style={{ color: tone === "empty" ? SKIN.empty : SKIN.ink }}>
        {percent}
        <span aria-hidden className="ml-0.5 text-[26px] font-semibold tracking-normal">
          %
        </span>
      </p>
      <div className={`relative rounded-[16px] bg-white/85 py-2.5 text-center backdrop-blur-sm ${onTopUp ? "px-9" : "px-3"}`} style={{ boxShadow: "0 10px 22px -16px rgba(1,20,8,0.45)" }}>
        <p className="text-[17px] font-bold leading-6 tracking-[-0.015em] tabular-nums" style={{ color: tone === "empty" ? SKIN.empty : SKIN.ink }}>
          {formatInt(left)}{" "}
          <span className="font-medium" style={{ color: SKIN.muted }}>
            из {formatInt(limit)}
          </span>
        </p>
        <p className="text-[12.5px] leading-4" style={{ color: SKIN.muted }}>
          {unit}
        </p>
        {onTopUp ? (
          // Тихий плюсик у самого числа; область нажатия шире кружка.
          <button type="button" onClick={onTopUp} aria-label={`Пополнить: ${title}`} title="Пополнить" className={`absolute right-2 top-1/2 flex h-7 w-7 -translate-y-1/2 items-center justify-center rounded-full transition-[background-color,transform] duration-150 after:absolute after:-inset-1.5 hover:bg-[#ECF9DA] active:scale-[0.94] ${RING}`} style={{ color: SKIN.ink, boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }}>
            <Plus aria-hidden className="h-4 w-4" strokeWidth={2} />
          </button>
        ) : null}
      </div>
    </li>
  );
}

function balances(report: UsageReport): Balance[] {
  const { agent, replies, credits, calendar, pack, trial, overCredits } = report;
  const left = (v: Limit) => Math.max(0, v.limit - v.used);
  const daily = agent.period === "day";
  const renews = dayMonth(report.renewsOn);
  const when = trial ? "на пробу" : "в этом месяце";

  const short = (v: Limit) => !trial && pace(v, calendar.day, calendar.daysInMonth).kind === "short";
  const lasts = (v: Limit) => {
    if (trial) return "";
    const p = pace(v, calendar.day, calendar.daysInMonth);
    return p.kind === "short" ? `Такими темпами хватит до ${monthDay(calendar.start, p.day)}.` : "";
  };
  const paceTone = (v: Limit): Tone => (left(v) > 0 && short(v) ? "low" : toneOf(left(v), v.limit));

  const agentItem: Balance = {
    key: "agent",
    title: "Агент",
    tone: daily ? toneOf(left(agent), agent.limit) : paceTone(agent),
    left: left(agent),
    limit: agent.limit,
    unit: daily ? "сообщений на сегодня" : `сообщений ${when}`,
    help: [
      "Разговоры с агентом, планы и разборы магазина.",
      daily ? "Каждый день сообщения новые." : trial ? "Запас дан на время пробы." : `Новый запас ${renews}.`,
      !daily && !trial && "Большой разбор тратит больше короткого вопроса, поэтому счёт примерный.",
      !daily && lasts(agent),
      `Сверх запаса сообщение стоит ${overCredits} кредитов.`,
    ],
  };

  const extra = pack?.left ?? 0;
  const replyItem: Balance = {
    key: "replies",
    title: "Ответы на отзывы",
    tone: extra ? "ok" : paceTone(replies),
    left: left(replies) + extra,
    limit: replies.limit + extra,
    unit: extra ? "ответов с пакетом" : `ответов ${when}`,
    help: [
      "Готовые ответы покупателям на отзывы.",
      trial ? "Запас дан на время пробы." : `Новый запас ${renews}.`,
      extra ? `Купленный пакет тратится после тарифа${pack?.until ? ` и действует до ${dayMonth(pack.until)}` : ""}.` : lasts(replies),
      `Сверх запаса ответ стоит ${overCredits} кредитов.`,
    ],
  };

  const bought = credits.bought ?? 0;
  const creditItem: Balance = {
    key: "credits",
    title: "Кредиты",
    tone: bought ? "ok" : toneOf(left(credits.tariff), credits.tariff.limit),
    left: left(credits.tariff) + bought,
    limit: credits.tariff.limit + bought,
    unit: bought ? "кредитов с купленными" : credits.once ? "разовых кредитов" : `кредитов ${when}`,
    help: [
      "Фото и видео для карточек.",
      credits.once ? "Запас разовый." : trial ? "Запас дан на время пробы." : `Новые кредиты тарифа ${renews}.`,
      bought > 0 && "Купленные действуют 12 месяцев.",
    ],
  };

  return [agentItem, replyItem, creditItem];
}

const SHORT: Record<UsageReport["tools"][number]["id"], string> = { seo: "SEO-описания", brand: "Новые бренды", actions: "Правки цен и рекламы кнопкой" };

type Warning = { key: string; title: string; text: string; tone: Tone; /** Крупное число плашки и сколько от неё закрашено. */ figure: string; share: number };

/** О чём предупредить: инструменты на исходе и товары сверх тарифа. Пока всё в порядке, список пуст. */
function warnings(report: UsageReport) {
  const list: Warning[] = [];
  for (const t of report.tools) {
    const n = Math.max(0, t.main.limit - t.main.used);
    const tone = toneOf(n, t.main.limit);
    const todayOut = t.today != null && t.today.used >= t.today.limit;
    const when = report.trial ? "на пробе" : t.main.period === "day" ? "на сегодня" : "в этом месяце";
    const again = t.main.period === "day" ? "Завтра будут ещё" : report.trial ? "Больше будет на тарифе" : `Новые ${dayMonth(report.renewsOn)}`;
    if (tone !== "ok") list.push({ key: t.id, title: SHORT[t.id], tone, figure: formatInt(n), share: t.main.limit ? n / t.main.limit : 0, text: n === 0 ? `Закончились ${when}. ${again}` : `Осталось из ${formatInt(t.main.limit)} ${when}. ${again}` });
    else if (todayOut) list.push({ key: t.id, title: SHORT[t.id], tone: "low", figure: "0", share: 0, text: "На сегодня всё, завтра будут ещё" });
  }
  const { used, limit } = report.products;
  if (used != null && used > limit) list.push({ key: "products", title: "Товары", tone: "low", figure: formatInt(used), share: 1, text: `В кабинете больше, чем входит в тариф: ${formatInt(limit)}` });
  return list;
}

export function UsageLimits({ report, demo = false }: { report: UsageReport; demo?: boolean }) {
  const soon = warnings(report);
  const [topUp, setTopUp] = useState<TopUpKind | null>(null);
  return (
    <div className="space-y-3" style={hubSans}>
      <section id="usage-limits" aria-label="Остатки по тарифу" className="min-w-0">
        <ul className="grid gap-3 sm:grid-cols-3">
          {balances(report).map((item, i) => (
            // Агента отдельно не пополняют: сверх запаса сообщения идут за кредиты, поэтому плюсик у него только когда запас на исходе.
            <Vessel key={item.key} item={item} index={i} onTopUp={item.key === "agent" && item.tone === "ok" ? null : () => setTopUp(item.key === "replies" ? "auto_replies" : "credits")} />
          ))}
        </ul>
      </section>
      {soon.length ? (
        <ul aria-label="Заканчивается" className="grid gap-3 sm:grid-cols-[repeat(auto-fit,minmax(230px,1fr))]">
          {soon.map((w, i) => {
            const empty = w.tone === "empty";
            const ink = empty ? SKIN.empty : SKIN.low;
            return (
              <li key={w.key} className="hub-rise flex min-w-0 items-center gap-3.5 rounded-[18px] p-3.5" style={{ backgroundColor: empty ? SKIN.emptyWash : SKIN.lowWash, animationDelay: `${i * 60}ms` }}>
                <span className="relative flex h-14 min-w-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-white px-2 text-[22px] font-bold tracking-[-0.03em] tabular-nums" style={{ color: ink, boxShadow: `0 12px 20px -16px ${ink}` }}>
                  {w.share > 0 ? <span aria-hidden className="absolute inset-x-0 bottom-0" style={{ height: `${Math.min(100, w.share * 100)}%`, background: `linear-gradient(180deg, ${SKIN.fillLow.top}, ${SKIN.fillLow.bottom})` }} /> : null}
                  <span className="relative">{w.figure}</span>
                </span>
                <span className="min-w-0">
                  <span className="block text-[14px] font-semibold leading-5" style={{ color: SKIN.ink }}>
                    {w.title}
                  </span>
                  <span className="block text-[12.5px] leading-[17px] [text-wrap:pretty]" style={{ color: ink }}>
                    {w.text}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
      ) : null}
      {topUp ? <TopUpSheet start={topUp} demo={demo} onClose={() => setTopUp(null)} /> : null}
    </div>
  );
}
