import { NextRequest, NextResponse } from "next/server";
import { processPayment } from "@/lib/payments/process";
import { createServerClient } from "@/lib/supabase/server";
import { isSupabaseNetworkError } from "@/lib/supabase/network-error";
import { yooConfigured } from "@/lib/yookassa";

const MESSAGES: Record<string, string> = {
  pending: "Платёж ещё не завершён",
  canceled: "Платёж отменён, деньги не списаны",
  foreign: "Чужой платёж",
  unknown: "Платёж не найден",
  trial_used: "Проба по этой карте или кабинету уже была. Рубль вернули.",
  retry: "Не удалось проверить платёж. Повторите через минуту.",
};

/**
 * POST: подтверждение по возврату с ЮKassa. Берёт payment_id из тела, cookie или pending_payment.
 */
export async function POST(request: NextRequest) {
  try {
    if (!yooConfigured()) return NextResponse.json({ success: false, error: "Оплата не настроена" }, { status: 500 });

    const token = request.headers.get("authorization")?.replace(/^Bearer\s+/i, "")?.trim();
    if (!token) return NextResponse.json({ success: false, error: "Войдите в аккаунт" }, { status: 401 });

    const db = createServerClient();
    const { data: { user }, error: authError } = await db.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ success: false, error: "Не авторизован" }, { status: 401 });

    const body = (await request.json().catch(() => null)) as { payment_id?: unknown } | null;
    let paymentId = typeof body?.payment_id === "string" ? body.payment_id.trim() : "";
    if (!paymentId) paymentId = request.headers.get("cookie")?.match(/karto_pending_payment_id=([^;]+)/)?.[1]?.trim() ?? "";
    if (!paymentId) {
      const { data: row } = await db.from("pending_payment").select("payment_id").eq("user_id", user.id).order("created_at", { ascending: false }).limit(1).maybeSingle();
      paymentId = (row as { payment_id?: string } | null)?.payment_id ?? "";
    }
    if (!paymentId) return NextResponse.json({ success: false, error: "Не найден идентификатор платежа. Обновите страницу или купите снова." });

    const result = await processPayment(db, paymentId, { expectedUserId: user.id });
    console.log("[PAYMENT CONFIRM]", paymentId.slice(0, 20), result.status);
    const success = result.status === "done" || result.status === "already";
    if (success || result.status === "canceled" || result.status === "trial_used") {
      await db.from("pending_payment").delete().eq("user_id", user.id).eq("payment_id", paymentId);
    }
    return NextResponse.json(success ? { success: true } : { success: false, status: result.status, error: MESSAGES[result.status] }, { headers: { "Cache-Control": "no-store" } });
  } catch (err) {
    if (isSupabaseNetworkError(err)) return NextResponse.json({ success: false, error: "Сервис временно недоступен" });
    console.error("[PAYMENT CONFIRM]", err);
    return NextResponse.json({ success: false, error: "Ошибка" }, { status: 500 });
  }
}
