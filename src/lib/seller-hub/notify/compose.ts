import { extractSummary } from "../news/analysis";
import { newsBrief, salesComparison } from "./brief";
import { bold, clip, escapeHtml, fmtInt, header, italic, link, paragraphs, quote } from "@/lib/telegram/format";
import type { SellerProductEvent } from "@/lib/seller-hub/event-engine/types";
import type { SellerTask } from "@/lib/seller-hub/task-engine/types";
import { taskDisplayTitle } from "@/lib/seller-hub/task-engine/story";
import type { NotifyCategory, NotifySeverity } from "./prefs";

/**
 * Уведомление в одном виде для всех источников (событие, срочная задача, результат агента, срок токена) и его оформление для Telegram.
 * Текст собирается только из экранированных частей: сообщение не ломается от символов в названиях и отзывах, теги всегда парные.
 */

export type NotifyItem = {
  /** Уникален в пределах пользователя: по нему отсекаются повторы. */
  dedupeKey: string;
  kind?: SellerProductEvent["kind"];
  category: NotifyCategory;
  severity: NotifySeverity;
  title: string;
  body: string;
  /** Подпись под заголовком: товар или название поручения. */
  subject?: string | null;
  at: string;
};

const SEV_ICON: Record<NotifySeverity, string> = { critical: "🔴", important: "🟠", info: "🔹" };
const CATEGORY_ICON: Record<NotifyCategory, string> = { event: "🔔", task: "📌", agent: "🤖", token: "🔑" };
const SEV_LABEL: Record<NotifySeverity, string> = { critical: "Срочно", important: "Важно", info: "К сведению" };
const CATEGORY_LABEL: Record<NotifyCategory, string> = { event: "Событие", task: "Срочная задача", agent: "Агент", token: "Токен Wildberries" };

export function appBaseUrl(): string {
  return (process.env.NEXT_PUBLIC_APP_URL?.trim() || "https://karto.pro").replace(/\/$/, "");
}

export function itemFromEvent(e: SellerProductEvent): NotifyItem {
  const subject = [e.productTitle?.trim() || e.vendorCode, e.nmId ? "арт. " + e.nmId : ""].filter(Boolean).join(" · ");
  return { kind: e.kind, dedupeKey: `event:${e.id}`, category: e.kind === "token_expiring" ? "token" : "event", severity: e.severity, title: e.title, body: e.detail, subject: subject || null, at: e.createdAt };
}

export function itemFromTask(t: SellerTask): NotifyItem {
  return { dedupeKey: `task:${t.id}:${t.createdAt}`, category: "task", severity: "critical", title: taskDisplayTitle(t), body: t.description || t.recommendation, subject: t.productTitle, at: t.createdAt };
}

export function itemFromRun(run: { id: string; orderTitle: string; status: "done" | "simulated" | "failed" | "reminder" | "skipped"; summary: string; at: string }): NotifyItem | null {
  if (run.status === "skipped") return null;
  const title = run.status === "reminder" ? `Напоминание: ${run.orderTitle}` : run.status === "failed" ? `Поручение не выполнено: ${run.orderTitle}` : run.status === "simulated" ? `Проверка поручения: ${run.orderTitle}` : `Поручение выполнено: ${run.orderTitle}`;
  return { dedupeKey: `run:${run.id}`, category: "agent", severity: run.status === "failed" ? "important" : "info", title, body: run.summary, subject: null, at: run.at };
}

export function itemFromPlanFinished(plan: { id: string; title: string; worked: boolean | null; resolvedAt: string }): NotifyItem {
  const verdict = plan.worked === true ? "План сработал" : plan.worked === false ? "План не дал результата" : "План завершён";
  return { dedupeKey: `plan:${plan.id}:${plan.resolvedAt}`, category: "agent", severity: "info", title: `${verdict}: ${plan.title}`, body: "Итог и цифры «было → стало» смотрите в разделе «Агенты».", subject: null, at: plan.resolvedAt };
}

