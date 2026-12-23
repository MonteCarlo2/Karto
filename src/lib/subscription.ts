/**
 * Тарифы: Поток (1 / 5 / 15) и Креатив — единые «Кредиты».
 * Новым пользователям: FREE_WELCOME_CREDITS + 1 демо-поток.
 */
export const FLOW_VOLUMES = [1, 5, 15] as const;
/** @deprecated Остаток совместимости; покупки идут через CREDIT_PACKAGES. */
export const CREATIVE_VOLUMES = [800, 2000, 5000, 10000] as const;
/** Цены: Поток (1/5/15), Креатив (кредиты 800/2k/5k/10k). */
export const FLOW_PRICES = [299, 1190, 2990] as const;
export const CREATIVE_PRICES = [249, 590, 1490, 2990] as const;
/** @deprecated Используйте FREE_WELCOME_CREDITS из credits-pricing. */
export const FREE_WELCOME_CREATIVE_LIMIT = 0;
/** @deprecated */
export const FREE_WELCOME_VIDEO_TOKENS = 0;
export { FREE_WELCOME_CREDITS } from "@/lib/credits-pricing";
/** Столько жили пакеты, купленные до 08.12.2026 (у них пустой expires_at). */
export const SUBSCRIPTION_PERIOD_DAYS = 30;
/** Сколько месяцев действует отдельно купленный пакет. */
export const PACK_MONTHS = 12;

export type PlanType = "flow" | "creative" | "credits" | "video_tokens" | "demo_flow" | "auto_replies";

export interface SubscriptionRow {
  id: string;
  user_id: string;
  plan_type: PlanType;
  plan_volume: number;
  period_start: string;
  /** До какого времени действует купленный пакет. */
  expires_at?: string | null;
  flows_used: number;
  creative_used: number;
  /** Только plan_type = video_tokens: накопленно списано токенов */
  video_tokens_spent?: number;
  /** Только plan_type = video_tokens: сумма токенов, начисленных покупками за всё время */
  video_tokens_lifetime_purchased?: number;
}

export interface SubscriptionState {
  /** Для объединённого состояния UI: всегда flow или creative (не video_tokens). */
  planType: "flow" | "creative";
  planVolume: number;
  flowsUsed: number;
  flowsLimit: number;
  /** Демо-поток: отдельно от платного Потока (1 раз на аккаунт). */
  demoFlowsUsed: number;
  demoFlowsLimit: number;
  creativeUsed: number;
  creativeLimit: number;
  /**
   * Единые кредиты (фото+видео) в Свободном творчестве.
   * В БД — plan_type=video_tokens (историческое имя).
   */
  videoTokenBalance: number;
  /** Алиас для UI: то же, что videoTokenBalance. */
  creditBalance?: number;
  /** Всего списано кредитов. */
  videoTokensSpent: number;
  /** Всего начислено покупками (lifetime). */
  videoTokensLifetimePurchased: number;
  periodStart?: string;
  expiresAt?: string;
  /**
   * В БД есть строка plan_type=flow с лимитом, но прошло ≥30 дней с period_start —
   * лимит не применяется. Частая причина: ручное изменение только plan_volume без period_start.
   */
  flowPackExpired?: boolean;
  /** Только при flowPackExpired */
  expiredFlowVolume?: number;
  expiredFlowsUsed?: number;
  expiredFlowPeriodStart?: string;
  /** Демо-поток был, но 30-дневный period_start истёк. */
  demoFlowPackExpired?: boolean;
  expiredDemoFlowVolume?: number;
  expiredDemoFlowsUsed?: number;
  expiredDemoFlowPeriodStart?: string;
  /** Пакет creative был, но 30-дневный period_start истёк. */
  creativePackExpired?: boolean;
  expiredCreativeVolume?: number;
  expiredCreativeUsed?: number;
  expiredCreativePeriodStart?: string;
  /** Все месячные пакеты (flow/creative/video) в БД есть, но период истёк — лимиты не действуют. */
  servicesPeriodExpired?: boolean;
  /** Сроки пакета creative (если строка в БД была). */
  creativePeriodStart?: string;
  creativePeriodEnd?: string;
  /** Сроки пакета flow. */
  flowPeriodStart?: string;
  flowPeriodEnd?: string;
  /** Сроки демо-потока. */
  demoFlowPeriodStart?: string;
  demoFlowPeriodEnd?: string;
  /** Сроки пакета video_tokens. */
  videoPeriodStart?: string;
  videoPeriodEnd?: string;
  /** Пакет автоответов (Отзывы). */
  autoReplyBalance?: number;
  autoReplyWelcomeRemaining?: number;
  autoReplyPaidRemaining?: number;
  autoReplyPeriodStart?: string;
  autoReplyPeriodEnd?: string;
  autoReplyPackExpired?: boolean;
  autoReplyAutoRenew?: boolean;
  autoReplyHasSavedCard?: boolean;
  autoReplyCardLast4?: string;
  autoReplyCardBrand?: string;
  autoReplyNextRenewAt?: string;
  autoReplyTariffIndex?: number;
  autoReplyMonthlyPriceRub?: number;
}

