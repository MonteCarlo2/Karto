import { moscowDateKey } from "@/lib/seller-hub/complete-days";
import { creditGrant, dayKey, monthKey, OVER_CREDITS, periodKey, toolNorms } from "./limits";
import type { PlanId, TariffPlan } from "./plans";

/**
 * Сколько человек израсходовал из своего тарифа. Чистый расчёт без базы.
 * Берутся те же счётчики, по которым нормы ограничиваются, поэтому экран и ограничения не расходятся.
 * Наш расход в рублях сюда входит, а наружу выходит только в штуках.
 */

/** Виды расхода в seller_hub_ai_usage. Всё, что начинается с «agent-», относится к агенту (ai-usage.ts). */
export type UsageKind =
  | "reply"
  | "seo-description"
  | "seo-description-edit"
  | "brand-names"
  | "brand-logo"
  | "card-text"
  | "card-vision"
  | "ads-review"
  | "ads-queries"
  | "product-advice"
  | "kb-ask";

export type Limit = { used: number; limit: number };

export type ToolMeter = {
  id: "seo" | "brand" | "actions";
  /** Главная норма: месяц, а где месячной нет, сутки. */
  main: Limit & { period: "day" | "month" };
  /** Дополнительный дневной предел. */
  today: Limit | null;
};

export type UsageReport = {
  plan: PlanId;
  /** Когда обновятся нормы: то же число, что оплата, ГГГГ-ММ-ДД. */
  renewsOn: string;
  daysLeft: number;
  agent: Limit & { period: "day" | "month"; approx: boolean };
  replies: Limit;
  /** null: кабинет не подключён. */
  products: { used: number | null; limit: number };
  credits: { tariff: Limit; once: boolean; bought: number | null; spentThisMonth: number };
  /** Купленные пакеты ответов: тратятся после нормы тарифа. */
  pack: { left: number; welcome: number; paid: number; until: string | null } | null;
  tools: ToolMeter[];
  /** «Месяц» тарифа: первый его день, какой день идёт и сколько их всего. */
  calendar: { today: string; start: string; day: number; daysInMonth: number };
  /** Расход по дням, с начала «месяца» по сегодня; day — порядковый номер дня. */
  days: DayUsage[];
  /** Сколько кредитов стоит сообщение или ответ сверх запаса. */
  overCredits: number;
  /** Идёт проба «Плюса». Пока её выдаёт только показ для проверки: оплата и проба ещё не открыты. */
  trial?: TrialInfo;
};

export type TrialInfo = {
  endsOn: string;
  /** Всего дней вместе с добавленными. */
  days: number;
  daysLeft: number;
  nextPriceRub: number;
  cancelled: boolean;
};

/** Способы, которые ЮKassa умеет сохранять для следующих списаний. */
export type PayMethod = "card" | "sbp" | "sberpay" | "tpay" | "yoomoney" | "alfa";

/** Сохранённый способ оплаты и автопродление пакета ответов. Без method это банковская карта. */
export type CardInfo = { hasSavedCard: boolean; autoRenew: boolean; last4: string | null; brand: string | null; nextRenewAt: string | null; monthlyPriceRub: number | null; method?: PayMethod; bank?: string | null };

export type DayUsage = { day: number; agent: number; replies: number; tools: number };

/** Запись расхода из seller_hub_ai_usage. */
export type UsageRow = { day: string; kind: string | null; calls: number | string | null; cost_usd: number | string | null };

const TOOL_KINDS = new Set<string>(["seo-description", "brand-names", "brand-logo"]);

/** Действия человека по дням: сообщения агенту, ответы на отзывы, запуски инструментов. Фоновая работа агента сюда не входит. */
export function dayUsage(rows: UsageRow[], today: string, start = `${today.slice(0, 7)}-01`): DayUsage[] {
  const last = daysBetween(start, today) + 1;
  const days: DayUsage[] = Array.from({ length: Math.max(0, last) }, (_, i) => ({ day: i + 1, agent: 0, replies: 0, tools: 0 }));
  for (const row of rows) {
    if (!row.day) continue;
    const slot = days[daysBetween(start, row.day)];
    if (!slot) continue;
    if (row.kind === "agent-chat") slot.agent += 1;
    else if (row.kind === "reply") slot.replies += Number(row.calls) || 0;
    else if (row.kind && TOOL_KINDS.has(row.kind)) slot.tools += 1;
  }
  return days;
}

