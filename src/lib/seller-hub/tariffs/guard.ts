import type { SupabaseClient } from "@supabase/supabase-js";
import { isSellerHubAllowed } from "@/lib/seller-hub/access";
import { AGENT_PER_HOUR, actionNorm, brandNorms, brandPeriod, type BrandStep, consumeTariffCredits, dayKey, giveNorm, hourKey, lockWork, monthKey, nextReset, type NormItem, OVER_CREDITS, periodKey, readCounters, readPlan, refundTariffCredits, takeNorm, toolNorms, unlockWork } from "./limits";
import { BRAND_LOGO_TRIES, type Cycle, PLANS, type TariffPlan } from "./plans";
import type { UsageRow } from "./usage";

/**
 * Проверки тарифа на сервере. Тарифы действуют для тех, кому открыт «Агент»: при первом обращении им заводится «Старт».
 * Остальные пользователи сайта живут по прежним правилам.
 */

export const usdRub = () => {
  const raw = Number(process.env.SELLER_HUB_USD_RUB);
  return Number.isFinite(raw) && raw > 0 ? raw : 85;
};

export async function ensureTariff(db: SupabaseClient, userId: string): Promise<TariffPlan | null> {
  const existing = await readPlan(db, userId);
  if (existing || !isSellerHubAllowed(userId)) return existing;
  try {
    const { error } = await db.from("seller_hub_tariffs").upsert({ user_id: userId, plan: "start" }, { onConflict: "user_id", ignoreDuplicates: true });
    if (error) return null;
    return (await readPlan(db, userId)) ?? PLANS.start;
  } catch {
    return null;
  }
}

export type Reservation = { ok: true; done: (success: boolean) => Promise<void> } | { ok: false; status: 409 | 429 | 403; message: string };

const free: Reservation = { ok: true, done: async () => undefined };

const SEO_LOCK_SECONDS = 240;
const BRAND_LOCK_SECONDS = { names: 120, logo: 320 } as const;
const BUSY = "Предыдущий запуск ещё идёт. Дождитесь результата.";
const PAID_ONLY = "Это входит в тарифы «Плюс» и «Про».";

/** Занять норму под замком «второй запуск не начать, пока идёт первый». При неудаче работы норма возвращается. */
async function locked(db: SupabaseClient, userId: string, lock: string, seconds: number, norms: () => Promise<NormItem[]>, spent: (failed: string) => string): Promise<Reservation> {
  if (!(await lockWork(db, userId, lock, seconds))) return { ok: false, status: 409, message: BUSY };
  const items = await norms();
  const taken = await takeNorm(db, userId, items);
  if (!taken.ok) {
    await unlockWork(db, userId, lock);
    return { ok: false, status: 429, message: spent(taken.failed ?? "") };
  }
  return {
    ok: true,
    done: async (success) => {
      if (!success) await giveNorm(db, userId, items);
      await unlockWork(db, userId, lock);
    },
  };
}

/** Запуск SEO-описания: норма тарифа. */
export async function reserveTool(db: SupabaseClient, userId: string, tool: "seo", nowMs = Date.now()): Promise<Reservation> {
  const plan = await ensureTariff(db, userId);
  if (!plan) return free;
  const items = toolNorms(plan, tool, nowMs);
  if (items.length === 0) return { ok: false, status: 403, message: PAID_ONLY };
  return locked(db, userId, `lock-${tool}`, SEO_LOCK_SECONDS, async () => items, (failed) => (failed.endsWith(dayKey(nowMs)) ? "Норма SEO-описаний на сегодня израсходована. Завтра будет новая." : `Норма SEO-описаний на этот месяц израсходована. Новый запас ${nextReset(plan)}.`));
}

/** Номер создания бренда из браузера. Без него считаем, что за день человек делает один бренд. */
export const brandCreationId = (raw: unknown, nowMs: number) => (typeof raw === "string" && /^[A-Za-z0-9-]{8,40}$/.test(raw) ? raw : `day-${dayKey(nowMs)}`);

/** Подбор названий или логотип внутри одного создания бренда. */
export async function reserveBrand(db: SupabaseClient, userId: string, step: BrandStep, creation: string, nowMs = Date.now()): Promise<Reservation> {
  const plan = await ensureTariff(db, userId);
  if (!plan) return free;
  if (plan.brandPerMonth == null) return { ok: false, status: 403, message: PAID_ONLY };
  const norms = async () => {
    const used = await readCounters(db, userId, [brandPeriod(creation)]);
    const started = Boolean(used && [...used.values()].some((v) => v > 0));
    return brandNorms(plan, step, creation, started, nowMs);
  };
  return locked(db, userId, `lock-brand-${step}`, BRAND_LOCK_SECONDS[step], norms, (failed) =>
    failed.startsWith("brand-logo:")
      ? `Для этого бренда все ${BRAND_LOGO_TRIES} попытки логотипа использованы. Чтобы получить новые, начните новый бренд.`
      : failed.startsWith("brand-names:")
        ? "Подборок названий для этого бренда больше нет. Начните новый бренд."
        : `Созданий бренда в этом месяце больше нет. Новый запас ${nextReset(plan)}.`,
  );
}

export type AgentReservation = { ok: true; overCredits: number; done: (success: boolean) => Promise<void> } | { ok: false; message: string };

/** Записи расхода за «месяц» тарифа (без него за календарный). null: не прочитались. */
export async function monthUsageRows(db: SupabaseClient, userId: string, nowMs: number, cycle?: Cycle): Promise<UsageRow[] | null> {
  const rows: UsageRow[] = [];
  const [column, from] = cycle ? ["created_at", new Date(cycle.startMs).toISOString()] : ["day", `${monthKey(nowMs)}-01`];
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const { data, error } = await db.from("seller_hub_ai_usage").select("day, kind, calls, cost_usd").eq("user_id", userId).gte(column, from).order("created_at", { ascending: false }).range(offset, offset + 999);
    if (error || !data) return null;
    rows.push(...(data as UsageRow[]));
    if (data.length < 1000) break;
  }
  return rows;
}