export function subscriptionToState(row: SubscriptionRow): SubscriptionState {
  if (row.plan_type === "credits" || row.plan_type === "video_tokens") {
    const balance = Math.max(0, Number(row.plan_volume) || 0);
    return {
      planType: "creative",
      planVolume: 0,
      flowsUsed: 0,
      flowsLimit: 0,
      demoFlowsUsed: 0,
      demoFlowsLimit: 0,
      creativeUsed: 0,
      creativeLimit: 0,
      videoTokenBalance: balance,
      creditBalance: balance,
      videoTokensSpent: Math.max(0, Number(row.video_tokens_spent) || 0),
      videoTokensLifetimePurchased: Math.max(
        0,
        Number(row.video_tokens_lifetime_purchased) || 0
      ),
      periodStart: row.period_start,
      expiresAt: getSubscriptionExpiryIso(row),
    };
  }
  if (row.plan_type === "demo_flow") {
    return {
      planType: "creative",
      planVolume: 0,
      flowsUsed: 0,
      flowsLimit: 0,
      demoFlowsUsed: row.flows_used,
      demoFlowsLimit: row.plan_volume,
      creativeUsed: 0,
      creativeLimit: 0,
      videoTokenBalance: 0,
      videoTokensSpent: 0,
      videoTokensLifetimePurchased: 0,
      periodStart: row.period_start,
      expiresAt: getSubscriptionExpiryIso(row),
    };
  }
  if (row.plan_type === "auto_replies") {
    return {
      planType: "creative",
      planVolume: 0,
      flowsUsed: 0,
      flowsLimit: 0,
      demoFlowsUsed: 0,
      demoFlowsLimit: 0,
      creativeUsed: 0,
      creativeLimit: 0,
      videoTokenBalance: 0,
      videoTokensSpent: 0,
      videoTokensLifetimePurchased: 0,
      periodStart: row.period_start,
      expiresAt: getSubscriptionExpiryIso(row),
    };
  }
  const flowsLimit = row.plan_type === "flow" ? row.plan_volume : 0;
  const creativeLimit = row.plan_type === "creative" ? row.plan_volume : 0;
  const periodStart = row.period_start;
  const expiresAt = getSubscriptionExpiryIso(row);
  return {
    planType: row.plan_type === "flow" ? "flow" : "creative",
    planVolume: row.plan_volume,
    flowsUsed: row.plan_type === "flow" ? row.flows_used : 0,
    flowsLimit,
    demoFlowsUsed: 0,
    demoFlowsLimit: 0,
    creativeUsed: row.plan_type === "creative" ? row.creative_used : 0,
    creativeLimit,
    videoTokenBalance: 0,
    videoTokensSpent: 0,
    videoTokensLifetimePurchased: 0,
    periodStart,
    expiresAt,
  };
}

/** Демо-поток отменён (07.12.2026): старые строки в базе не показываются и не расходуются. */
const withoutDemo = (rows: SubscriptionRow[]) => rows.filter((r) => r.plan_type !== "demo_flow");

