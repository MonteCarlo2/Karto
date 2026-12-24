import { createHash } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { openSellerHubWbToken } from "@/lib/seller-hub/wb-token";
import { supabaseSellerHubSecretDb } from "@/lib/seller-hub/wb-token-store";
import { telegramAnswerCallbackQuery } from "@/lib/telegram/bot-api";
import { fetchTelegramLinkByTelegramUserId, fetchTelegramLinkByUserId } from "@/lib/telegram/telegram-db";
import { sendHtmlSafe } from "@/lib/telegram/send-safe";
import { notifyUser, type NotifyDeps } from "./notify";
import { createPayment, getPayment, refundPayment, type YooPayment } from "@/lib/yookassa";
import { addDays, addPeriod, cycleAt, cardFingerprint, carryOverMs, CHARGE_ATTEMPTS, chargeRub, effectiveTariff, historyKind, isInterval, isPaidPlanId, newTrialBonus, TRIAL_DAYS, TRIAL_PRICE_RUB, type Interval, type PaidPlanId, type SavedMethod, type TariffRow, type TrialUnavailableReason } from "./checkout";
import { PLANS } from "./plans";

/** Оплата тарифа на сервере: выдать оплаченное, продлить, напомнить, отменить. */

const TABLE = "seller_hub_tariffs";
const CLAIMS = "seller_hub_trial_claims";

const TARIFF_KINDS = ["trial", "tariff", "tariff_renewal"] as const;
type TariffKind = (typeof TARIFF_KINDS)[number];
export const isTariffKind = (v: string): v is TariffKind => (TARIFF_KINDS as readonly string[]).includes(v);

/**
 * Отметка «платёж за тариф обработан». С приставкой: обработчик прежней версии сайта смотрит в ту же базу
 * и, не зная тарифов, отметил бы платёж своим номером без начисления.
 */
export const tariffClaim = (paymentId: string) => `tariff:${paymentId}`;

type Attribution = { blogger_code: string | null; blogger_source: string | null };

export async function readTariffRow(db: SupabaseClient, userId: string): Promise<TariffRow | null> {
  const { data, error } = await db.from(TABLE).select("*").eq("user_id", userId).maybeSingle();
  return error ? null : (data as TariffRow | null);
}

/** Применена ли миграция оплаты: без неё покупать нельзя, иначе деньги спишутся, а тариф не запишется. */
export async function billingReady(db: SupabaseClient): Promise<boolean> {
  const [columns, claims] = await Promise.all([db.from(TABLE).select("period_end, cycle_anchor").limit(1), db.from(CLAIMS).select("key").limit(1)]);
  return !columns.error && !claims.error;
}

/** Номер продавца WB из подключённого токена: по нему проба даётся один раз на кабинет. */
async function cabinetKey(db: SupabaseClient, userId: string): Promise<string | null> {
  try {
    const opened = await openSellerHubWbToken(userId, supabaseSellerHubSecretDb(db));
    if (!opened.ok) return null;
    const payload = JSON.parse(Buffer.from(opened.token.split(".")[1] ?? "", "base64url").toString("utf8")) as { oid?: number | string; sid?: string };
    const id = payload.sid ?? payload.oid;
    return id ? `cabinet:${id}` : null;
  } catch {
    return null;
  }
}

export async function trialKeys(db: SupabaseClient, userId: string, device: string | null): Promise<string[]> {
  const cabinet = await cabinetKey(db, userId);
  return [`user:${userId}`, ...(cabinet ? [cabinet] : []), ...(device ? [`device:${device}`] : [])];
}

/** Можно ли дать пробу: не пользовался сам, его кабинет и это устройство, и сейчас не платит. */
export async function trialAvailable(db: SupabaseClient, userId: string, row: TariffRow | null, device: string | null): Promise<{ ok: true } | { ok: false; reason: TrialUnavailableReason }> {
  if (row?.trial_started_at) return { ok: false, reason: "used" };
  const current = effectiveTariff(row, Date.now());
  if (current && current.plan.id !== "start") return { ok: false, reason: "paying" };
  const keys = await trialKeys(db, userId, device);
  if (!keys.some((k) => k.startsWith("cabinet:"))) return { ok: false, reason: "no_cabinet" };
  const { data, error } = await db.from(CLAIMS).select("key").in("key", keys);
  if (error) return { ok: false, reason: "unavailable" };
  const usedKeys = new Set((data ?? []).map(({ key }) => String(key)));
  if (usedKeys.has("user:" + userId)) return { ok: false, reason: "used" };
  if ([...usedKeys].some((key) => key.startsWith("cabinet:"))) return { ok: false, reason: "cabinet_used" };
  if (device && usedKeys.has("device:" + device)) return { ok: false, reason: "device_used" };
  return { ok: true };
}