/** Расход на сообщения агенту по этим записям, ₽. */
export const chatRub = (rows: UsageRow[]) => rows.reduce((s, r) => s + (r.kind === "agent-chat" ? Number(r.cost_usd) || 0 : 0), 0) * usdRub();

/** Расход агента на сообщения в этом месяце, ₽. null: записи не прочитались. */
export async function agentChatRub(db: SupabaseClient, userId: string, nowMs: number, cycle?: Cycle): Promise<number | null> {
  const rows = await monthUsageRows(db, userId, nowMs, cycle);
  return rows ? chatRub(rows) : null;
}

/** Одно сообщение агенту: в пределах запаса бесплатно, сверх него за кредиты. */
export async function reserveAgentMessage(db: SupabaseClient, userId: string, plan: TariffPlan, nowMs: number): Promise<AgentReservation> {
  const hour: NormItem[] = [{ metric: "agent-hour", period: hourKey(nowMs), limit: AGENT_PER_HOUR }];
  if (!(await takeNorm(db, userId, hour)).ok) return { ok: false, message: `Это уже ${AGENT_PER_HOUR} сообщений за час. Продолжим в начале следующего часа.` };

  const day: NormItem[] = [{ metric: "agent-day", period: dayKey(nowMs), limit: plan.agentPerDay ?? 0 }];
  let inNorm: boolean;
  if (plan.agentPerDay != null) inNorm = (await takeNorm(db, userId, day)).ok;
  else {
    const key = periodKey(plan, nowMs);
    const [spent, counters] = await Promise.all([agentChatRub(db, userId, nowMs, plan.cycle), readCounters(db, userId, [key])]);
    // agent-base: поправка владельца вручную, вычитается из расхода этого месяца.
    inNorm = spent == null || spent - (counters?.get(`agent-base:${key}`) ?? 0) < (plan.agentReserveRub ?? 0);
  }
  if (inNorm) {
    return {
      ok: true,
      overCredits: 0,
      done: async (success) => {
        if (success) return;
        await giveNorm(db, userId, hour);
        if (plan.agentPerDay != null) await giveNorm(db, userId, day);
      },
    };
  }

  const paid = await consumeTariffCredits(db, userId, plan, OVER_CREDITS, nowMs);
  if (!paid.ok) {
    await giveNorm(db, userId, hour);
    const spentText = plan.agentPerDay != null ? `Сегодняшние ${plan.agentPerDay} сообщений использованы, завтра будут новые.` : "Запас сообщений на этот месяц израсходован.";
    return { ok: false, message: `${spentText} Сверх запаса сообщение стоит ${OVER_CREDITS} кредитов, а на счёте их не хватает. Пополнить можно в «Кабинете и API», вкладка «Использование и оплата». Цифры, задачи и принятые планы работают как обычно.` };
  }
  return {
    ok: true,
    overCredits: OVER_CREDITS,
    done: async (success) => {
      if (success) return;
      await giveNorm(db, userId, hour);
      await refundTariffCredits(db, userId, paid.charge!);
    },
  };
}

/**
 * Изменение цены или рекламы кнопкой. Отдельная норма только у «Старта».
 * Следующее изменение того же самого в течение суток не считается: так отмена всегда бесплатна.
 */
export async function reserveAction(db: SupabaseClient, userId: string, target: string, amount = 1, nowMs = Date.now()): Promise<Reservation> {
  const plan = await ensureTariff(db, userId);
  const norm = plan ? actionNorm(plan, nowMs) : null;
  if (!norm) return free;
  const grace = `grace:${target}`.slice(0, 200);
  if (await unlockWork(db, userId, grace)) {
    return { ok: true, done: async (success) => void (success || (await lockWork(db, userId, grace, 86_400))) };
  }
  if (!(await takeNorm(db, userId, [norm], amount)).ok) {
    const counters = await readCounters(db, userId, [norm.period]);
    const left = Math.max(0, norm.limit - (counters?.get(`action:${norm.period}`) ?? norm.limit));
    return { ok: false, status: 429, message: left > 0 ? `На «Старте» осталось изменений в этом месяце: ${left}. Выберите меньше товаров или перейдите на «Плюс».` : `На «Старте» ${norm.limit} изменений кнопкой в месяц, и они использованы. На «Плюсе» отдельной нормы нет.` };
  }
  return {
    ok: true,
    done: async (success) => {
      if (success) await lockWork(db, userId, grace, 86_400);
      else await giveNorm(db, userId, [norm], amount);
    },
  };
}

/** Что меняем: по этому узнаётся отмена или поправка того же самого. */
export function actionTarget(kind: string, body: unknown): { target: string; amount: number } {
  const b = (body ?? {}) as Record<string, unknown>;
  const updates = Array.isArray(b.updates) ? (b.updates as Array<Record<string, unknown>>) : null;
  if (updates) {
    const ids = updates.map((u) => Number(u.nmId ?? u.nmID)).filter(Number.isFinite).sort((x, y) => x - y);
    return { target: `${kind}:${ids.join(",")}`, amount: Math.max(1, ids.length) };
  }
  const ids = [b.advertId, b.campaignId, b.nmId].map((v) => Number(v)).filter((v) => Number.isFinite(v) && v > 0);
  return { target: `${kind}:${ids.join(":")}`, amount: 1 };
}
