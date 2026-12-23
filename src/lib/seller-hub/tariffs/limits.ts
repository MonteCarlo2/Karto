import type { SupabaseClient } from "@supabase/supabase-js";
import { moscowDateKey } from "@/lib/seller-hub/complete-days";
import { effectiveTariff, type TariffRow } from "./checkout";
import { BRAND_LOGO_TRIES, BRAND_NAME_RUNS, type TariffPlan } from "./plans";

/**
 * Нормы тарифа в действии. Всё через переданный клиент базы: файл не тянет серверные модули и безопасен для общих библиотек.
 * Нет строки в seller_hub_tariffs: человек живёт по прежним правилам. Превысить норму параллельными запросами не даёт база.
 */

/** Сколько кредитов стоит сообщение агенту или ответ на отзыв сверх запаса. */
export const OVER_CREDITS = 5;
/** Защита от накликивания. */
export const AGENT_PER_HOUR = 60;

export const monthKey = (nowMs: number) => moscowDateKey(nowMs).slice(0, 7);
/** Ключ «месяца» норм: от числа оплаты, а без опорной даты календарный. */
export const periodKey = (plan: TariffPlan, nowMs: number) => plan.cycle?.key ?? monthKey(nowMs);
/** Когда откроется новый запас, словами. */
export const nextReset = (plan: TariffPlan) => (plan.cycle ? new Date(plan.cycle.endMs).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" }) : "первого числа");
export const dayKey = (nowMs: number) => moscowDateKey(nowMs);
export const hourKey = (nowMs: number) => `${moscowDateKey(nowMs)}T${String(new Date(nowMs).getUTCHours()).padStart(2, "0")}`;

export type NormItem = { metric: string; period: string; limit: number };

/** Тариф, который действует сейчас: кончившийся срок возвращает на «Старт». null: тарифы к нему не применяются. Ошибка чтения тоже null, чтобы сбой учёта не отключал услугу. */
export async function readPlan(db: SupabaseClient, userId: string): Promise<TariffPlan | null> {
  try {
    // Все столбцы: до миграции оплаты есть только plan, и это тоже работает.
    const { data, error } = await db.from("seller_hub_tariffs").select("*").eq("user_id", userId).maybeSingle();
    if (error) return null;
    return effectiveTariff(data as TariffRow | null, Date.now())?.plan ?? null;
  } catch {
    return null;
  }
}

/** Занять норму. true: в пределах тарифа. Сбой базы пускает: лучше отдать лишнее, чем отказать оплатившему. */
export async function takeNorm(db: SupabaseClient, userId: string, items: NormItem[], amount = 1): Promise<{ ok: boolean; failed?: string }> {
  if (items.length === 0) return { ok: true };
  if (items.some((i) => i.limit < amount)) return { ok: false, failed: `${items.find((i) => i.limit < amount)!.metric}:${items.find((i) => i.limit < amount)!.period}` };
  const { data, error } = await db.rpc("tariff_take", { p_user: userId, p_amount: amount, p_items: items });
  if (error) {
    console.error("[tariffs] норма не занята:", error.message);
    return { ok: true };
  }
  return data ? { ok: false, failed: String(data) } : { ok: true };
}

export async function giveNorm(db: SupabaseClient, userId: string, items: NormItem[], amount = 1): Promise<void> {
  if (items.length === 0) return;
  const { error } = await db.rpc("tariff_give", { p_user: userId, p_amount: amount, p_items: items });
  if (error) console.error("[tariffs] норма не возвращена:", error.message);
}

export async function lockWork(db: SupabaseClient, userId: string, key: string, seconds: number): Promise<boolean> {
  const { data, error } = await db.rpc("tariff_lock", { p_user: userId, p_key: key, p_seconds: seconds });
  return error ? true : data === true;
}

export async function unlockWork(db: SupabaseClient, userId: string, key: string): Promise<boolean> {
  const { data, error } = await db.rpc("tariff_unlock", { p_user: userId, p_key: key });
  return error ? false : data === true;
}

export async function readCounters(db: SupabaseClient, userId: string, periods: string[]): Promise<Map<string, number> | null> {
  const { data, error } = await db.from("seller_hub_tariff_counters").select("metric, period, used").eq("user_id", userId).in("period", periods);
  if (error || !data) return null;
  return new Map((data as Array<{ metric: string; period: string; used: number | string }>).map((r) => [`${r.metric}:${r.period}`, Number(r.used) || 0]));
}

/** Запас кредитов тарифа: у платных на месяц, у «Старта» один раз. */
export function creditGrant(plan: TariffPlan, nowMs: number): { period: string; grant: number } {
  return plan.creditsPerMonth != null ? { period: periodKey(plan, nowMs), grant: plan.creditsPerMonth } : { period: "once", grant: plan.creditsOnce ?? 0 };
}

/** Сколько кредитов запаса тарифа ещё не потрачено. */
export async function tariffCreditsLeft(db: SupabaseClient, userId: string, plan: TariffPlan, nowMs: number): Promise<number> {
  const { period, grant } = creditGrant(plan, nowMs);
  const counters = await readCounters(db, userId, [period]);
  return counters ? Math.max(0, grant - (counters.get(`credits:${period}`) ?? 0)) : 0;
}

export type CreditCharge = { period: string; fromTariff: number; fromWallet: number };

export async function consumeTariffCredits(db: SupabaseClient, userId: string, plan: TariffPlan, amount: number, nowMs = Date.now()): Promise<{ ok: boolean; charge?: CreditCharge; error?: string }> {
  const { period, grant } = creditGrant(plan, nowMs);
  const { data, error } = await db.rpc("consume_tariff_credits", { p_user: userId, p_period: period, p_grant: grant, p_amount: amount });
  if (error) {
    console.error("[tariffs] кредиты не списаны:", error.message);
    return { ok: false, error: error.message };
  }
  const row = data as { ok?: boolean; from_tariff?: number; from_wallet?: number } | null;
  if (!row?.ok) return { ok: false, error: "insufficient_balance" };
  return { ok: true, charge: { period, fromTariff: Number(row.from_tariff) || 0, fromWallet: Number(row.from_wallet) || 0 } };
}

export async function refundTariffCredits(db: SupabaseClient, userId: string, charge: CreditCharge): Promise<void> {
  const { error } = await db.rpc("refund_tariff_credits", { p_user: userId, p_period: charge.period, p_from_tariff: charge.fromTariff, p_from_wallet: charge.fromWallet });
  if (error) console.error("[tariffs] кредиты не возвращены:", userId, error.message);
}

export const replyNorm = (plan: TariffPlan, nowMs: number): NormItem => ({ metric: "reply", period: periodKey(plan, nowMs), limit: plan.replies });

/** Нормы SEO-описаний. Пустой список: инструмент в тариф не входит. */
export function toolNorms(plan: TariffPlan, tool: "seo", nowMs: number): NormItem[] {
  const items: NormItem[] = [];
  const add = (period: string, limit: number | null) => {
    if (limit != null) items.push({ metric: tool, period, limit });
  };
  add(dayKey(nowMs), plan.seoPerDay);
  add(periodKey(plan, nowMs), plan.seoPerMonth);
  return items;
}

export type BrandStep = "names" | "logo";

/** Одно создание бренда: счётчики попыток живут под его номером, а само создание берётся из месячной нормы один раз. */
export const brandPeriod = (creation: string) => `b:${creation}`;

export function brandNorms(plan: TariffPlan, step: BrandStep, creation: string, started: boolean, nowMs: number): NormItem[] {
  if (plan.brandPerMonth == null) return [];
  const period = brandPeriod(creation);
  const items: NormItem[] = [step === "logo" ? { metric: "brand-logo", period, limit: BRAND_LOGO_TRIES } : { metric: "brand-names", period, limit: BRAND_NAME_RUNS }];
  if (!started) items.push({ metric: "brand", period: periodKey(plan, nowMs), limit: plan.brandPerMonth });
  return items;
}

/** Изменения кнопкой (цена, реклама): отдельная норма только у «Старта». */
export const actionNorm = (plan: TariffPlan, nowMs: number): NormItem | null => (plan.buttonChangesPerMonth != null ? { metric: "action", period: periodKey(plan, nowMs), limit: plan.buttonChangesPerMonth } : null);
