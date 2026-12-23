import { NextRequest, NextResponse } from "next/server";
import { fetchAutoReplySubscriptionInfo } from "@/lib/auto-replies-subscription-info";
import { walletBalance } from "@/lib/credits";
import { requireSellerHubUser } from "@/lib/seller-hub/access";
import { readTariffRow } from "@/lib/seller-hub/tariffs/billing-server";
import { effectiveTariff, trialInfo } from "@/lib/seller-hub/tariffs/checkout";
import { brandCreationId, chatRub, ensureTariff, monthUsageRows } from "@/lib/seller-hub/tariffs/guard";
import { brandPeriod, creditGrant, dayKey, monthKey, periodKey, readCounters } from "@/lib/seller-hub/tariffs/limits";
import { BRAND_LOGO_TRIES } from "@/lib/seller-hub/tariffs/plans";
import { buildReport, type CardInfo } from "@/lib/seller-hub/tariffs/usage";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";

/** Тариф и использование: только штуки, без наших расходов в рублях. */
export async function GET(request: NextRequest) {
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const userId = auth.user.id;
  const nowMs = Date.now();
  const db = createServerClient();
  // Неполный расход хуже отсутствия цифры: если что-то не прочиталось, честно говорим об этом.
  const unread = () => NextResponse.json({ ok: false, error: "Расход пока не прочитался. Обновите через минуту." }, { status: 503 });

  const plan = await ensureTariff(db, userId);
  if (!plan) return unread();

  const [counters, rows, snapshot, wallet, replies, billing] = await Promise.all([
    readCounters(db, userId, [...new Set([periodKey(plan, nowMs), monthKey(nowMs), dayKey(nowMs), creditGrant(plan, nowMs).period])]),
    monthUsageRows(db, userId, nowMs, plan.cycle),
    db.from("seller_hub_snapshots").select("total:payload->totalCount").eq("user_id", userId).eq("marketplace_id", "wildberries").eq("source", "base").maybeSingle(),
    db.from("user_subscriptions").select("plan_volume, expires_at").eq("user_id", userId).eq("plan_type", "credits").maybeSingle(),
    fetchAutoReplySubscriptionInfo(db, userId).catch(() => null),
    db.from("auto_reply_billing").select("payment_method_id").eq("user_id", userId).maybeSingle(),
  ]);
  if (!counters || !rows) return unread();

  const total = (snapshot.data as { total?: unknown } | null)?.total;
  const report = buildReport({
    plan,
    counters,
    agentRub: chatRub(rows),
    rows,
    products: typeof total === "number" ? total : null,
    boughtCredits: wallet.error ? null : walletBalance(wallet.data),
    pack: replies && replies.balance > 0 ? { left: replies.balance, welcome: replies.welcomeRemaining, paid: replies.paidRemaining, until: replies.paidRemaining > 0 ? (replies.periodEnd ?? null) : null } : null,
    nowMs,
  });
  // Не прочиталось: карту не называем отсутствующей, а честно не показываем.
  const card: CardInfo | null =
    billing.error || !replies
      ? null
      : { hasSavedCard: replies.hasSavedCard, autoRenew: replies.autoRenew, last4: replies.cardLast4 ?? null, brand: replies.cardBrand ?? null, nextRenewAt: replies.nextRenewAt ?? null, monthlyPriceRub: replies.monthlyPriceRub };
  // Для инструмента бренда: сколько попыток логотипа осталось внутри открытого сейчас бренда.
  const asked = request.nextUrl.searchParams.get("brand");
  let brand: { logoLeft: number; started: boolean } | null = null;
  if (asked) {
    const used = await readCounters(db, userId, [brandPeriod(brandCreationId(asked, nowMs))]);
    if (used) brand = { logoLeft: Math.max(0, BRAND_LOGO_TRIES - ([...used].find(([key]) => key.startsWith("brand-logo:"))?.[1] ?? 0)), started: [...used.values()].some((v) => v > 0) };
  }
  const row = await readTariffRow(db, userId);
  const trial = row && effectiveTariff(row, nowMs)?.state === "trial" ? trialInfo(row, nowMs) : null;
  return NextResponse.json({ ok: true, report: trial ? { ...report, trial } : report, card, brand });
}
