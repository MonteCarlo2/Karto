import type { SupabaseClient } from "@supabase/supabase-js";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import type { AgentAction } from "@/lib/seller-hub/ads-agent-engine";
import { isSandboxOn } from "@/lib/seller-hub/sandbox";
import { assistantAllowed } from "@/lib/telegram/access";
import { actionCardHtml, cardCtx } from "@/lib/telegram/action-cards";
import { confirmKeyboard, newShortId, undoKeyboard } from "@/lib/telegram/actions";
import { bold, clip, escapeHtml, italic, link, quote } from "@/lib/telegram/format";
import { sendHtmlSafe } from "@/lib/telegram/send-safe";
import { fetchTelegramLinkByUserId } from "@/lib/telegram/telegram-db";
import { appBaseUrl } from "@/lib/seller-hub/notify/compose";

/**
 * Шаги планов в Telegram. Два сообщения: «агент сделал» (с кнопкой отмены) и «можно выполнить?» (с кнопкой «Да, выполни»).
 * Кнопки разбирает тот же сервер, что их отправил, поэтому с компьютера разработчика сообщения не уходят.
 */

const PENDING = "seller_hub_tg_pending_actions";
const ASK_TTL_MS = 3 * 86_400_000;
const MAX_ASKS_PER_PASS = 5;

export const planTelegramEnabled = () => process.env.NODE_ENV === "production" || process.env.SELLER_HUB_PLAN_TG === "1";

async function chatOf(db: SupabaseClient, userId: string): Promise<number | null> {
  if (!planTelegramEnabled() || !assistantAllowed(userId)) return null;
  const row = await fetchTelegramLinkByUserId(db, userId);
  return row && row.notify_enabled !== false ? row.chat_id : null;
}

export async function notifyPlanStepDone(db: SupabaseClient, userId: string, done: { findingId: string; stepIndex: number; title: string; lines: string[]; canUndo: boolean }): Promise<void> {
  const chatId = await chatOf(db, userId);
  if (!chatId) return;
  const html = [`✅ ${bold("Агент сделал шаг плана")}`, bold(clip(done.title, 160)), done.lines.length ? quote(done.lines.slice(0, 10).map((l) => escapeHtml(clip(l, 160))).join("\n")) : "", done.canUndo ? italic("Если не нужно, нажмите «Отменить действие».") : "", `👉 ${link("Открыть в KARTO", `${appBaseUrl()}/studio/seller-hub`)}`].filter(Boolean).join("\n\n");
  if (!done.canUndo) {
    await sendHtmlSafe({ chatId, html });
    return;
  }
  const short = newShortId();
  const undo = { type: "plan_undo", findingId: done.findingId, stepIndex: done.stepIndex };
  const { error } = await db.from(PENDING).insert({ short_id: short, user_id: userId, chat_id: chatId, action: undo, undo, status: "done", summary: html, expires_at: new Date(Date.now() + ASK_TTL_MS).toISOString() });
  const sent = await sendHtmlSafe({ chatId, html, ...(error ? {} : { replyMarkup: undoKeyboard(short) }) });
  if (!error && sent.messageId) await db.from(PENDING).update({ message_id: sent.messageId }).eq("short_id", short);
}

/** По каждому ждущему шагу принятого плана присылает один вопрос. Повторно про то же предложение не спрашивает. */
export async function askPlanStepsInTelegram(db: SupabaseClient, userId: string, snapshot: SellerCatalogSnapshot | null, nowMs: number): Promise<number> {
  const chatId = await chatOf(db, userId);
  if (!chatId) return 0;
  const { data: open } = await db.from("seller_hub_agent_proposals").select("id, action, facts, meta").eq("user_id", userId).eq("marketplace_id", "wildberries").eq("status", "open").is("resolution_note", null);
  const steps = ((open ?? []) as Array<{ id: string; action: AgentAction; facts: unknown; meta: { strategy?: { findingId?: string; stepIndex?: number }; docsRisk?: boolean } | null }>).filter((p) => p.meta?.strategy?.findingId);
  if (steps.length === 0) return 0;
  const { data: plans } = await db.from("seller_hub_ai_findings").select("id, title, autopilot, owner_accepted, strategy_state").eq("user_id", userId).in("id", [...new Set(steps.map((p) => p.meta!.strategy!.findingId!))]);
  const planById = new Map((plans ?? []).map((p) => [String(p.id), p]));
  const sandbox = await isSandboxOn(db, userId);
  let asked = 0;
  for (const p of steps) {
    if (asked >= MAX_ASKS_PER_PASS) break;
    const ref = p.meta!.strategy!;
    const plan = planById.get(ref.findingId!);
    const state = (plan?.strategy_state ?? null) as { status?: string; pausedAt?: string; autoAllAt?: string } | null;
    if (!plan || plan.owner_accepted !== true || state?.status !== "running" || state.pausedAt || (plan.autopilot === true && state.autoAllAt && (!p.meta?.docsRisk || (state as { docsRiskOk?: boolean }).docsRiskOk))) continue;
    const { count } = await db.from(PENDING).select("short_id", { count: "exact", head: true }).eq("user_id", userId).eq("action->>proposalId", p.id);
    if ((count ?? 0) > 0) continue;
    const action = { type: "plan_step" as const, proposalId: p.id, action: p.action, undoRef: { findingId: ref.findingId!, stepIndex: ref.stepIndex! } };
    const html = actionCardHtml(action, cardCtx(snapshot), { sandbox, why: `План «${String(plan.title)}»` });
    const short = newShortId();
    const { error } = await db.from(PENDING).insert({ short_id: short, user_id: userId, chat_id: chatId, action, summary: html, expires_at: new Date(nowMs + ASK_TTL_MS).toISOString() });
    if (error) continue;
    const sent = await sendHtmlSafe({ chatId, html, replyMarkup: confirmKeyboard(short, "✅ Да, выполни") });
    if (sent.messageId) await db.from(PENDING).update({ message_id: sent.messageId }).eq("short_id", short);
    asked += 1;
  }
  return asked;
}
