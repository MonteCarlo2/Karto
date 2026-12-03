/**
 * Напоминание «за N дней до начала акции». Это обычное напоминание (kind remind), которое проверяется каждый день
 * в выбранное время и пишет, только когда до начала какой-то акции Wildberries осталось N дней или меньше.
 * Разбор просьбы и расчёт сделаны без нейросети: такое поручение должно создаваться всегда и одинаково.
 */

const DAY_MS = 86_400_000;
const MSK_MS = 3 * 3_600_000;
const MONTHS = ["января", "февраля", "марта", "апреля", "мая", "июня", "июля", "августа", "сентября", "октября", "ноября", "декабря"];

export const daysWord = (n: number) => (n % 10 === 1 && n % 100 !== 11 ? "день" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? "дня" : "дней");

/** Подпись под расписанием такого поручения: проверка идёт каждый день, а сообщение только по делу. */
export function promoWatchNote(order: { kind: string; params: unknown }): string | undefined {
  return order.kind === "remind" && (order.params as { promoDaysBefore?: number } | null)?.promoDaysBefore ? "Это время проверки. Сообщение придёт, только когда скоро начнётся акция." : undefined;
}

export type PromoLike = { id: string; name: string; startAt?: string; endAt?: string };
export type DuePromo = { id: string; name: string; startAt: string; endAt?: string; daysLeft: number };

const mskDay = (ms: number) => Math.floor((ms + MSK_MS) / DAY_MS);
const mskDate = (iso: string) => {
  const d = new Date(Date.parse(iso) + MSK_MS);
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]}`;
};

/** Акции, которые ещё не начались, до начала осталось не больше N дней и о которых ещё не писали. */
export function duePromos(promos: PromoLike[], daysBefore: number, told: ReadonlySet<string>, nowMs: number): DuePromo[] {
  return promos
    .flatMap((p) => {
      const start = p.startAt ? Date.parse(p.startAt) : NaN;
      if (!Number.isFinite(start) || start <= nowMs || told.has(String(p.id))) return [];
      const daysLeft = mskDay(start) - mskDay(nowMs);
      return daysLeft <= daysBefore ? [{ id: String(p.id), name: p.name, startAt: p.startAt!, endAt: p.endAt, daysLeft }] : [];
    })
    .sort((a, b) => Date.parse(a.startAt) - Date.parse(b.startAt));
}

const MAX_NAMED = 4;

export function promoReminderText(due: DuePromo[]): string {
  const line = (p: DuePromo) => {
    const when = p.daysLeft <= 0 ? "сегодня" : p.daysLeft === 1 ? "завтра" : `через ${p.daysLeft} ${daysWord(p.daysLeft)}`;
    return `«${p.name.slice(0, 70)}» начнётся ${when}, ${mskDate(p.startAt)}${p.endAt ? ` (до ${mskDate(p.endAt)})` : ""}`;
  };
  const rest = due.length - MAX_NAMED;
  return `Скоро акция Wildberries: ${due.slice(0, MAX_NAMED).map(line).join("; ")}${rest > 0 ? `; и ещё ${rest}` : ""}.`;
}

const NUMBER_WORDS: Record<string, number> = { один: 1, одни: 1, сутки: 1, день: 1, два: 2, две: 2, пару: 2, три: 3, четыре: 4, пять: 5, шесть: 6, семь: 7, неделю: 7 };

const ABOUT_PROMO = /акци/iu;
const WANTS_NOTICE = /(уведом|напом|напомн|сообщ|присыл|пришл|приход|предупр|оповещ|пиши|писал|писать)/iu;

/** «за 2 дня до акции», «за два дня», «за неделю», «за сутки». */
function daysIn(text: string): number | null {
  const digits = /за\s+(\d{1,2})\s*(?:дн|ден|сут)/iu.exec(text);
  if (digits) return Number(digits[1]);
  const word = /за\s+(один|одни|два|две|пару|три|четыре|пять|шесть|семь)\s+(?:дн|ден|сут)/iu.exec(text);
  if (word) return NUMBER_WORDS[word[1]!.toLowerCase()] ?? null;
  if (/за\s+неделю/iu.test(text)) return 7;
  if (/за\s+(?:сутки|день)(?!\p{L})/iu.test(text)) return 1;
  return null;
}

/** «в 8:00», «в 8 00 по МСК», «в 08.00», «в 8 утра», «к 18 часам». Без слова «в/к» цифры временем не считаются. */
export function timeIn(text: string): string | null {
  const full = /(?<!\p{L})(?:в|к)\s+([01]?\d|2[0-3])\s*[:.\-\s]\s*([0-5]\d)(?!\d)/iu.exec(text) ?? /(?<![\d:.])([01]?\d|2[0-3]):([0-5]\d)(?!\d)/u.exec(text);
  if (full) return `${full[1]!.padStart(2, "0")}:${full[2]}`;
  const hour = /(?<!\p{L})(?:в|к)\s+([01]?\d|2[0-3])\s*(утра|дня|вечера|ночи|час|ч(?!\p{L})|по\s*(?:мск|моск))/iu.exec(text);
  if (!hour) return null;
  let h = Number(hour[1]);
  if (/^(дня|вечера)/iu.test(hour[2]!) && h < 12) h += 12;
  return `${String(h).padStart(2, "0")}:00`;
}

/** Здесь речь уже о другом (действие с товаром, конец акции, жалоба, отмена): такие просьбы разбирает агент. */
const NOT_THIS = /(сниз|сниж|подним|повыс|поставь|измени|пополн|выйди|выйти|войди|войти|добав|отключ|убери|удали|останови|не\s+(?:надо|нужно|присылай|пиши)|почему|не\s+приш|окончан|до\s+конца|заверш|поставк)/iu;

export type PromoReminderAsk = { daysBefore: number; time: string | null };

/**
 * Просьба о напоминании про акции по репликам владельца (последняя в конце). null: речь не об этом.
 * Последняя реплика должна сама быть такой просьбой, уточнением срока или коротким ответом про время.
 */
export function promoReminderAsk(ownerTexts: string[]): PromoReminderAsk | null {
  // Быстрый ответ приходит вместе с текстом вопроса: разбираем только то, что ответил человек.
  const recent = ownerTexts.slice(-4).map((t) => t.replace(/На вопрос «[^»]*»:s*/gu, ""));
  const all = recent.join("\n");
  const last = recent[recent.length - 1] ?? "";
  if (!ABOUT_PROMO.test(all) || !WANTS_NOTICE.test(all) || NOT_THIS.test(last)) return null;
  const continues = daysIn(last) != null || (ABOUT_PROMO.test(last) && WANTS_NOTICE.test(last)) || (timeIn(last) != null && last.length <= 60);
  if (!continues) return null;
  const newest = <T>(read: (t: string) => T | null): T | null => {
    for (let i = recent.length - 1; i >= 0; i -= 1) {
      const v = read(recent[i]!);
      if (v != null) return v;
    }
    return null;
  };
  const daysBefore = newest(daysIn);
  return daysBefore != null && daysBefore >= 1 && daysBefore <= 14 ? { daysBefore, time: newest(timeIn) } : null;
}
