import type { SupabaseClient } from "@supabase/supabase-js";
import { isSmtpConfigured, sendHtmlEmailSmtp } from "@/lib/email/smtp";
import { sendHtmlSafe } from "@/lib/telegram/send-safe";
import { fetchTelegramLinkByUserId } from "@/lib/telegram/telegram-db";

/**
 * Сообщения о деньгах. Письмо на почту уходит всегда, в Telegram — вдобавок, если он подключён:
 * о списании человек должен узнать в любом случае.
 */

export type Notice = {
  subject: string;
  /** Абзацы простым текстом. */
  lines: string[];
  /** Кнопка под сообщением в Telegram. */
  button?: { text: string; callback_data: string };
};

export type NotifyDeps = {
  telegram?: typeof sendHtmlSafe;
  email?: typeof sendHtmlEmailSmtp;
  emailReady?: () => boolean;
};

const escapeHtml = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export const billingUrl = () => `${(process.env.NEXT_PUBLIC_APP_URL || "https://karto.pro").replace(/\/$/, "")}/studio/seller-hub?account=billing`;

export function noticeEmail(notice: Notice, url = billingUrl()): string {
  const text = notice.lines.map((line) => `<p style="margin:0 0 14px;font-size:15px;line-height:23px;color:#0D120F">${escapeHtml(line)}</p>`).join("");
  return `<!doctype html><html lang="ru"><body style="margin:0;padding:24px;background:#ffffff;font-family:-apple-system,Segoe UI,Roboto,Arial,sans-serif"><div style="max-width:520px;margin:0 auto"><p style="margin:0 0 20px;font-size:22px;font-weight:700;color:#0D120F">KARTO</p><h1 style="margin:0 0 18px;font-size:19px;line-height:26px;color:#0D120F">${escapeHtml(notice.subject)}</h1>${text}<p style="margin:22px 0"><a href="${escapeHtml(url)}" style="display:inline-block;padding:13px 22px;border-radius:999px;background:#B6FF45;color:#0D120F;font-size:15px;font-weight:700;text-decoration:none">Тариф и оплата</a></p><p style="margin:24px 0 0;font-size:12.5px;line-height:18px;color:#7A837D">Это письмо о вашей оплате в KARTO, а не рассылка.</p></div></body></html>`;
}

/** Сбой одного канала не мешает другому и никогда не ломает списание или начисление. */
export async function notifyUser(db: SupabaseClient, userId: string, notice: Notice, deps: NotifyDeps = {}): Promise<{ telegram: boolean; email: boolean }> {
  const telegram = async () => {
    const link = await fetchTelegramLinkByUserId(db, userId);
    if (!link?.chat_id) return false;
    await (deps.telegram ?? sendHtmlSafe)({ chatId: link.chat_id, html: notice.lines.map(escapeHtml).join("\n\n"), ...(notice.button ? { replyMarkup: { inline_keyboard: [[notice.button]] } } : {}) });
    return true;
  };
  const email = async () => {
    if (!(deps.emailReady ?? isSmtpConfigured)()) return false;
    const { data } = await db.auth.admin.getUserById(userId);
    const to = data.user?.email;
    if (!to) return false;
    return (await (deps.email ?? sendHtmlEmailSmtp)({ to, subject: notice.subject, html: noticeEmail(notice) })).ok;
  };
  const safe = (name: string, run: () => Promise<boolean>) =>
    run().catch((e) => {
      console.warn(`[billing] ${name}:`, e instanceof Error ? e.message : e);
      return false;
    });
  const [a, b] = await Promise.all([safe("telegram", telegram), safe("письмо", email)]);
  return { telegram: a, email: b };
}
