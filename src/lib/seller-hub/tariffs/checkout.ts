import { type Cycle, isPlanId, PLANS, type PlanId, type TariffPlan } from "./plans";

/**
 * Оплата тарифа и проба: суммы, сроки и то, какой тариф действует сейчас. Чистые расчёты без базы и сети.
 * Договорённости: docs/seller-hub/decisions.md.
 */

export type Interval = "month" | "year";
export type PaidPlanId = Exclude<PlanId, "start">;

export const TRIAL_PRICE_RUB = 1;
export const TRIAL_DAYS = 7;
/** Сколько дней тариф ещё действует, пока повторяем неудавшееся списание. */
export const GRACE_DAYS = 3;
export const CHARGE_ATTEMPTS = 3;

const DAY = 86_400_000;

/** Проба «Плюса»: все функции, но в пределах семи дней. */
export const TRIAL_PLAN: TariffPlan = { ...PLANS.plus, agentPerMonth: 300, agentReserveRub: 225, replies: 250, creditsPerMonth: 500, seoPerMonth: 10, brandPerMonth: 1 };

export const isInterval = (v: unknown): v is Interval => v === "month" || v === "year";
export const isPaidPlanId = (v: unknown): v is PaidPlanId => v === "plus" || v === "pro";

/** Сколько списывается за раз. */
export const chargeRub = (plan: PaidPlanId, interval: Interval) => (interval === "year" ? PLANS[plan].yearMonthRub * 12 : PLANS[plan].priceRub);

/** Плюс месяц или год. 31 января плюс месяц это конец февраля, а не начало марта. */
export const addPeriod = (fromMs: number, interval: Interval): number => addMonths(fromMs, interval === "year" ? 12 : 1);

/** То же число и время через n месяцев. Нет такого числа: последний день месяца. */
export function addMonths(fromMs: number, months: number): number {
  const d = new Date(fromMs);
  const day = d.getUTCDate();
  d.setUTCDate(1);
  d.setUTCMonth(d.getUTCMonth() + months);
  const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  d.setUTCDate(Math.min(day, last));
  return d.getTime();
}

/**
 * «Месяц» тарифа, в котором мы сейчас: от числа оплаты до того же числа. Считаем всегда от самой опорной даты,
 * поэтому 31-е после короткого февраля снова становится 31-м. То же правило в базе: admin.cycle_start.
 */
export function cycleAt(anchorMs: number, nowMs: number): Cycle {
  const a = new Date(anchorMs);
  const n = new Date(nowMs);
  let k = (n.getUTCFullYear() - a.getUTCFullYear()) * 12 + n.getUTCMonth() - a.getUTCMonth();
  if (addMonths(anchorMs, k) > nowMs) k -= 1;
  const startMs = addMonths(anchorMs, k);
  return { key: `c:${new Date(startMs).toISOString().slice(0, 16)}`, startMs, endMs: addMonths(anchorMs, k + 1) };
}

export const addDays = (fromMs: number, days: number) => fromMs + days * DAY;

export type TariffRow = {
  plan?: unknown;
  billing_interval?: string | null;
  period_end?: string | null;
  trial_started_at?: string | null;
  trial_ends_at?: string | null;
  trial_bonus?: Record<string, boolean> | null;
  auto_renew?: boolean | null;
  payment_method_id?: string | null;
  payment_method?: SavedMethod | null;
  next_charge_at?: string | null;
  charge_attempts?: number | null;
  reminded?: string | null;
  pending_charge_id?: string | null;
  /** От этой даты считаются месяцы норм. */
  cycle_anchor?: string | null;
  created_at?: string | null;
};

export type SavedMethod = { type: string; last4: string | null; brand: string | null; bank: string | null };

export type TariffState = "free" | "manual" | "trial" | "paid" | "grace" | "ended";

const ms = (iso?: string | null) => (iso ? Date.parse(iso) : NaN);

export type PaymentLine = { id: string; title: string; amountRub: number; paidAt: string };

/** Что экран знает об оплате: его отдаёт /api/seller-hub/billing. */
export type TrialUnavailableReason = "used" | "paying" | "no_cabinet" | "cabinet_used" | "device_used" | "unavailable";
export type TrialAvailability = { available: true } | { available: false; reason: TrialUnavailableReason };

export type BillingView = {
  /** Оплату тарифа можно начинать. */
  ready: boolean;
  testMode: boolean;
  subscription: { state: TariffState; plan: PlanId; interval: Interval | null; periodEnd: string | null; autoRenew: boolean; method: SavedMethod | null };
  trial: { available: boolean; reason?: TrialUnavailableReason };
  /** null: история не прочиталась. */
  payments: PaymentLine[] | null;
};

