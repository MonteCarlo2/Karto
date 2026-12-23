import { NextRequest, NextResponse } from "next/server";
import { processPayment } from "@/lib/payments/process";
import { processRefund } from "@/lib/payments/refund";
import { createServerClient } from "@/lib/supabase/server";

/**
 * GET: проверка в браузере.
 * POST: уведомление ЮKassa. Из присланного берём только номер платежа, всё остальное спрашиваем у ЮKassa сами,
 * поэтому поддельное уведомление ничего не начислит. Ответ не 200 заставляет ЮKassa прислать уведомление ещё раз.
 */
export async function GET() {
  return new NextResponse("Webhook ЮKassa. Только POST.", {
    status: 200,
    headers: { "Content-Type": "text/plain; charset=utf-8" },
  });
}

export async function POST(request: NextRequest) {
  const body = (await request.json().catch(() => null)) as { event?: string; object?: { id?: unknown; payment_id?: unknown } } | null;
  if (!body) return new NextResponse("Bad request", { status: 400 });
  const event = String(body.event ?? "");
  // В уведомлении о возврате номер самого платежа лежит в payment_id, а id — это номер возврата.
  const refund = event === "refund.succeeded";
  const raw = refund ? body.object?.payment_id : body.object?.id;
  const id = typeof raw === "string" ? raw : "";
  if (!id || (!refund && event !== "payment.succeeded" && event !== "payment.waiting_for_capture")) return new NextResponse(null, { status: 200 });

  try {
    const result = refund ? await processRefund(createServerClient(), id) : await processPayment(createServerClient(), id);
    console.log("[PAYMENT WEBHOOK]", id, result.status);
    return new NextResponse(null, { status: result.status === "retry" ? 500 : 200 });
  } catch (error) {
    console.error("[PAYMENT WEBHOOK]", error);
    return new NextResponse(null, { status: 500 });
  }
}
