import type { SupabaseClient } from "@supabase/supabase-js";
import { telegramAnswerCallbackQuery, telegramSendMessage } from "./bot-api";
import {
  clearTelegramSession,
  consumeLinkToken,
  fetchReviewMessageByShortId,
  fetchTelegramLinkByTelegramUserId,
  findAuthUserIdByEmail,
  generateSixDigitCode,
  getTelegramSession,
  markLinkTokenUsed,
  saveTelegramVerifyCode,
  setTelegramSession,
  updateTelegramReviewMessageIds,
  verifyTelegramEmailCode,
} from "./telegram-db";
import { sendTelegramLinkVerificationEmail } from "@/lib/send-telegram-link-email";
import { completeTelegramLink } from "./link-flow";
import { TELEGRAM_WELCOME_GUEST } from "./bot-profile";
import { handleAssistantMessage } from "./assistant";
import { handleActionCallback, handleAskCallback } from "./actions";
import { CANCEL_TRIAL_BUTTON, handleTrialCancel } from "@/lib/seller-hub/tariffs/billing-server";
import { handleDepositSumStep, handleQuickCallback, quickDepsFor } from "./quick-commands";
import { handleVoiceMessage } from "./voice";
import { ASSISTANT_CLOSED_HTML, assistantAllowed } from "./access";
import { confirmSemiReviewReply } from "./semi-confirm-server";
import { regenerateTelegramReviewDraft } from "./regenerate-server";
import { applyTelegramEditedDraft } from "./edit-draft-server";
import { deleteTelegramReviewCard, sendTelegramReviewCard } from "./send-review-card";
import { strictIntent } from "./assistant-text";
import type { InboxReviewItem } from "@/lib/auto-replies/inbox-demo-data";
import type { AutoRepliesMarketplaceId } from "@/lib/auto-replies/types";

type TgUser = { id: number; username?: string; first_name?: string };
type TgChat = { id: number };
type TgMessage = { message_id: number; text?: string; chat: TgChat; from?: TgUser; voice?: { file_id: string; duration?: number }; audio?: { file_id: string; duration?: number } };
type TgCallback = {
  id: string;
  data?: string;
  message?: TgMessage;
  from: TgUser;
};

type TgUpdate = {
  message?: TgMessage;
  callback_query?: TgCallback;
};

async function loadInboxItem(
  supabase: SupabaseClient,
  userId: string,
  shopId: string,
  marketplaceId: string,
  reviewId: string
): Promise<InboxReviewItem | null> {
  const { data } = await supabase
    .from("auto_reply_inbox_snapshots")
    .select("items_json")
    .eq("user_id", userId)
    .eq("shop_id", shopId)
    .eq("marketplace_id", marketplaceId)
    .maybeSingle();

  const items = (data?.items_json as InboxReviewItem[] | null) ?? [];
  return items.find((i) => i.id === reviewId) ?? null;
}

async function handleStartLink(
  supabase: SupabaseClient,
  token: string,
  from: TgUser,
  chat: TgChat
): Promise<void> {
  const trimmed = token.trim();
  try {
    const consumed = await consumeLinkToken(supabase, trimmed);
    if (!consumed) {
      console.warn("[telegram] link token invalid", { prefix: trimmed.slice(0, 8) });
      await telegramSendMessage({
        chatId: chat.id,
        text: "Ссылка устарела или уже использована. Нажмите «Подключить Telegram» в кабинете KARTO ещё раз.",
      });
      return;
    }

    await completeTelegramLink(supabase, {
      userId: consumed.userId,
      from,
      chat,
      fromCabinetLink: true,
      shopId: consumed.shopId,
      marketplaceId: consumed.marketplaceId,
    });
    await markLinkTokenUsed(supabase, trimmed);
  } catch (e) {
    console.error("[telegram] handleStartLink failed", e);
    await telegramSendMessage({
      chatId: chat.id,
      text: "Не удалось привязать аккаунт. Проверьте, что миграции Telegram в Supabase применены, и попробуйте снова из кабинета KARTO.",
    });
  }
}