/** Какой тариф действует сейчас. null: строка пустая или непонятная. */
export function effectiveTariff(row: TariffRow | null | undefined, nowMs: number): { plan: TariffPlan; state: TariffState } | null {
  const found = tariffState(row, nowMs);
  if (!found) return null;
  const anchor = ms(row!.cycle_anchor ?? row!.created_at);
  if (!Number.isFinite(anchor)) return found;
  // Пока ждём списание после конца срока, новый запас не открываем.
  const at = found.state === "grace" ? ms(row!.period_end) - 1 : nowMs;
  return { ...found, plan: { ...found.plan, cycle: cycleAt(anchor, at) } };
}

function tariffState(row: TariffRow | null | undefined, nowMs: number): { plan: TariffPlan; state: TariffState } | null {
  if (!row || !isPlanId(row.plan)) return null;
  if (row.plan === "start") return { plan: PLANS.start, state: "free" };
  const end = ms(row.period_end);
  if (!Number.isFinite(end)) return { plan: PLANS[row.plan], state: "manual" };
  const trial = Number.isFinite(ms(row.trial_ends_at));
  if (nowMs < end) return trial ? { plan: TRIAL_PLAN, state: "trial" } : { plan: PLANS[row.plan], state: "paid" };
  if (row.auto_renew && nowMs < addDays(end, GRACE_DAYS)) return { plan: trial ? TRIAL_PLAN : PLANS[row.plan], state: "grace" };
  return { plan: PLANS.start, state: "ended" };
}

/**
 * Смена тарифа посреди оплаченного срока: остаток не сгорает, а превращается в дни нового тарифа по соотношению цен за день.
 * Возвращает добавку в миллисекундах.
 */
export function carryOverMs(from: { plan: PaidPlanId; interval: Interval }, to: { plan: PaidPlanId; interval: Interval }, leftMs: number): number {
  const perDay = (x: { plan: PaidPlanId; interval: Interval }) => chargeRub(x.plan, x.interval) / (x.interval === "year" ? 365 : 30);
  return leftMs > 0 ? Math.floor((leftMs * perDay(from)) / perDay(to)) : 0;
}

/** Как показать идущую пробу. */
export function trialInfo(row: TariffRow, nowMs: number): { endsOn: string; days: number; daysLeft: number; nextPriceRub: number; cancelled: boolean } | null {
  const end = ms(row.trial_ends_at);
  const start = ms(row.trial_started_at);
  if (!Number.isFinite(end) || !Number.isFinite(start) || !isPaidPlanId(row.plan)) return null;
  const moscow = (t: number) => new Date(t + 3 * 3_600_000).toISOString().slice(0, 10);
  return { endsOn: moscow(end), days: Math.round((end - start) / DAY), daysLeft: Math.max(1, Math.ceil((end - nowMs) / DAY)), nextPriceRub: chargeRub(row.plan, isInterval(row.billing_interval) ? row.billing_interval : "month"), cancelled: !row.auto_renew };
}

/** Подарочные дни пробы: за Telegram и за ответы на отзывы, каждый один раз. */
export function newTrialBonus(granted: Record<string, boolean> | null | undefined, has: { telegram: boolean; replies: boolean }): string[] {
  return (["telegram", "replies"] as const).filter((k) => has[k] && !granted?.[k]);
}

/** Что написать в истории платежей по виду платежа. */
export function paymentTitle(kind: string | null | undefined, amountRub: number): string {
  if (kind === "trial") return "Проба «Плюса»";
  if (kind === "tariff_plus") return "Тариф «Плюс»";
  if (kind === "tariff_pro") return "Тариф «Про»";
  if (kind === "tariff_plus_year") return "Тариф «Плюс» за год";
  if (kind === "tariff_pro_year") return "Тариф «Про» за год";
  if (kind === "auto_replies") return "Пакет ответов на отзывы";
  if (kind === "flow") return "Поток";
  if (kind === "credits" || kind === "creative" || kind === "video_tokens") return "Кредиты на фото и видео";
  return amountRub === TRIAL_PRICE_RUB ? "Проверка карты" : "Оплата KARTO";
}

/** Вид платежа для истории: тариф вместе с тем, за что платили. */
export const historyKind = (kind: "trial" | "tariff" | "tariff_renewal", plan: PaidPlanId, interval: Interval) => (kind === "trial" ? "trial" : `tariff_${plan}${interval === "year" ? "_year" : ""}`);

/** Отпечаток карты для правила «одна проба на карту». Номер целиком к нам не приходит. */
export function cardFingerprint(method: { card?: { first6?: string; last4?: string; expiry_month?: string; expiry_year?: string }; account_number?: string; phone?: string } | null | undefined): string | null {
  const c = method?.card;
  if (c?.last4) return `${c.first6 ?? ""}-${c.last4}-${c.expiry_month ?? ""}${c.expiry_year ?? ""}`;
  return method?.account_number ?? null;
}