const savedMethod = (p: YooPayment): SavedMethod => ({
  type: p.payment_method?.type ?? "bank_card",
  last4: p.payment_method?.card?.last4 ?? null,
  brand: p.payment_method?.card?.card_type ?? null,
  bank: p.payment_method?.card?.issuer_name ?? null,
});

/** Запись для истории платежей. Таблица общая со всеми покупками на сайте. */
export async function recordPayment(db: SupabaseClient, userId: string, payment: YooPayment, kind: string, amountRub: number, isRenewal: boolean, attribution?: Attribution) {
  const { error } = await db.from("influencer_payment_events").upsert({ payment_id: payment.id, user_id: userId, payment_kind: kind, amount_rub: amountRub, is_renewal: isRenewal, test_mode: payment.test ?? null, ...(payment.captured_at ? { paid_at: payment.captured_at } : {}), ...(attribution ?? {}) }, { onConflict: "payment_id" });
  if (error) console.warn("[billing] платёж не записан в историю:", error.message);
}

export type Applied = { ok: true } | { ok: false; reason: "trial_used" | "bad_payment" | "save_failed" };

/**
 * Выдать то, за что заплатили. Вызывается только с платежом, который сервер сам спросил у ЮKassa,
 * и один раз на платёж (повтор отсекает payment_processed у вызывающего).
 */