/** Объединить несколько строк подписки (flow + demo_flow + creative + video_tokens) в одно состояние. */
export function mergeSubscriptionRows(input: SubscriptionRow[]): SubscriptionState {
  const rows = withoutDemo(input);
  const flowRow = rows.find((r) => r.plan_type === "flow");
  const demoFlowRow = rows.find((r) => r.plan_type === "demo_flow");
  const creativeRow = rows.find((r) => r.plan_type === "creative");
  const videoRow =
    rows.find((r) => r.plan_type === "credits") ??
    rows.find((r) => r.plan_type === "video_tokens");
  const flowsLimit = flowRow ? flowRow.plan_volume : 0;
  const demoFlowsLimit = demoFlowRow ? demoFlowRow.plan_volume : 0;
  const creativeLimit = creativeRow ? creativeRow.plan_volume : 0;
  const flowsUsed = flowRow ? flowRow.flows_used : 0;
  const demoFlowsUsed = demoFlowRow ? demoFlowRow.flows_used : 0;
  const creativeUsed = creativeRow ? creativeRow.creative_used : 0;
  const videoTokenBalance = videoRow ? Math.max(0, Number(videoRow.plan_volume) || 0) : 0;
  const videoTokensSpent = videoRow ? Math.max(0, Number(videoRow.video_tokens_spent) || 0) : 0;
  const videoTokensLifetimePurchased = videoRow
    ? Math.max(0, Number(videoRow.video_tokens_lifetime_purchased) || 0)
    : 0;
  const periodStart =
    flowRow?.period_start ??
    demoFlowRow?.period_start ??
    creativeRow?.period_start ??
    videoRow?.period_start ??
    new Date().toISOString();
  return {
    planType: flowsLimit > 0 ? "flow" : "creative",
    planVolume: flowsLimit || creativeLimit,
    flowsUsed,
    flowsLimit,
    demoFlowsUsed,
    demoFlowsLimit,
    creativeUsed,
    creativeLimit,
    videoTokenBalance,
    creditBalance: videoTokenBalance,
    videoTokensSpent,
    videoTokensLifetimePurchased,
    periodStart,
    expiresAt: flowRow
      ? getSubscriptionExpiryIso(flowRow)
      : demoFlowRow
        ? getSubscriptionExpiryIso(demoFlowRow)
        : creativeRow
          ? getSubscriptionExpiryIso(creativeRow)
          : videoRow
            ? getSubscriptionExpiryIso(videoRow)
            : undefined,
  };
}

/** Кредиты без своего срока не сгорают. */
const NO_EXPIRY = "9999-12-31T00:00:00.000Z";

export function getSubscriptionExpiryIso(row: Pick<SubscriptionRow, "period_start" | "expires_at"> & { plan_type?: PlanType }): string {
  const own = Date.parse(row.expires_at ?? "");
  if (row.plan_type === "credits" || row.plan_type === "video_tokens") return Number.isFinite(own) ? new Date(own).toISOString() : NO_EXPIRY;
  const startedAtMs = new Date(row.period_start).getTime();
  const legacy = Number.isFinite(startedAtMs) ? startedAtMs + SUBSCRIPTION_PERIOD_DAYS * 24 * 60 * 60 * 1000 : 0;
  return new Date(Number.isFinite(own) ? Math.max(own, legacy) : legacy).toISOString();
}

const PERIOD_DATE_FMT = new Intl.DateTimeFormat("ru-RU", {
  day: "numeric",
  month: "long",
  year: "numeric",
});

/** «12 марта 2026 г. — 11 апреля 2026 г.» */
export function formatSubscriptionPeriodRu(
  periodStart?: string,
  periodEnd?: string
): string | null {
  if (!periodStart) return null;
  const startMs = new Date(periodStart).getTime();
  const endMs = periodEnd ? new Date(periodEnd).getTime() : NaN;
  if (!Number.isFinite(startMs)) return null;
  const endIso = Number.isFinite(endMs)
    ? periodEnd!
    : getSubscriptionExpiryIso({ period_start: periodStart });
  const endParsed = new Date(endIso).getTime();
  if (!Number.isFinite(endParsed)) return null;
  return `${PERIOD_DATE_FMT.format(new Date(startMs))} — ${PERIOD_DATE_FMT.format(new Date(endParsed))}`;
}