async function handleEmailStep(
  supabase: SupabaseClient,
  text: string,
  from: TgUser,
  chat: TgChat
): Promise<void> {
  const email = text.trim().toLowerCase();
  if (!email.includes("@") || email.length < 5) {
    await telegramSendMessage({
      chatId: chat.id,
      text: "Введите корректный email, с которым вы регистрировались в KARTO.",
    });
    return;
  }

  const user = await findAuthUserIdByEmail(supabase, email);
  if (!user) {
    await telegramSendMessage({
      chatId: chat.id,
      text: "Аккаунт с таким email не найден. Проверьте адрес или зарегистрируйтесь на karto.pro",
    });
    return;
  }

  const code = generateSixDigitCode();
  await saveTelegramVerifyCode(supabase, {
    email,
    code,
    telegramUserId: from.id,
    chatId: chat.id,
  });

  const sent = await sendTelegramLinkVerificationEmail({ to: email, code });
  await setTelegramSession(supabase, {
    telegramUserId: from.id,
    chatId: chat.id,
    state: "awaiting_code",
    payload: { email },
  });

  if (!sent.ok) {
    await telegramSendMessage({
      chatId: chat.id,
      text: `Не удалось отправить код на почту${sent.error ? `: ${sent.error}` : ""}. Попробуйте привязку по ссылке из личного кабинета.`,
    });
    return;
  }

  await telegramSendMessage({
    chatId: chat.id,
    text: `Код отправлен на <b>${email}</b>. Введите 6 цифр из письма.`,
  });
}

async function handleCodeStep(
  supabase: SupabaseClient,
  text: string,
  from: TgUser,
  chat: TgChat,
  email: string
): Promise<void> {
  const code = text.replace(/\D/g, "");
  if (code.length !== 6) {
    await telegramSendMessage({ chatId: chat.id, text: "Введите 6-значный код из письма." });
    return;
  }

  const ok = await verifyTelegramEmailCode(supabase, {
    email,
    code,
    telegramUserId: from.id,
  });

  if (!ok) {
    await telegramSendMessage({
      chatId: chat.id,
      text: "Неверный или устаревший код. Запросите новый: напишите /link",
    });
    return;
  }

  const user = await findAuthUserIdByEmail(supabase, email);
  if (!user) {
    await telegramSendMessage({ chatId: chat.id, text: "Аккаунт не найден." });
    return;
  }

  await completeTelegramLink(supabase, { userId: user.id, from, chat });
}

async function handleEditTextStep(
  supabase: SupabaseClient,
  text: string,
  from: TgUser,
  chat: TgChat,
  payload: Record<string, unknown>
): Promise<void> {
  const messageRowId = String(payload.messageRowId ?? "");
  const promptMessageId = Number(payload.promptMessageId ?? 0);

  const { data: fullRow } = await supabase
    .from("auto_reply_telegram_review_messages")
    .select("*")
    .eq("id", messageRowId)
    .maybeSingle();

  if (!fullRow || fullRow.status !== "pending") {
    await clearTelegramSession(supabase, from.id);
    await telegramSendMessage({ chatId: chat.id, text: "Этот отзыв уже обработан." });
    return;
  }

  const reply = text.trim();
  if (reply.length < 2) {
    await telegramSendMessage({ chatId: chat.id, text: "Текст ответа слишком короткий (минимум 2 символа)." });
    return;
  }

  const item = await loadInboxItem(
    supabase,
    fullRow.user_id,
    fullRow.shop_id,
    fullRow.marketplace_id,
    fullRow.review_id
  );
  if (!item) {
    await clearTelegramSession(supabase, from.id);
    await telegramSendMessage({ chatId: chat.id, text: "Отзыв не найден в ленте. Обновите inbox на сайте." });
    return;
  }

  await clearTelegramSession(supabase, from.id);

  const result = await applyTelegramEditedDraft(supabase, {
    userId: fullRow.user_id,
    shopId: fullRow.shop_id,
    marketplaceId: fullRow.marketplace_id as AutoRepliesMarketplaceId,
    reviewId: fullRow.review_id,
    messageRowId: fullRow.id,
    chatId: chat.id,
    replyDraft: reply,
    item,
  });

  if (promptMessageId > 0) {
    try {
      const { telegramDeleteMessage } = await import("./bot-api");
      await telegramDeleteMessage({ chatId: chat.id, messageId: promptMessageId });
    } catch {
      // non-fatal
    }
  }

  if (!result.ok) {
    await telegramSendMessage({
      chatId: chat.id,
      text: `❌ ${result.error ?? "Не удалось сохранить черновик"}`,
    });
  }
}

