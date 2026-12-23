import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import { matchingProducts } from "../seller-hub/notify/brief";
import { bold, escapeHtml, fmtInt } from "./format";

export type Focus = { ids?: string[]; subjects?: string[] };
const stop = new Set("а и у меня на по в из за этот этого нему него этой нее них сколько осталось остался ли какой какая какие что сейчас есть товар товара товару товаров для мне скажи покажи пожалуйста подскажи проверь артикул артикулу арт наличии склад складе складах запас запасы сегодня еще всего мой наш нас".split(" "));
const numbers: Record<string,string> = { один:"1", одна:"1", две:"2", два:"2", три:"3", четыре:"4", пять:"5", десять:"10" };

function tokens(text: string) {
  return text.toLowerCase().replace(/ё/g,"е")
    .replace(/(?:^|\s)(один|одна|две|два|три|четыре|пять|десять)(?=\s*(?:шт|литр))/g, (_, word) => " " + numbers[word])
    .replace(/(\d+)\s*(литр[а-я]*|л|шт(?:ук[аи]?)?)(?![а-я])/g, (_, n, unit) => n + (unit.startsWith("ш") ? "шт" : "л"))
    .split(/[^\p{L}\d]+/u).filter(w => w && !stop.has(w) && !/^остат(ок|к[а-я]*)$/.test(w))
    .map(w => w.replace(/^([а-я]{4,}?)(?:ого|ому|ое|ая|ый|ые|ой|ов|ам|у|ы|а|о|е)$/,"$1"));
}

export function stockQuestion(raw: string, focus?: Focus) {
  const t = raw.trim().toLowerCase();
  if (/почему|зачем|пополни|сравни|вчера|недел|месяц|дней|выручк|цен[ауы]|стоит|продаж|заказ|сниз|увелич|измени|как |что такое|хватит|заканчива|закончил|реклам/.test(t)) return false;
  const direct = /(?:^|\s)(?:остат(?:ок|к[а-я]*)|остал(?:ось|ся)|в наличии)(?![а-я])/.test(t);
  if (direct && /^(?:остатки|что по остаткам|покажи остатки)[?!. ]*$/.test(t)) return false;
  if (direct) return tokens(t).length > 0 || /сколько|какой|него|нее|нему|них|этого/.test(t) || !!focus;
  if (/^(?:арт(?:икул)?\.? |№\s*)?\d{6,}[.?! ]*$/.test(t)) return true;
  if (!focus) return false;
  if (focus.ids?.length && /^\d+\s*(литр[а-я]*|штук[аи]?)[.?! ]*$/.test(t)) return true;
  return /^(?:а (?:у|по|на) |(?:арт(?:икул)?\.? )?\d+(?:\s*(?:шт|штук|л))?[.?! ]*$|сколько их|а этот)/.test(t);
}

export function stockAnswer(snapshot: SellerCatalogSnapshot | null, text: string, focus?: Focus) {
  const empty = (html: string) => ({ html, ids: [] as string[] });
  if (!snapshot) return empty("Нет данных кабинета. Повторите запрос после синхронизации с WB.");
  const query = tokens(text);
  const items = snapshot.items;
  const ids = focus?.ids ?? (!focus?.subjects?.length ? [] : matchingProducts(items.map(i => ({ nmId: String(i.externalId), title: i.title })), focus?.subjects ?? []).map(i => i.nmId));
  const id = text.match(/(?:^|\s)(?:арт(?:икул[ау]?)?\.?\s*|№\s*)?(\d{6,})(?!\d|шт|л)/i)?.[1];
  const narrow = ids.length > 0 && query.every(w => /^\d+(?:шт|л)?$/.test(w));
  const matches = items.filter(item => {
    if (id) return String(item.externalId) === id || item.vendorCode === id;
    if (!query.length) return ids.includes(String(item.externalId));
    if (narrow && !ids.includes(String(item.externalId))) return false;
    const words = tokens([item.title, item.vendorCode, item.brand].join(" "));
    return query.every(w => words.includes(w));
  });
  if (!matches.length) return empty("Уточните название и фасовку или пришлите артикул WB, чтобы я проверил остаток.");
  const label = (item: typeof items[number]) => bold(item.title) + " · арт. " + escapeHtml(String(item.externalId));
  const amountFor = (i: typeof items[number]) => i.stockFbo == null && i.stockFbs == null ? null : fmtInt((i.stockFbo ?? 0) + (i.stockFbs ?? 0)) + " шт.";
  if (matches.length > 1) {
    const shortlist = matches.slice(0, 5);
    const rows = shortlist.map(i => label(i) + "\nОстаток — " + bold(amountFor(i) ?? "нет данных"));
    const more = matches.length > 5 ? "Первые 5 из " + matches.length + ". " : "";
    return { html: more + "📦 <b>Остатки по товарам</b>\n\n" + rows.join("\n\n") + "\n\nУточните объём или артикул WB.", ids: shortlist.map(i => String(i.externalId)) };
  }
  const item = matches[0]!;
  const { stockFbo, stockFbs } = item;
  const amount = stockFbo == null && stockFbs == null ? "WB пока не передал данные об остатке." :
    "📦 Остаток — " + bold(amountFor(item));
  return { html: "🏷 " + label(item) + "\n\n" + amount, ids: [String(item.externalId)] };
}