export async function applyTariffPayment(db: SupabaseClient, payment: YooPayment, nowMs = Date.now(), attribution?: Attribution): Promise<Applied> {
  const meta = payment.metadata ?? {};
  const userId = String(meta.user_id ?? "");
  const kind = String(meta.payment_kind ?? "");
  const plan = meta.plan;
  const interval = meta.interval;
  const amount = Number(payment.amount?.value ?? 0);
  if (userId.length < 30 || !isPaidPlanId(plan) || !isInterval(interval) || !isTariffKind(kind)) return { ok: false, reason: "bad_payment" };
  // Сумма должна соответствовать тому, что обещано в метаданных.
  if (amount < (kind === "trial" ? TRIAL_PRICE_RUB : chargeRub(plan, interval))) return { ok: false, reason: "bad_payment" };

  const row = await readTariffRow(db, userId);
  const saved = meta.auto_renew !== "0" && payment.payment_method?.saved === true && payment.payment_method.id ? payment.payment_method.id : null;
  // Продление не меняет выбор человека: если за это время он отменил автопродление, оно остаётся отменённым.
  const renewal = kind === "tariff_renewal" && row;
  const autoRenew = renewal ? Boolean(row.auto_renew) : Boolean(saved);
  const base = {
    user_id: userId,
    plan,
    billing_interval: interval,
    auto_renew: autoRenew,
    payment_method_id: renewal ? (row.payment_method_id ?? null) : saved,
    payment_method: renewal ? (row.payment_method ?? null) : saved ? savedMethod(payment) : null,
    charge_attempts: 0,
    reminded: null,
    pending_charge_id: null,
    updated_at: new Date(nowMs).toISOString(),
  };

  let patch: Record<string, unknown>;
  if (kind === "trial") {
    const card = cardFingerprint(payment.payment_method);
    const keys = [...(await trialKeys(db, userId, typeof meta.device === "string" ? meta.device : null)), ...(card ? [`card:${createHash("sha256").update(card).digest("hex").slice(0, 32)}`] : [])];
    const claims = keys.map((key) => ({ key, user_id: userId }));
    const claim = await db.from(CLAIMS).insert(claims);
    if (claim.error) {
      if (claim.error.code !== "23505") return { ok: false, reason: "save_failed" };
      const taken = await db.from(CLAIMS).select("user_id").in("key", keys);
      if (taken.error) return { ok: false, reason: "save_failed" };
      // Отметки наши, а тариф записать не успели: это повтор того же платежа, продолжаем.
      const ours = !row?.trial_started_at && (taken.data as Array<{ user_id: string }>).every((c) => c.user_id === userId);
      if (!ours) {
        // Проба по этой карте, кабинету или устройству уже была: возвращаем рубль и ничего не меняем.
        const refunded = await refundPayment(payment.id, amount);
        if (!refunded.ok) console.error("[billing] рубль не вернулся, нужен ручной возврат:", payment.id);
        return { ok: false, reason: "trial_used" };
      }
      await db.from(CLAIMS).upsert(claims, { onConflict: "key", ignoreDuplicates: true });
    }
    const end = new Date(addDays(nowMs, TRIAL_DAYS)).toISOString();
    patch = { ...base, cycle_anchor: new Date(nowMs).toISOString(), trial_started_at: new Date(nowMs).toISOString(), trial_ends_at: end, trial_bonus: {}, period_end: end, next_charge_at: autoRenew ? end : null };
  } else {
    const current = row?.period_end ? Date.parse(row.period_end) : NaN;
    const sameRunning = row?.plan === plan && !row.trial_ends_at && Number.isFinite(current);
    // Продление считаем от прежней даты, покупку того же тарифа заранее прибавляем к остатку.
    const continuing = sameRunning && (kind === "tariff_renewal" ? current > addDays(nowMs, -10) : current > nowMs);
    const from = continuing ? current : nowMs;
    // Другой тариф посреди оплаченного срока: остаток прежнего переносим в дни нового.
    const switching = !sameRunning && kind === "tariff" && row && !row.trial_ends_at && isPaidPlanId(row.plan) && isInterval(row.billing_interval) && Number.isFinite(current);
    const carry = switching ? carryOverMs({ plan: row.plan as PaidPlanId, interval: row.billing_interval as Interval }, { plan, interval }, current - nowMs) : 0;
    // Нормы обновляются в число оплаты. Продолжение того же тарифа это число не меняет, новая покупка задаёт его заново.
    const anchor = continuing && row?.cycle_anchor ? Date.parse(row.cycle_anchor) : NaN;
    const aligned = Number.isFinite(anchor) && cycleAt(anchor, from).startMs === from;
    // От опорной даты: 31-е не съезжает на 28-е после февраля.
    const end = new Date((aligned && interval === "month" ? cycleAt(anchor, from).endMs : addPeriod(from, interval)) + carry).toISOString();
    patch = { ...base, cycle_anchor: new Date(aligned ? anchor : from + carry).toISOString(), trial_ends_at: null, period_end: end, next_charge_at: autoRenew ? end : null };
  }

  const { error } = await db.from(TABLE).upsert(patch, { onConflict: "user_id" });
  if (error) {
    console.error("[billing] тариф не записан:", userId, error.message);
    return { ok: false, reason: "save_failed" };
  }
  await recordPayment(db, userId, payment, historyKind(kind, plan, interval), amount, kind === "tariff_renewal", attribution);
  return { ok: true };
}

/** Добавить подарочные дни пробы, если человек подключил Telegram или ответы уже уходят. */
export async function syncTrialBonus(db: SupabaseClient, userId: string, row: TariffRow, nowMs = Date.now()): Promise<TariffRow> {
  if (!row.trial_ends_at || !row.trial_started_at || Date.parse(row.trial_ends_at) <= nowMs) return row;
  const [link, replies] = await Promise.all([
    fetchTelegramLinkByUserId(db, userId).catch(() => null),
    db.from("seller_hub_ai_usage").select("day").eq("user_id", userId).eq("kind", "reply").gte("day", row.trial_started_at.slice(0, 10)).limit(1),
  ]);
  const fresh = newTrialBonus(row.trial_bonus, { telegram: Boolean(link), replies: (replies.data?.length ?? 0) > 0 });
  if (fresh.length === 0) return row;
  const end = new Date(addDays(Date.parse(row.trial_ends_at), fresh.length)).toISOString();
  const patch = { trial_ends_at: end, period_end: end, next_charge_at: row.auto_renew ? end : null, trial_bonus: { ...(row.trial_bonus ?? {}), ...Object.fromEntries(fresh.map((k) => [k, true])) }, reminded: null };
  // Только если дата не поменялась параллельно: иначе дни добавились бы дважды.
  const { data } = await db.from(TABLE).update(patch).eq("user_id", userId).eq("trial_ends_at", row.trial_ends_at).select("user_id");
  return data?.length ? { ...row, ...patch } : row;
}