/** Редактирование отменено: карточка отзыва с прежним черновиком возвращается в чат. */
async function restoreEditedReviewCard(supabase: SupabaseClient, chat: TgChat, payload: Record<string, unknown>): Promise<void> {
  const messageRowId = String(payload.messageRowId ?? "");
  const { data: row } = await supabase.from("auto_reply_telegram_review_messages").select("*").eq("id", messageRowId).maybeSingle();
  if (!row || row.status !== "pending") return;
  const item = await loadInboxItem(supabase, row.user_id, row.shop_id, row.marketplace_id, row.review_id);
  if (!item) return;
  const promptMessageId = Number(payload.promptMessageId ?? 0);
  if (promptMessageId > 0) {
    const { telegramDeleteMessage } = await import("./bot-api");
    await telegramDeleteMessage({ chatId: chat.id, messageId: promptMessageId }).catch(() => undefined);
  }
  const msg = await sendTelegramReviewCard({ chatId: chat.id, item: { ...item, replyDraft: row.reply_draft }, messageRowId: row.id, status: "pending", footer: "↩️ Редактирование отменено, ответ без изменений" });
  await updateTelegramReviewMessageIds(supabase, { messageRowId: row.id, telegramMessageId: msg.message_id, hasPhoto: msg.has_photo, extraMessageIds: msg.extra_message_ids });
}

async function handleRegenHintStep(
  supabase: SupabaseClient,
  text: string,
  from: TgUser,
  chat: TgChat,
  payload: Record<string, unknown>
): Promise<void> {
  const messageRowId = String(payload.messageRowId ?? "");
  const { data: row } = await supabase
    .from("auto_reply_telegram_review_messages")
    .select("*")
    .eq("id", messageRowId)
    .maybeSingle();

  if (!row || row.status !== "pending") {
    await clearTelegramSession(supabase, from.id);
    await telegramSendMessage({ chatId: chat.id, text: "Этот отзыв уже обработан." });
    return;
  }

  const item = await loadInboxItem(
    supabase,
    row.user_id,
    row.shop_id,
    row.marketplace_id,
    row.review_id
  );
  if (!item) {
    await telegramSendMessage({ chatId: chat.id, text: "Отзыв не найден в ленте. Обновите inbox на сайте." });
    await clearTelegramSession(supabase, from.id);
    return;
  }

  const hint = text.trim() === "-" ? null : text.trim();
  const result = await regenerateTelegramReviewDraft(supabase, {
    userId: row.user_id,
    shopId: row.shop_id,
    marketplaceId: row.marketplace_id as AutoRepliesMarketplaceId,
    reviewId: row.review_id,
    messageRowId: row.id,
    chatId: row.chat_id,
    telegramMessageId: row.telegram_message_id,
    extraMessageIds: row.extra_message_ids ?? [],
    hasPhoto: Boolean(row.has_photo),
    revisionHint: hint,
    item,
  });

  await clearTelegramSession(supabase, from.id);

  if (!result.ok) {
    await telegramSendMessage({
      chatId: chat.id,
      text: result.error ?? "Не удалось перегенерировать ответ",
    });
    return;
  }

}

