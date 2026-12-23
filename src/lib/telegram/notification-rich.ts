import { telegramSendRich, type InlineKeyboardButton } from "./bot-api";
import { sendHtmlSafe } from "./send-safe";

// Only for escaped output from telegramBlock. Do not interpolate raw product titles.
export function notificationRichHtml(html: string) {
  if (html.endsWith("Открыть в KARTO</a>")) return null;
  const [first, ...rest] = html.split("\n\n");
  const heading = /^([^<]*)<b>(.*?)<\/b>$/u.exec(first ?? "");
  if (!heading) return null;
  const paragraph = (s: string) => "<p>" + s.replaceAll("\n", "<br>") + "</p>";
  const blocks = rest.map((s, index) => {
    const q = /^<blockquote>([\s\S]+)<\/blockquote>$/.exec(s);
    // Telegram Web collapses margins above a quote. Preserve a line after the product.
    if (/^<b>[^<]+<\/b>$/.test(s) && rest[index + 1]?.startsWith("<blockquote><b>")) {
      return paragraph(s + "\n\u00a0");
    }
    return q ? "<blockquote>" + q[1]!.replaceAll("\n", "<br>") + "</blockquote>" : paragraph(s);
  });
  return "<h3>" + heading[1] + heading[2] + "</h3>" + blocks.join("");
}

export function notificationLayout(html: string, keyboard: InlineKeyboardButton[][]) {
  // Rich messages reserve a separate metadata row in Telegram Web.
  // Native HTML lets the time sit alongside the final link.
  return { html: html.trimEnd(), keyboard };
}

export async function sendNotification(chatId: number, source: string, buttons: InlineKeyboardButton[][],
  rich = telegramSendRich, standard = sendHtmlSafe) {
  const { html, keyboard } = notificationLayout(source, buttons);
  const message = notificationRichHtml(html);
  if (message) {
    try {
      const sent = await rich(chatId, message, keyboard);
      return { messageId: sent.message_id, plain: false, rich: true };
    } catch (error) {
      // An uncertain network result must not cause a second send.
      if (!(error instanceof Error && /^(?:Bad Request:|Not Found$|Method not found$)/i.test(error.message))) throw error;
    }
  }
  return { ...await standard({ chatId, html, ...(keyboard.length ? { replyMarkup: { inline_keyboard: keyboard } } : {}) }), rich: false };
}
