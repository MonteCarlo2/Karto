import { createHash } from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { refundClaim } from "@/lib/payments/refund";
import { requireSellerHubUser } from "@/lib/seller-hub/access";
import { billingReady, forgetMethod, readTariffRow, setAutoRenew, syncTrialBonus, trialAvailable } from "@/lib/seller-hub/tariffs/billing-server";
import { chargeRub, effectiveTariff, isInterval, isPaidPlanId, paymentTitle, TRIAL_PRICE_RUB, type BillingView } from "@/lib/seller-hub/tariffs/checkout";
import { trialReasonText } from "@/lib/seller-hub/tariffs/buy-intent";
import { isPlanId, PLANS } from "@/lib/seller-hub/tariffs/plans";
import { createServerClient } from "@/lib/supabase/server";
import { ATTR_COOKIE_NAME, isAttributionActive, readAttributionCookie } from "@/lib/attribution";
import { createPayment, yooConfigured, yooTestMode } from "@/lib/yookassa";

export const dynamic = "force-dynamic";

const device = (v: unknown) => (typeof v === "string" && /^[A-Za-z0-9-]{8,64}$/.test(v) ? v : null);

/** Подписка, доступна ли проба и история платежей. */
export async function GET(request: NextRequest) {
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const db = createServerClient();
  const userId = auth.user.id;

  let row = await readTariffRow(db, userId);
  const ready = (await billingReady(db)) && yooConfigured();
  const browserDevice = device(request.nextUrl.searchParams.get("device"));
  if (request.nextUrl.searchParams.get("view") === "offer") {
    const trial = ready ? await trialAvailable(db, userId, row, browserDevice) : { ok: false as const, reason: "unavailable" as const };
    const offer = trial.ok ? { available: true } : { available: false, reason: trial.reason };
    return NextResponse.json(offer, { headers: { "Cache-Control": "private, no-store" } });
  }
  if (row && ready) row = await syncTrialBonus(db, userId, row);
  const [history, trial] = await Promise.all([
    db.from("influencer_payment_events").select("payment_id, payment_kind, amount_rub, paid_at").eq("user_id", userId).order("paid_at", { ascending: false }).limit(50),
    ready ? trialAvailable(db, userId, row, browserDevice) : Promise.resolve({ ok: false as const, reason: "unavailable" as const }),
  ]);
  const now = effectiveTariff(row, Date.now());
  const ids = (history.data ?? []).map((p) => p.payment_id as string);
  const back = ids.length ? await db.from("payment_processed").select("payment_id").in("payment_id", ids.map(refundClaim)) : null;
  const refunded = new Set((back?.data ?? []).map((r) => r.payment_id as string));

  const billing: BillingView = {
    ready,
    testMode: yooTestMode(),
    subscription: {
      state: now?.state ?? "free",
      plan: isPlanId(row?.plan) ? row.plan : "start",
      interval: isInterval(row?.billing_interval) ? row.billing_interval : null,
      periodEnd: row?.period_end ?? null,
      autoRenew: Boolean(row?.auto_renew),
      method: row?.payment_method ?? null,
    },
    trial: trial.ok ? { available: true } : { available: false, reason: trial.reason },
    payments: history.error ? null : (history.data ?? []).map((p) => ({ id: p.payment_id as string, title: `${paymentTitle(p.payment_kind as string, Number(p.amount_rub))}${refunded.has(refundClaim(p.payment_id as string)) ? ", возвращено" : ""}`, amountRub: Number(p.amount_rub), paidAt: p.paid_at as string })),
  };
  return NextResponse.json({ ok: true, billing });
}

/** Начать оплату: возвращает адрес страницы ЮKassa. */
export async function POST(request: NextRequest) {
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as { plan?: unknown; interval?: unknown; trial?: unknown; consent?: unknown; autoRenew?: unknown; device?: unknown } | null;
  const fail = (error: string, status = 400) => NextResponse.json({ ok: false, error }, { status });

  const trial = body?.trial === true;
  const autoRenew = body?.autoRenew !== false;
  const plan = trial ? "plus" : body?.plan;
  const interval = trial ? "month" : body?.interval;
  if (!isPaidPlanId(plan) || !isInterval(interval)) return fail("Не выбран тариф.");
  if (body?.consent !== true) return fail("Отметьте согласие на списания.");

  const db = createServerClient();
  if (!yooConfigured() || !(await billingReady(db))) return fail("Оплата тарифа ещё не открыта.", 503);
  const userId = auth.user.id;
  if (trial) {
    const can = await trialAvailable(db, userId, await readTariffRow(db, userId), device(body?.device));
    if (!can.ok) return fail(trialReasonText[can.reason], can.reason === "unavailable" ? 503 : 409);
  }

  const amount = trial ? TRIAL_PRICE_RUB : chargeRub(plan, interval);
  // На компьютере разработки возвращаемся на него же, а не на боевой адрес из окружения.
  const local = ["localhost", "127.0.0.1"].includes(request.nextUrl.hostname);
  const base = ((local ? null : process.env.NEXT_PUBLIC_APP_URL) || request.nextUrl.origin).replace(/\/$/, "");
  const cookie = readAttributionCookie(request.cookies.get(ATTR_COOKIE_NAME)?.value ?? null);
  const meta = (auth.user.user_metadata ?? {}) as Record<string, unknown>;
  const blogger = (typeof meta.blogger_code === "string" && meta.blogger_code.trim()) || (cookie && isAttributionActive(cookie) ? cookie.code : "");
  const created = await createPayment(
    {
      amount: { value: amount.toFixed(2), currency: "RUB" },
      capture: true,
      save_payment_method: autoRenew,
      confirmation: { type: "redirect", return_url: `${base}/studio/seller-hub?payment=tariff` },
      description: trial ? "KARTO: проба тарифа «Плюс»" : `KARTO: тариф «${PLANS[plan].name}», ${interval === "year" ? "год" : "месяц"}`,
      metadata: { user_id: userId, payment_kind: trial ? "trial" : "tariff", plan, interval, auto_renew: autoRenew ? "1" : "0", ...(device(body?.device) ? { device: device(body?.device)! } : {}), ...(blogger ? { blogger_code: blogger } : {}) },
    },
    // Повторное нажатие в ту же минуту не создаёт второй платёж.
    createHash("sha256").update(`${userId}-${plan}-${interval}-${trial}-${autoRenew}-${Math.floor(Date.now() / 60_000)}`).digest("hex").slice(0, 36),
  );
  const url = created.ok ? created.data.confirmation?.confirmation_url : null;
  if (!created.ok || !url) return fail("Платёжная система не ответила. Попробуйте ещё раз.", 502);
  await db.from("pending_payment").insert({ user_id: userId, payment_id: created.data.id });
  return NextResponse.json({ ok: true, url, paymentId: created.data.id });
}

/** Отменить или вернуть автопродление, удалить сохранённый способ оплаты. */
export async function PATCH(request: NextRequest) {
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as { action?: unknown } | null;
  const db = createServerClient();
  const action = body?.action;
  const done = action === "cancel" ? await setAutoRenew(db, auth.user.id, false) : action === "resume" ? await setAutoRenew(db, auth.user.id, true) : action === "forget" ? await forgetMethod(db, auth.user.id) : false;
  return done ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: "Не получилось. Попробуйте ещё раз." }, { status: 409 });
}