function enrichWithServicePeriods(
  state: SubscriptionState,
  rows: SubscriptionRow[]
): SubscriptionState {
  const flowRow = rows.find((r) => r.plan_type === "flow");
  const demoFlowRow = rows.find((r) => r.plan_type === "demo_flow");
  const creativeRow = rows.find((r) => r.plan_type === "creative");
  const videoRow =
    rows.find((r) => r.plan_type === "credits") ??
    rows.find((r) => r.plan_type === "video_tokens");

  if (flowRow?.period_start && flowRow.plan_volume > 0) {
    state.flowPeriodStart = flowRow.period_start;
    state.flowPeriodEnd = getSubscriptionExpiryIso(flowRow);
  }
  if (demoFlowRow?.period_start && demoFlowRow.plan_volume > 0) {
    state.demoFlowPeriodStart = demoFlowRow.period_start;
    state.demoFlowPeriodEnd = getSubscriptionExpiryIso(demoFlowRow);
  }
  if (creativeRow?.period_start && creativeRow.plan_volume > 0) {
    state.creativePeriodStart = creativeRow.period_start;
    state.creativePeriodEnd = getSubscriptionExpiryIso(creativeRow);
  }
  if (videoRow?.period_start && (videoRow.plan_volume > 0 || (videoRow.video_tokens_lifetime_purchased ?? 0) > 0)) {
    state.videoPeriodStart = videoRow.period_start;
    state.videoPeriodEnd = getSubscriptionExpiryIso(videoRow);
  }
  return state;
}

export function isSubscriptionExpired(
  row: Pick<SubscriptionRow, "period_start" | "plan_type" | "expires_at">,
  now = new Date()
): boolean {
  const expiryMs = new Date(getSubscriptionExpiryIso(row)).getTime();
  if (!Number.isFinite(expiryMs)) return true;
  return now.getTime() >= expiryMs;
}

/** Активные строки: срок пакета не вышел. */
export function filterActiveSubscriptionRows(rows: SubscriptionRow[]): SubscriptionRow[] {
  return rows.filter((r) => !isSubscriptionExpired(r));
}

/** Собрать состояние подписки для UI (в т.ч. когда месячный период истёк). */
export function buildSubscriptionStateFromRows(
  all: SubscriptionRow[],
  current: SubscriptionRow[]
): SubscriptionState {
  const rows = withoutDemo(all);
  const active = withoutDemo(current);
  if (active.length > 0) {
    const merged = mergeSubscriptionRows(active);
    const flowRow = rows.find((r) => r.plan_type === "flow");
    const demoFlowRow = rows.find((r) => r.plan_type === "demo_flow");
    let state = enrichWithServicePeriods(merged, rows);
    if (flowRow && isSubscriptionExpired(flowRow) && flowRow.plan_volume > 0) {
      state = {
        ...state,
        flowsLimit: 0,
        flowPackExpired: true,
        expiredFlowVolume: flowRow.plan_volume,
        expiredFlowsUsed: flowRow.flows_used,
        expiredFlowPeriodStart: flowRow.period_start,
      };
    }
    if (demoFlowRow && isSubscriptionExpired(demoFlowRow) && demoFlowRow.plan_volume > 0) {
      state = {
        ...state,
        demoFlowsLimit: 0,
        demoFlowPackExpired: true,
        expiredDemoFlowVolume: demoFlowRow.plan_volume,
        expiredDemoFlowsUsed: demoFlowRow.flows_used,
        expiredDemoFlowPeriodStart: demoFlowRow.period_start,
      };
    }
    return state;
  }

  const flowRow = rows.find((r) => r.plan_type === "flow");
  const demoFlowRow = rows.find((r) => r.plan_type === "demo_flow");
  const creativeRow = rows.find((r) => r.plan_type === "creative");
  const videoRow =
    rows.find((r) => r.plan_type === "credits") ??
    rows.find((r) => r.plan_type === "video_tokens");

  const state: SubscriptionState = {
    planType: flowRow && flowRow.plan_volume > 0 ? "flow" : "creative",
    planVolume: 0,
    flowsUsed: flowRow?.flows_used ?? 0,
    flowsLimit: 0,
    demoFlowsUsed: demoFlowRow?.flows_used ?? 0,
    demoFlowsLimit: 0,
    creativeUsed: creativeRow?.creative_used ?? 0,
    creativeLimit: 0,
    videoTokenBalance: 0,
    videoTokensSpent: videoRow ? Math.max(0, Number(videoRow.video_tokens_spent) || 0) : 0,
    videoTokensLifetimePurchased: videoRow
      ? Math.max(0, Number(videoRow.video_tokens_lifetime_purchased) || 0)
      : 0,
    servicesPeriodExpired: true,
  };

  if (flowRow && flowRow.plan_volume > 0) {
    state.flowPackExpired = true;
    state.expiredFlowVolume = flowRow.plan_volume;
    state.expiredFlowsUsed = flowRow.flows_used;
    state.expiredFlowPeriodStart = flowRow.period_start;
    state.planVolume = flowRow.plan_volume;
  }

  if (demoFlowRow && demoFlowRow.plan_volume > 0) {
    state.demoFlowPackExpired = true;
    state.expiredDemoFlowVolume = demoFlowRow.plan_volume;
    state.expiredDemoFlowsUsed = demoFlowRow.flows_used;
    state.expiredDemoFlowPeriodStart = demoFlowRow.period_start;
  }

  if (creativeRow && creativeRow.plan_volume > 0) {
    state.creativePackExpired = true;
    state.expiredCreativeVolume = creativeRow.plan_volume;
    state.expiredCreativeUsed = creativeRow.creative_used;
    state.expiredCreativePeriodStart = creativeRow.period_start;
  }

  return enrichWithServicePeriods(state, rows);
}