export async function setAutoRenew(db: SupabaseClient, userId: string, on: boolean): Promise<boolean> {
  const row = await readTariffRow(db, userId);
  if (!row?.period_end || (on && !row.payment_method_id)) return false;
  const { error } = await db.from(TABLE).update({ auto_renew: on, next_charge_at: on ? row.period_end : null, charge_attempts: 0, updated_at: new Date().toISOString() }).eq("user_id", userId);
  return !error;
}

/** Удалить сохранённый способ оплаты: после этого списаний не будет. Оплаченный срок остаётся. */
export async function forgetMethod(db: SupabaseClient, userId: string): Promise<boolean> {
  const { error } = await db.from(TABLE).update({ auto_renew: false, next_charge_at: null, payment_method_id: null, payment_method: null, updated_at: new Date().toISOString() }).eq("user_id", userId);
  return !error;
}

const rub = (n: number) => `${n.toLocaleString("ru-RU")} ₽`;
const day = (iso: string) => new Date(iso).toLocaleDateString("ru-RU", { day: "numeric", month: "long", timeZone: "Europe/Moscow" });

export const CANCEL_TRIAL_BUTTON = "bt:cancel";

type TrialCallback = { id: string; data?: string; from: { id: number } };
type TrialTg = { answer: (id: string, text: string) => Promise<unknown>; send: (chatId: number, html: string) => Promise<unknown> };

const realTrialTg: TrialTg = {
  answer: (id, text) => telegramAnswerCallbackQuery({ callbackQueryId: id, text, showAlert: true }),
  send: (chatId, html) => sendHtmlSafe({ chatId, html }),
};

/** Кнопка «Отменить пробу» под напоминанием. Платную подписку она не трогает: старое сообщение могли нажать позже. */
export async function handleTrialCancel(db: SupabaseClient, cb: TrialCallback, tg: TrialTg = realTrialTg, nowMs = Date.now()): Promise<void> {
  const link = await fetchTelegramLinkByTelegramUserId(db, cb.from.id);
  const row = link ? await readTariffRow(db, link.user_id) : null;
  if (!link || !row?.trial_ends_at || Date.parse(row.trial_ends_at) <= nowMs) {
    await tg.answer(cb.id, "Пробы сейчас нет. Подписку меняют в «Кабинете и API».");
    return;
  }
  if (row.auto_renew && !(await setAutoRenew(db, link.user_id, false))) {
    await tg.answer(cb.id, "Не получилось. Попробуйте ещё раз или отмените в «Кабинете и API».");
    return;
  }
  await tg.answer(cb.id, "Отменено, списания не будет.");
  await tg.send(link.chat_id, `Пробу отменили: списания не будет. «Плюс» действует до ${day(row.trial_ends_at)}.`);
}

const times = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  return `${n.toLocaleString("ru-RU")} ${d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many}`;
};

/** Строка «что сделал агент» с указанного дня, из того же журнала расхода, что и экран. null: показывать нечего. */
export async function agentDid(db: SupabaseClient, userId: string, sinceIso: string, during = "За пробу"): Promise<string | null> {
  const rows: Array<{ kind: string | null; calls: number | string | null }> = [];
  // За год записей больше одной порции базы.
  for (let offset = 0; offset < 50_000; offset += 1000) {
    const { data, error } = await db.from("seller_hub_ai_usage").select("kind, calls").eq("user_id", userId).gte("day", sinceIso.slice(0, 10)).order("created_at", { ascending: false }).range(offset, offset + 999);
    if (error || !data) return null;
    rows.push(...(data as typeof rows));
    if (data.length < 1000) break;
  }
  const count = (kind: string) => rows.filter((r) => r.kind === kind).length;
  const replies = rows.reduce((sum, r) => sum + (r.kind === "reply" ? Number(r.calls) || 0 : 0), 0);
  const chats = count("agent-chat");
  const seo = count("seo-description");
  const parts = [
    replies ? `подготовил ${times(replies, "ответ", "ответа", "ответов")} на отзывы` : null,
    chats ? `ответил на ${times(chats, "ваш вопрос", "ваших вопроса", "ваших вопросов")}` : null,
    seo ? `составил ${times(seo, "описание", "описания", "описаний")} для карточек` : null,
  ].filter(Boolean);
  return parts.length ? `${during} агент ${parts.join(", ")}.` : null;
}