/** До этого дня темп ещё не показателен. */
export const PACE_FROM_DAY = 5;

export type Pace = { kind: "spent" } | { kind: "unused" } | { kind: "early" } | { kind: "fine" } | { kind: "short"; day: number };

/** Хватит ли месячной нормы при нынешнем темпе. */
export function pace(value: Limit, day: number, daysInMonth: number): Pace {
  if (value.used >= value.limit) return { kind: "spent" };
  if (value.used <= 0) return { kind: "unused" };
  if (day < PACE_FROM_DAY) return { kind: "early" };
  const empty = Math.ceil((value.limit * day) / value.used);
  return empty < daysInMonth ? { kind: "short", day: Math.max(day, empty) } : { kind: "fine" };
}

export function nextMonthStart(nowMs: number): string {
  const [y, m] = moscowDateKey(nowMs).split("-").map(Number);
  return new Date(Date.UTC(y!, m!, 1)).toISOString().slice(0, 10);
}

export const daysBetween = (from: string, to: string) => Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);

export type ReportInput = {
  plan: TariffPlan;
  /** Счётчики «метрика:период». */
  counters: Map<string, number>;
  /** Расход на сообщения агенту в этом месяце, ₽. */
  agentRub: number;
  products: number | null;
  boughtCredits: number | null;
  pack: UsageReport["pack"];
  rows?: UsageRow[];
  nowMs: number;
};

export function buildReport({ plan, counters, agentRub, products, boughtCredits, pack, rows = [], nowMs }: ReportInput): UsageReport {
  const day = dayKey(nowMs);
  const month = periodKey(plan, nowMs);
  const used = (metric: string, period: string, limit: number): Limit => ({ used: Math.min(limit, counters.get(`${metric}:${period}`) ?? 0), limit });

  let agent: UsageReport["agent"];
  if (plan.agentPerDay != null) agent = { ...used("agent-day", day, plan.agentPerDay), period: "day", approx: false };
  else {
    const limit = plan.agentPerMonth ?? 0;
    const share = plan.agentReserveRub ? Math.min(1, Math.max(0, agentRub - (counters.get(`agent-base:${month}`) ?? 0)) / plan.agentReserveRub) : 0;
    agent = { used: Math.ceil(share * limit), limit, period: "month", approx: true };
  }

  const tools: ToolMeter[] = [];
  const seo = toolNorms(plan, "seo", nowMs);
  const seoDay = seo.find((n) => n.period === day);
  const seoMonth = seo.find((n) => n.period === month);
  if (seoMonth) tools.push({ id: "seo", main: { ...used("seo", month, seoMonth.limit), period: "month" }, today: seoDay ? used("seo", day, seoDay.limit) : null });
  if (plan.brandPerMonth != null) tools.push({ id: "brand", main: { ...used("brand", month, plan.brandPerMonth), period: "month" }, today: null });
  if (plan.buttonChangesPerMonth != null) tools.push({ id: "actions", main: { ...used("action", month, plan.buttonChangesPerMonth), period: "month" }, today: null });

  const grant = creditGrant(plan, nowMs);
  const fromTariff = used("credits", grant.period, grant.grant);
  const start = plan.cycle ? moscowDateKey(plan.cycle.startMs) : `${monthKey(nowMs)}-01`;
  const renewsOn = plan.cycle ? moscowDateKey(plan.cycle.endMs) : nextMonthStart(nowMs);
  const length = daysBetween(start, renewsOn);
  const number = Math.min(length, Math.max(1, daysBetween(start, day) + 1));
  return {
    plan: plan.id,
    renewsOn,
    daysLeft: length - number + 1,
    calendar: { today: day, start, day: number, daysInMonth: length },
    days: dayUsage(rows, day, start),
    agent,
    replies: used("reply", month, plan.replies),
    products: { used: products, limit: plan.products },
    credits: {
      tariff: fromTariff,
      once: grant.period === "once",
      bought: boughtCredits,
      // Разовый запас «Старта» по месяцам не делится, поэтому за месяц считаем его целиком вместе с купленными.
      spentThisMonth: fromTariff.used + (counters.get(`credits-bought:${grant.period === "once" ? monthKey(nowMs) : month}`) ?? 0),
    },
    pack,
    tools,
    overCredits: OVER_CREDITS,
  };
}