async function handleCallback(
  supabase: SupabaseClient,
  cb: TgCallback
): Promise<void> {
  const data = cb.data?.trim() ?? "";
  // Отмена пробы доступна всегда: это деньги человека.
  if (data === CANCEL_TRIAL_BUTTON) {
    await handleTrialCancel(supabase, cb).catch((e) => console.error("[telegram] отмена пробы:", e instanceof Error ? e.message : String(e)));
    return;
  }
  // Кнопки помощника (действия, вопрос агенту, быстрые команды) доступны только открытым аккаунтам.
  if (/^(ax|nq|qa):/.test(data)) {
    const owner = await fetchTelegramLinkByTelegramUserId(supabase, cb.from.id);
    if (!owner || !assistantAllowed(owner.user_id)) {
      await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Эта функция пока недоступна", showAlert: true }).catch(() => undefined);
      return;
    }
  }
  // Кнопки действий агента (цена, реклама): подтверждение, отмена, откат.
  if (data.startsWith("ax:")) {
    try {
      // Выполнение может идти до минуты: не держим опрос и webhook, ответ уходит в чат, когда готов.
      void handleActionCallback(supabase, cb).catch((e) => console.error("[telegram] кнопка действия:", e instanceof Error ? e.message : String(e)));
    } catch (e) {
      console.error("[telegram] кнопка действия:", e instanceof Error ? e.message : String(e));
      await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Не получилось. Попробуйте ещё раз", showAlert: true }).catch(() => undefined);
    }
    return;
  }
  // Выбор кампании, суммы или товара для быстрой команды.
  if (data.startsWith("qa:")) {
    void handleQuickCallback(supabase, cb, quickDepsFor(supabase)).catch(async (e) => {
      console.error("[telegram] быстрая кнопка:", e instanceof Error ? e.message : String(e));
      await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Не получилось. Попробуйте ещё раз", showAlert: true }).catch(() => undefined);
    });
    return;
  }
  // Кнопка «Спросить агента» под уведомлением.
  if (/^n[qplbd]:/.test(data)) {
    void handleAskCallback(supabase, cb, (link, text, scope) => handleAssistantMessage(supabase, link, text, scope)).catch((e) => console.error("[telegram] кнопка «Спросить агента»:", e instanceof Error ? e.message : String(e)));
    return;
  }
  const [action, shortId] = data.split(":");
  if (!action || !shortId) {
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Неизвестная команда" });
    return;
  }

  const row = await fetchReviewMessageByShortId(supabase, shortId, cb.from.id);
  if (!row) {
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Отзыв не найден или уже обработан" });
    return;
  }

  if (row.status !== "pending") {
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Отзыв уже обработан" });
    return;
  }

  const link = await fetchTelegramLinkByTelegramUserId(supabase, cb.from.id);
  if (!link || link.user_id !== row.user_id) {
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Нет доступа" });
    return;
  }

  if (action === "edt") {
    const draft = row.reply_draft?.trim() ?? "";
    if (draft.length < 2) {
      await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Черновик пуст" });
      return;
    }

    const chatId = cb.message?.chat.id ?? row.chat_id;

    try {
      await deleteTelegramReviewCard({
        chatId,
        messageId: row.telegram_message_id,
        extraMessageIds: row.extra_message_ids ?? [],
      });
    } catch (e) {
      console.warn("[telegram] delete card before edit failed", e);
    }

    await setTelegramSession(supabase, {
      telegramUserId: cb.from.id,
      chatId,
      state: "awaiting_edit_text",
      payload: { messageRowId: row.id },
    });
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id });
    const prompt = await telegramSendMessage({
      chatId,
      text: draft,
      parseMode: null,
      replyMarkup: {
        force_reply: true,
        selective: true,
        input_field_placeholder: "Отредактируйте ответ и отправьте",
      },
    });
    await setTelegramSession(supabase, {
      telegramUserId: cb.from.id,
      chatId,
      state: "awaiting_edit_text",
      payload: { messageRowId: row.id, promptMessageId: prompt.message_id },
    });
    await telegramSendMessage({
      chatId,
      text: "✏️ <b>Редактирование ответа</b>\n\nИзмените текст выше и отправьте его одним сообщением: я покажу карточку на подтверждение.\n\n<i>Передумали? Напишите «отмена», и всё останется как было.</i>",
    });
    return;
  }

  if (action === "rgn") {
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Перегенерируем…" });
    const item = await loadInboxItem(
      supabase,
      row.user_id,
      row.shop_id,
      row.marketplace_id,
      row.review_id
    );
    if (!item) {
      await telegramSendMessage({
        chatId: row.chat_id,
        text: "Отзыв не найден в ленте. Обновите inbox на сайте.",
      });
      return;
    }

    const result = await regenerateTelegramReviewDraft(supabase, {
      userId: row.user_id,
      shopId: row.shop_id,
      marketplaceId: row.marketplace_id as AutoRepliesMarketplaceId,
      reviewId: row.review_id,
      messageRowId: row.id,
      chatId: row.chat_id,
      telegramMessageId: row.telegram_message_id,
      extraMessageIds: row.extra_message_ids ?? [],
      hasPhoto: Boolean(row.has_photo),
      revisionHint: null,
      item,
    });

    if (!result.ok) {
      await telegramSendMessage({
        chatId: row.chat_id,
        text: result.error ?? "Не удалось перегенерировать ответ",
      });
    }
    return;
  }

  if (action === "cfm") {
    await telegramAnswerCallbackQuery({ callbackQueryId: cb.id, text: "Отправляем…" });
    const result = await confirmSemiReviewReply(supabase, {
      userId: row.user_id,
      shopId: row.shop_id,
      marketplaceId: row.marketplace_id as AutoRepliesMarketplaceId,
      reviewId: row.review_id,
      replyText: row.reply_draft,
      source: "telegram",
    });

    if (!result.ok) {
      await telegramSendMessage({
        chatId: row.chat_id,
        text: `❌ ${result.error ?? "Не удалось отправить"}`,
      });
    }
    return;
  }

  await telegramAnswerCallbackQuery({ callbackQueryId: cb.id });
}