/** Одно уведомление: крупный заголовок, под ним важность и раздел, суть короткими абзацами в цитате, ссылка. Длина ограничена заранее. */
export function telegramBlock(item: NotifyItem, openUrl: string): string {
  const parts = [`${SEV_ICON[item.severity]} ${bold(clip(item.title, 160))}`];
  if (item.category !== "event") parts.push(italic(`${SEV_LABEL[item.severity]} · ${CATEGORY_ICON[item.category]} ${CATEGORY_LABEL[item.category]}`));
  if (isNews(item)) {
    return [...parts, newsBrief(item.title, item.body), link("Открыть в KARTO", openUrl)].join("\n\n");
  }
  const subject = item.subject ? bold(item.subject) : "";
  const sales = (item.kind === "sales_down" || item.kind === "sales_up") && salesComparison(item.body);
  if (sales) return [...parts, subject, quote(bold(sales.change) + "\n" + sales.periods),
    item.kind === "sales_down" ? "Сначала проверьте, были ли дни без остатков. Затем сравните переходы в карточку и долю заказов." :
    "Проверьте, на сколько дней хватит запаса при новом темпе продаж.", link("Открыть в KARTO", openUrl)].filter(Boolean).join("\n\n");
  const brief = item.body.length <= 620 ? item.body : extractSummary(item.body);
  const body = brief.includes("\n") ? brief.split("\n").map(escapeHtml).join("\n") :
    paragraphs(brief || (item.body ? "Подробности доступны в KARTO." : ""), 3);
  const inner = [subject, body].filter(Boolean).join("\n");
  if (inner) parts.push(quote(inner));
  parts.push(link("Открыть в KARTO", openUrl));
  return parts.join("\n\n");
}


const isNews = (i: NotifyItem) => i.kind === "news_item" || i.kind === "news_general";
export type NotifyMessage = { html: string; askId?: string; digestId?: string; ids: string[] };

/** Один ряд. Старые кнопки в уже отправленных сообщениях остаются рабочими. */
export function notificationButtons(askId?: string, digestId?: string) {
  if (digestId) return [[
    { text: "Весь список", callback_data: "nl:" + digestId },
    { text: "Разобрать с агентом", callback_data: "nb:" + digestId },
  ]];
  return askId ? [[{ text: "Спросить агента", callback_data: "nq:" + askId }]] : [];
}

function digestRow(i: NotifyItem, previous?: NotifyItem) {
  const repeated = i.subject && previous?.subject && previous.title === i.title && previous.severity === i.severity;
  const title = repeated ? "" : SEV_ICON[i.severity] + " " + bold(i.title);
  const detail = i.body.replace(/\s*\n\s*/g, " · ");
  return [title, i.subject && escapeHtml(i.subject), detail.length <= 145 && escapeHtml(detail)].filter(Boolean).join("\n");
}

export function telegramCards(items: NotifyItem[], openUrl: string): NotifyMessage[] {
  const cards: NotifyMessage[] = [];
  const regular = items.filter(i => !isNews(i));
  const single = (i: NotifyItem) => {
    const askable = (i.category === "event" || i.category === "task") && /^\d+$/.test(i.dedupeKey);
    cards.push({ ids: [i.dedupeKey], html: telegramBlock(i, openUrl), ...(askable ? { askId: i.dedupeKey } : {}) });
  };
  items.filter(isNews).forEach(single);
  if (regular.length <= 3) regular.forEach(single);
  else {
    const head = header("🔔", "Новое в KARTO: " + fmtInt(regular.length), "коротко о главном");
    const rows: string[] = [];
    for (const i of regular.slice(0, 10)) {
      const line = digestRow(i, regular[rows.length - 1]);
      if (rows.join("\n\n").length + line.length > 3450) break;
      rows.push(line);
    }
    const left = regular.length - rows.length;
    const ids = regular.map(i => i.dedupeKey);
    cards.push({ ids, digestId: ids[0], html: [head, ...rows,
      left ? italic("И ещё " + left + " в полном списке") : "", link("Открыть в KARTO", openUrl)].filter(Boolean).join("\n\n") });
  }
  return cards;
}

export function telegramMessages(items: NotifyItem[], openUrl: string): string[] {
  return telegramCards(items, openUrl).map(card => card.html);
}