/** Напоминания о конце пробы за два дня и за сутки. */
export async function remindTrials(db: SupabaseClient, nowMs = Date.now(), deps?: NotifyDeps): Promise<number> {
  const { data, error } = await db.from(TABLE).select("*, user_id").not("trial_ends_at", "is", null).gt("trial_ends_at", new Date(nowMs).toISOString()).limit(500);
  if (error || !data) return 0;
  let sent = 0;
  for (const raw of data as Array<TariffRow & { user_id: string }>) {
    const row = await syncTrialBonus(db, raw.user_id, raw, nowMs);
    if (!row.auto_renew || !row.trial_ends_at || !isPaidPlanId(row.plan) || !isInterval(row.billing_interval)) continue;
    const left = Date.parse(row.trial_ends_at) - nowMs;
    const step = left <= 86_400_000 ? "1" : left <= 2 * 86_400_000 ? "2" : null;
    if (!step || row.reminded === step || row.reminded === "1") continue;
    await db.from(TABLE).update({ reminded: step }).eq("user_id", raw.user_id);
    const did = row.trial_started_at ? await agentDid(db, raw.user_id, row.trial_started_at) : null;
    await notifyUser(
      db,
      raw.user_id,
      {
        subject: `Проба «Плюса» заканчивается ${day(row.trial_ends_at)}`,
        lines: [...(did ? [did] : []), `${day(row.trial_ends_at)} спишется ${rub(chargeRub(row.plan, row.billing_interval))}, и «Плюс» продолжит работать.`, "Если не нужно, отмените в «Кабинете и API», вкладка «Использование и оплата». Списания тогда не будет."],
        button: { text: "Отменить пробу", callback_data: CANCEL_TRIAL_BUTTON },
      },
      deps,
    );
    sent += 1;
  }
  return sent;
}

/** За сколько дней напоминаем о годовом списании: сумма большая, человек должен успеть решить. */
export const YEAR_REMIND_DAYS = 7;

/** Напоминание о продлении годовой подписки: что сделано за год, что спишется и что даёт тариф. */
export async function remindRenewals(db: SupabaseClient, nowMs = Date.now(), deps?: NotifyDeps): Promise<number> {
  const { data, error } = await db.from(TABLE).select("*, user_id").eq("billing_interval", "year").eq("auto_renew", true).gt("period_end", new Date(nowMs).toISOString()).lte("period_end", new Date(addDays(nowMs, YEAR_REMIND_DAYS)).toISOString()).limit(500);
  if (error || !data) return 0;
  let sent = 0;
  for (const row of data as Array<TariffRow & { user_id: string }>) {
    // Проба кончается раньше и напоминает о себе сама.
    if (row.trial_ends_at || row.reminded === "year" || !row.period_end || !isPaidPlanId(row.plan)) continue;
    await db.from(TABLE).update({ reminded: "year" }).eq("user_id", row.user_id);
    const plan = PLANS[row.plan];
    const did = await agentDid(db, row.user_id, new Date(addDays(Date.parse(row.period_end), -365)).toISOString(), "За год");
    await notifyUser(
      db,
      row.user_id,
      {
        subject: `Тариф «${plan.name}» продлится ${day(row.period_end)}`,
        lines: [
          ...(did ? [did] : []),
          `${day(row.period_end)} спишется ${rub(chargeRub(row.plan, "year"))} за следующий год. Это на ${rub((plan.priceRub - plan.yearMonthRub) * 12)} меньше, чем платить по месяцам.`,
          `Остаются ${plan.replies.toLocaleString("ru-RU")} ответов на отзывы и ${(plan.creditsPerMonth ?? 0).toLocaleString("ru-RU")} кредитов каждый месяц. Делать ничего не нужно.`,
          "Если продлевать не хотите, отключите автопродление в «Кабинете и API», вкладка «Использование и оплата».",
        ],
      },
      deps,
    );
    sent += 1;
  }
  return sent;
}

/** Всё фоновое по тарифам: напоминания и списания. Без миграции оплаты ничего не делает. */
export async function runTariffBilling(db: SupabaseClient): Promise<{ reminded: number; processed: number; failed: number }> {
  if (!(await billingReady(db))) return { reminded: 0, processed: 0, failed: 0 };
  const reminded = (await remindTrials(db)) + (await remindRenewals(db));
  return { reminded, ...(await processDueTariffRenewals(db)) };
}