async function handleMessage(
  supabase: SupabaseClient,
  message: TgMessage
): Promise<void> {
  const from = message.from;
  if (!from) return;

  const text = message.text?.trim() ?? "";
  const chat = message.chat;

  if (text.startsWith("/start")) {
    const parts = text.split(/\s+/);
    const arg = parts[1]?.trim();
    if (arg?.startsWith("link_")) {
      await handleStartLink(supabase, arg.slice(5), from, chat);
      return;
    }

    const linked = await fetchTelegramLinkByTelegramUserId(supabase, from.id);
    if (linked) {
      await completeTelegramLink(supabase, {
        userId: linked.user_id,
        from,
        chat,
        wasRelink: linked.chat_id !== chat.id,
      });
      return;
    }

    await telegramSendMessage({
      chatId: chat.id,
      text: TELEGRAM_WELCOME_GUEST,
    });
    return;
  }

  if (text === "/link") {
    await setTelegramSession(supabase, {
      telegramUserId: from.id,
      chatId: chat.id,
      state: "awaiting_email",
      payload: {},
    });
    await telegramSendMessage({
      chatId: chat.id,
      text: "Введите email, с которым вы зарегистрированы в KARTO:",
    });
    return;
  }

  let session = await getTelegramSession(supabase, from.id);
  // Редактирование ответа на отзыв: «отмена» или любая команда меню выходит из него и возвращает карточку отзыва, иначе следующее сообщение стало бы текстом ответа.
  const cancelWord = /^(отмена|отменить|назад|не надо|стоп)$/i.test(text);
  if (session?.state === "awaiting_edit_text" && (cancelWord || strictIntent(text) !== null)) {
    await restoreEditedReviewCard(supabase, chat, session.payload).catch((e) => console.error("[telegram] карточка отзыва не вернулась:", e instanceof Error ? e.message : String(e)));
    await clearTelegramSession(supabase, from.id);
    if (cancelWord) return;
    session = null;
  }
  if (session?.state === "awaiting_email") {
    await handleEmailStep(supabase, text, from, chat);
    return;
  }
  if (session?.state === "awaiting_code") {
    const email = String(session.payload.email ?? "");
    await handleCodeStep(supabase, text, from, chat, email);
    return;
  }
  if (session?.state === "awaiting_edit_text") {
    await handleEditTextStep(supabase, text, from, chat, session.payload);
    return;
  }
  if (session?.state === "awaiting_regen_hint") {
    await handleRegenHintStep(supabase, text, from, chat, session.payload);
    return;
  }
  if (session?.state === "awaiting_deposit_sum") {
    const owner = await fetchTelegramLinkByTelegramUserId(supabase, from.id);
    if (owner && owner.chat_id === chat.id) {
      // Команды меню и новые просьбы выходят из ожидания суммы, остальное считается суммой.
      const looksLikeSum = /^[\d\s.,]+(тыс\S*|к)?\s*(₽|руб\S*|р)?$|^(отмена|отменить|стоп|назад)$/i.test(text.trim()) || /^\d/.test(text.trim());
      if (looksLikeSum) {
        void handleDepositSumStep(text, session.payload, { userId: owner.user_id, chatId: chat.id, telegramUserId: from.id }, quickDepsFor(supabase)).catch((e) => console.error("[telegram] своя сумма:", e instanceof Error ? e.message : String(e)));
        return;
      }
      await clearTelegramSession(supabase, from.id);
    }
  }

  const linked = await fetchTelegramLinkByTelegramUserId(supabase, from.id);
  if (!linked) {
    await telegramSendMessage({
      chatId: chat.id,
      text: "Сначала подключите аккаунт: ссылка из кабинета KARTO или /link",
    });
    return;
  }
  // Помощник отвечает только в личном чате, который привязан к аккаунту.
  if (linked.chat_id !== chat.id) return;
  if (!assistantAllowed(linked.user_id)) {
    await telegramSendMessage({ chatId: chat.id, text: ASSISTANT_CLOSED_HTML });
    return;
  }
  // Ответ агента может занять до минуты: webhook отвечает Telegram сразу, а ответ уходит в чат, когда будет готов.
  // Так Telegram не считает запрос зависшим и не шлёт его повторно, а другие сообщения не ждут в очереди.
  void handleAssistantMessage(supabase, { user_id: linked.user_id, chat_id: linked.chat_id, telegram_user_id: linked.telegram_user_id }, text).catch((e) => console.error("[telegram] помощник:", e));
}

export async function handleTelegramWebhookUpdate(
  supabase: SupabaseClient,
  update: TgUpdate
): Promise<void> {
  if (update.callback_query) {
    await handleCallback(supabase, update.callback_query);
    return;
  }
  if (update.message?.text) {
    await handleMessage(supabase, update.message);
    return;
  }
  // Голосовое сообщение: распознаём и отвечаем как на текст. Долгая работа не держит опрос и webhook.
  if (update.message && (update.message.voice || update.message.audio)) {
    void handleVoiceMessage(supabase, update.message).catch((e) => console.error("[telegram] голосовое:", e instanceof Error ? e.message : String(e)));
  }
}
