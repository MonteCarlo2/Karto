import { bold, escapeHtml, fmtInt, quote } from "@/lib/telegram/format";
import { extractSummary, newsAdvice } from "../news/analysis";

export type NotificationScope = { subjects: string[]; comparison?: string };

export function matchingProducts<T extends { nmId: string; title: string }>(products: T[], subjects: string[]): T[] {
  const ids = new Set<string>();
  const normalize = (s: string) => s.toLowerCase().replace(/\s/g, "");
  for (const subject of subjects) {
    const id = subject.match(/(?:^| · )арт\. (\d+)$/)?.[1];
    if (id) ids.add(id);
    else {
      const matched = products.filter(p => normalize(p.title) === normalize(subject));
      if (matched.length === 1) ids.add(matched[0]!.nmId);
    }
  }
  return products.filter(p => ids.has(p.nmId));
}

/** Only the first notification reply is compact. Follow-up messages use normal chat. */
export function firstNotificationReply(reply: string, scope: NotificationScope, question?: string) {
  const comparison = scope.comparison?.split("\n")[0];
  if (comparison && /(?:причин|из-за|винов|связан|обуслов|прив[её]л|вызван|поэтому|последние события)/i.test(reply)) {
    return "**По событию · " + comparison + "**\n\nПо текущему остатку нельзя установить причину изменения продаж. Сравните дни без товара и переходы в карточку за те же два периода.";
  }
  const clean = reply.replace(/\*\*|__/g, "").replace(/^\s*(?:#+|[•-])\s+/gm, "").trim();
  const sentences = clean.split(/\n+|(?<=[.!?])\s+(?=[А-ЯЁA-Z])/u)
    .map(s => s.trim()).filter(s => s && !/[:…]$/.test(s) && !s.endsWith("..."))
    .filter(s => !comparison || !/предыдущие 28|за 28 дней продано|цифры события|(?:продажи|продано).*?(?:против|вместо)|по уведомлению/i.test(s));
  const lines: string[] = [];
  for (const s of sentences) {
    if (lines.length === 2) break;
    if (lines.join(" ").length + s.length + 1 <= 320 && !lines.includes(s)) lines.push(s);
  }
  if (!lines.length && question && question.length <= 240) lines.push(question);
  if (!lines.length) lines.push(comparison
    ? "Сравните переходы и конверсию карточки за те же периоды. Если переходов столько же, проверьте цену и сроки доставки."
    : "Уточните, какую часть события разобрать подробнее.");
  return [comparison && "**По событию · " + comparison + "**", lines.join(" ")].filter(Boolean).join("\n\n");
}

export function salesComparison(body: string) {
  const m = /^28 дней:\s*([\d \u00a0\u202f]+) шт\.?\s+Предыдущий период:\s*([\d \u00a0\u202f]+) шт\.?$/i.exec(body.trim());
  if (!m) return null;
  const [now, before] = [Number(m[1]!.replace(/\s/g, "")), Number(m[2]!.replace(/\s/g, ""))] as const;
  const diff = now - before;
  const sign = diff < 0 ? "−" : "+";
  const pct = before ? (Math.abs(diff) / before * 100).toLocaleString("ru-RU", {maximumFractionDigits: 1}) : null;
  const change = diff === 0 ? "Без изменений" : sign + fmtInt(Math.abs(diff)) + " шт." + (pct && pct !== "0" ? " (" + sign + pct + "%)" : "");
  return {change, periods: "За 28 дней продано " + fmtInt(now) + " шт. За предыдущие 28 дней — " + fmtInt(before) + " шт."};
}

export function newsBrief(title: string, body: string) {
  const lines = body.split("\n");
  const field = (label: string) => lines.find(x => x.startsWith(label))?.slice(label.length).trim();
  const summary = extractSummary(lines.filter(l => !/^(Рубрика WB:|Почему это вам:|Что проверить:|Скорее)/.test(l)).join(" "));
  const reason = field("Почему это вам:") || "";
  const topic = title + " " + (field("Рубрика WB:") || "");
  const center = /(?:СЦ\s|сортировочн|склад)/i.test(title);
  const reopened = center && /возобновил[аи]?\s+работу|снова работает/i.test(title) && !/не возобновил/i.test(title);
  const warehouse = reason.includes("касается вашего склада или СЦ");
  const weight = (s: string) => Number(/\d/.test(s)) + 3 * Number(/кроме|огранич|только|нельзя|проверьте|не позднее|до \d|срок|не начислим штраф/i.test(s));
  const facts = summary.split(/(?<=[.!?])\s+(?=[«"A-ZА-ЯЁ0-9])/u)
    .filter(s => s && s.replace(/[.!]$/, "") !== title.replace(/[.!]$/, ""));
  // Preserve the order of the original sentences, including a deadline or exception.
  const selected = facts.map((text, index) => ({ text, index }))
    .sort((a,b) => weight(b.text) - weight(a.text) || a.index - b.index);
  const picked: typeof selected = [];
  for (const fact of selected) {
    if (picked.length === 2) break;
    if (picked.length && picked[0]!.text.length + fact.text.length > 290) continue;
    picked.push(fact);
  }
  const detail = picked.sort((a,b) => a.index - b.index).map(f => f.text).join(" ");
  const categories = reason.match(/ваши категории: ([^;]+)/i)?.[1];
  const rubric = field("Рубрика WB:") || "";
  let advice = field("Что проверить:") || newsAdvice(title, rubric);
  if (reopened) {
    const reuse = /использовать для неё упаковку от отменённой/i.test(summary);
    advice = reuse
      ? "Если вы отменили поставку FBW из-за закрытия центра, запланируйте её заново. Упаковку можно оставить прежнюю. Перед выездом проверьте дату и время приёмки в кабинете WB."
      : "Если вы перенесли поставку, можно пересмотреть маршрут. Сравните доступное время приёмки в этом центре с уже выбранным вариантом.";
    if (warehouse) advice = "Это СЦ вашего магазина. " + advice;
  } else if (/акт[а-я]* сверки/i.test(topic)) {
    advice = "Сверьте суммы в акте с выплатами за тот же период. Если они расходятся, сохраните номера спорных операций и запросите проверку до подписания.";
  } else if (/тариф|комисси/i.test(topic)) {
    advice = "Проверьте, с какой даты и для каких товаров меняются ставки. В юнит-экономике сравните прибыль с одной продажи до и после изменения.";
  } else if (/маркиров|честн.{1,4}знак/i.test(topic)) {
    advice = "Сверьте категории товаров и сроки из новости с ближайшей поставкой. Для позиций, на которые распространяются требования, проверьте коды маркировки до отгрузки.";
  } else if (/реклам|продвижен/i.test(topic)) {
    advice = "В «Продвижении» посмотрите, какие кампании используют этот формат. Прежде чем менять ставки, сравните расходы на заказ с прибылью от продажи товара.";
  } else if (/акци|распродаж|скидк/i.test(topic)) {
    advice = "В «Продвижении» сверьте список участников и даты акции. Проверьте, сколько останется с продажи каждого товара после скидки, комиссии и доставки.";
  } else if (/склад|отгруз|поставк|логистик|FBS|FBW/i.test(topic)) {
    advice = "В разделе «Заказы и логистика» сравните даты и склады ближайших отгрузок с условиями WB. Если они совпадают, проверьте доступность приёмки до отправки машины.";
  } else if (/карточк|контент|фото/i.test(topic)) {
    advice = "В «Товарах» выберите категории из новости. Сначала проверьте карточки с наибольшим числом заказов и обновите только те поля, которых касаются изменения.";
  } else if (advice.length < 95) {
    advice += " Если условия относятся к вашему магазину, проверьте сроки и затронутые товары в кабинете WB.";
  }
  if (!reopened && categories && categories.length <= 55) advice = "Затронуты ваши категории — " + categories + ". " + advice;
  return [detail && quote(bold("Wildberries") + "\n" + escapeHtml(detail)),
    escapeHtml(advice)].filter(Boolean).join("\n\n");
}