/**
 * Списания за следующий срок. Берутся только те, у кого автопродление включено прямо сейчас.
 * Двойного списания не допускаем: строку занимаем до запроса, а про незавершённое списание сначала спрашиваем.
 */
export async function processDueTariffRenewals(db: SupabaseClient, nowMs = Date.now(), deps: { create?: typeof createPayment; get?: typeof getPayment } = {}): Promise<{ processed: number; failed: number }> {
  const nowIso = new Date(nowMs).toISOString();
  const { data, error } = await db.from(TABLE).select("*, user_id").eq("auto_renew", true).not("payment_method_id", "is", null).lte("next_charge_at", nowIso).limit(50);
  if (error || !data) return { processed: 0, failed: 0 };
  let processed = 0;
  let failed = 0;
  const later = (ms: number) => new Date(nowMs + ms).toISOString();
  for (const row of data as Array<TariffRow & { user_id: string }>) {
    if (!isPaidPlanId(row.plan) || !isInterval(row.billing_interval) || !row.period_end) continue;
    // Занимаем строку до запроса: два сервера одновременно не спишут дважды.
    const reservedUntil = later(3_600_000);
    const { data: claimed } = await db.from(TABLE).update({ next_charge_at: reservedUntil }).eq("user_id", row.user_id).eq("next_charge_at", row.next_charge_at!).eq("auto_renew", true).select("user_id");
    if (!claimed?.length) continue;

    const attempt = (row.charge_attempts ?? 0) + 1;
    const result = row.pending_charge_id
      ? await (deps.get ?? getPayment)(row.pending_charge_id)
      : await charge(deps.create ?? createPayment, row.user_id, row.plan, row.billing_interval, row.payment_method_id!, `${row.period_end}-${attempt}`);
    // Не знаем, дошёл ли запрос: через час повторяем с тем же номером, ЮKassa второй раз не спишет.
    if (!result.ok && result.error === "network") continue;

    if (result.ok && result.data.status === "succeeded") {
      const claim = await db.from("payment_processed").insert({ payment_id: tariffClaim(result.data.id) });
      if (!claim.error) {
        const applied = await applyTariffPayment(db, result.data, nowMs);
        if (!applied.ok) await db.from("payment_processed").delete().eq("payment_id", tariffClaim(result.data.id));
        if (!applied.ok) await db.from(TABLE).update({ pending_charge_id: result.data.id }).eq("user_id", row.user_id);
      } else {
        await db.from(TABLE).update({ pending_charge_id: null }).eq("user_id", row.user_id);
      }
      processed += 1;
    } else if (result.ok && result.data.status !== "canceled") {
      await db.from(TABLE).update({ pending_charge_id: result.data.id }).eq("user_id", row.user_id);
      processed += 1;
    } else {
      failed += 1;
      const last = attempt >= CHARGE_ATTEMPTS;
      // Не восстанавливаем продление, если человек отменил его во время запроса в ЮKassa.
      const { data: scheduled } = await db.from(TABLE)
        .update({ charge_attempts: attempt, pending_charge_id: null, auto_renew: !last, next_charge_at: last ? null : later(86_400_000) })
        .eq("user_id", row.user_id)
        .eq("auto_renew", true)
        .eq("next_charge_at", reservedUntil)
        .select("user_id");
      if (!scheduled?.length) continue;
      await notifyUser(db, row.user_id, {
        subject: "Не получилось списать оплату",
        lines: [`Банк не пропустил списание ${rub(chargeRub(row.plan, row.billing_interval))} за тариф «${PLANS[row.plan].name}».`, last ? "Больше не пробуем. Продлить можно в «Кабинете и API», вкладка «Использование и оплата»." : "Повторим завтра. Проверьте, что на карте хватает денег."],
      });
    }
  }
  return { processed, failed };
}

const charge = (create: typeof createPayment, userId: string, plan: PaidPlanId, interval: Interval, methodId: string, anchor: string) =>
  create(
    {
      amount: { value: chargeRub(plan, interval).toFixed(2), currency: "RUB" },
      capture: true,
      payment_method_id: methodId,
      description: `KARTO: тариф «${PLANS[plan].name}», ${interval === "year" ? "год" : "месяц"}`,
      metadata: { user_id: userId, payment_kind: "tariff_renewal", plan, interval },
    },
    createHash("sha256").update(`tariff-${userId}-${anchor}`).digest("hex").slice(0, 36),
  );
