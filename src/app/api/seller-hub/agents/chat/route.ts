import { listOrders } from "@/lib/seller-hub/orders/repository";
import { orderSummary, scheduleText } from "@/lib/seller-hub/orders/types";
import { supabaseCacheStore } from "@/lib/seller-hub/data-cache";
import { buildStockAnalytics } from "@/lib/seller-hub/stock-analytics";
import { NextRequest, NextResponse } from "next/server";
import { requireSellerHubUser } from "@/lib/seller-hub/access";
import { listChats, loadChat, runChatTurn } from "@/lib/seller-hub/agent/chat-run";
import { buildChatInput } from "@/lib/seller-hub/agent/chat-input";
import { composeSnapshot } from "@/lib/seller-hub/sync/derive";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import { listSellerHubTasks } from "@/lib/seller-hub/task-engine/repository";
import { createServerClient } from "@/lib/supabase/server";

export const dynamic = "force-dynamic";
export const maxDuration = 180;

const MARKETPLACE = "wildberries";

/** Диалоги «поставить задачу ИИ»: список или один диалог. Только чтение из нашей базы. */
export async function GET(request: NextRequest) {
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  try {
    const db = createServerClient();
    const id = request.nextUrl.searchParams.get("id");
    if (!id) return NextResponse.json({ ok: true, chats: await listChats(db, auth.user.id) });
    const chat = await loadChat(db, auth.user.id, id);
    if (!chat) return NextResponse.json({ ok: false, error: "Диалог не найден" }, { status: 404 });
    return NextResponse.json({ ok: true, chat });
  } catch {
    return NextResponse.json({ ok: false, error: "Диалог не прочитался" }, { status: 502 });
  }
}

/** Новое сообщение владельца: ИИ задаёт уточняющие вопросы или составляет планы. Закрыть диалог: action close. */
async function handle(request: NextRequest, onPhase?: (phase: import("@/lib/seller-hub/agent/intent").WorkKind) => void) {
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ ok: false, error: auth.error }, { status: auth.status });
  const body = (await request.json().catch(() => null)) as { chatId?: unknown; message?: unknown; action?: unknown } | null;
  if (!body) return NextResponse.json({ ok: false, error: "Неверный запрос" }, { status: 400 });
  const db = createServerClient();
  const chatId = typeof body.chatId === "string" ? body.chatId : null;
  if (body.action === "clear-history") {
    const { error } = await db.from("seller_hub_ai_chats")
      .update({ state: "closed", updated_at: new Date().toISOString() })
      .eq("user_id", auth.user.id)
      .eq("marketplace_id", MARKETPLACE)
      .eq("channel", "web")
      .neq("state", "closed");
    if (error) return NextResponse.json({ ok: false, error: "Не удалось очистить историю" }, { status: 502 });
    return NextResponse.json({ ok: true });
  }
  if (body.action === "close" && chatId) {
    await db.from("seller_hub_ai_chats").update({ state: "closed", updated_at: new Date().toISOString() }).eq("id", chatId).eq("user_id", auth.user.id);
    // Планы закрытого диалога, которые владелец не принял, убираем из ленты: иначе пробные постановки копятся и мешают.
    await db.from("seller_hub_ai_findings").update({ status: "dismissed" }).eq("user_id", auth.user.id).eq("origin", "chat").eq("owner_accepted", false).like("fingerprint", `chat:${chatId}:%`);
    return NextResponse.json({ ok: true });
  }
  if (typeof body.message !== "string" || !body.message.trim()) return NextResponse.json({ ok: false, error: "Напишите задачу" }, { status: 400 });
  try {
    const prepared = await buildChatInput(db, auth.user.id);
    if (!prepared) return NextResponse.json({ ok: false, error: "Данные кабинета ещё не загружены" }, { status: 409 });
    const nowMs = Date.now();
    const result = await runChatTurn({ db, userId: auth.user.id, chatId, message: body.message, onPhase, ...prepared.input, nowMs });
    return NextResponse.json({ ok: true, chat: result.chat, planIds: result.planIds, limited: result.error === "limit" });
  } catch (error) {
    console.error("[seller-hub-agent] чат:", error instanceof Error ? error.message : String(error));
    return NextResponse.json({ ok: false, error: error instanceof Error ? error.message : "Не удалось обработать задачу" }, { status: 502 });
  }
}

/**
 * Обычный ответ JSON. С заголовком x-chat-stream: 1 ответ идёт построчно: сначала этапы работы ({"phase":"web"}), в конце результат ({"done":true,...}).
 * Так анимация на экране следует за тем, что сервер делает на самом деле.
 */
export async function POST(request: NextRequest) {
  if (request.headers.get("x-chat-stream") !== "1") return handle(request);
  const enc = new TextEncoder();
  const stream = new ReadableStream({
    async start(controller) {
      const emit = (o: unknown) => controller.enqueue(enc.encode(`${JSON.stringify(o)}\n`));
      try {
        const res = await handle(request, (phase) => emit({ phase }));
        emit({ done: true, status: res.status, body: await res.json() });
      } catch {
        emit({ done: true, status: 502, body: { ok: false, error: "Не удалось обработать задачу" } });
      }
      controller.close();
    },
  });
  return new Response(stream, { headers: { "Content-Type": "application/x-ndjson; charset=utf-8", "Cache-Control": "no-cache, no-transform" } });
}