/** Сколько запусков Потока доступно (платный + демо). */
export function availableFlowStarts(sub: Pick<SubscriptionState, "flowsLimit" | "flowsUsed" | "demoFlowsLimit" | "demoFlowsUsed">): {
  paidLeft: number;
  demoLeft: number;
  totalLeft: number;
} {
  const paidLeft = Math.max(0, (sub.flowsLimit ?? 0) - (sub.flowsUsed ?? 0));
  const demoLeft = Math.max(0, (sub.demoFlowsLimit ?? 0) - (sub.demoFlowsUsed ?? 0));
  return { paidLeft, demoLeft, totalLeft: paidLeft + demoLeft };
}

/** Пустое состояние для нового аккаунта без строк в user_subscriptions. */
export function createEmptySubscriptionState(): SubscriptionState {
  return {
    planType: "creative",
    planVolume: 0,
    flowsUsed: 0,
    flowsLimit: 0,
    demoFlowsUsed: 0,
    demoFlowsLimit: 0,
    creativeUsed: 0,
    creativeLimit: 0,
    videoTokenBalance: 0,
    creditBalance: 0,
    videoTokensSpent: 0,
    videoTokensLifetimePurchased: 0,
    servicesPeriodExpired: false,
    autoReplyBalance: 0,
    autoReplyWelcomeRemaining: 0,
    autoReplyPaidRemaining: 0,
  };
}

/** Получить подписку по user_id. Не удаляем строки по сроку — только выборка и объединение. */
export async function getSubscriptionByUserId(supabase: any, userId: string): Promise<SubscriptionState | null> {
  const { data, error } = await supabase
    .from("user_subscriptions")
    .select("*")
    .eq("user_id", userId);
  if (error) return null;
  const rows = (data ?? []) as SubscriptionRow[];
  if (rows.length === 0) return createEmptySubscriptionState();
  const active = filterActiveSubscriptionRows(rows);
  return buildSubscriptionStateFromRows(rows, active);
}

/** Получить сырые строки подписки по user_id (для списания потока/генераций). */
export async function getSubscriptionRowsByUserId(supabase: any, userId: string): Promise<SubscriptionRow[]> {
  const { data, error } = await supabase
    .from("user_subscriptions")
    .select("*")
    .eq("user_id", userId);
  if (error || !data) return [];
  return filterActiveSubscriptionRows(data as SubscriptionRow[]);
}
