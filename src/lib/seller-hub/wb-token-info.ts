/**
 * Что можно прочитать из самого токена WB: тип, категории доступа, только чтение или нет, срок.
 * Поля и номера битов взяты из документации WB (раздел «Авторизация», «Как устроен токен»), проверено 04.12.2026.
 * Подпись токена здесь не проверяется: это подсказка человеку, а годен ли токен, решает сам WB при подключении.
 */

/**
 * Зарегистрирован ли KARTO в Wildberries как сервис (есть сервисный секрет).
 * Пока нет, по «Базовому» токену часть методов отвечает всего несколько раз в час, и мы честно пишем об этом в инструкции.
 * Подробности: docs/seller-hub/wb-token-rules.md.
 */
export const WB_SERVICE_REGISTERED = false;

export type WbTokenType = "personal" | "service" | "base" | "test" | "unknown";

export const WB_TOKEN_TYPE_NAME: Record<WbTokenType, string> = {
  personal: "Персональный",
  service: "Сервисный",
  base: "Базовый",
  test: "Тестовый",
  unknown: "Не определён",
};

export type WbCategoryId = "content" | "analytics" | "prices" | "marketplace" | "statistics" | "promotion" | "feedbacks" | "supplies" | "finance";

/** Категории, которыми пользуется KARTO. Названия как в кабинете WB; bit — номер бита в поле s. */
export const WB_CATEGORIES: ReadonlyArray<{ id: WbCategoryId; bit: number; label: string; purpose: string; required?: boolean }> = [
  { id: "content", bit: 1, label: "Контент", purpose: "Карточки, фото и характеристики", required: true },
  { id: "analytics", bit: 2, label: "Аналитика", purpose: "Остатки на складах WB и воронка продаж" },
  { id: "prices", bit: 3, label: "Цены и скидки", purpose: "Цены, скидки и календарь акций" },
  { id: "marketplace", bit: 4, label: "Маркетплейс", purpose: "Заказы и остатки на вашем складе" },
  { id: "statistics", bit: 5, label: "Статистика", purpose: "Заказы и продажи по дням" },
  { id: "promotion", bit: 6, label: "Продвижение", purpose: "Рекламные кампании и ставки" },
  { id: "feedbacks", bit: 7, label: "Вопросы и отзывы", purpose: "Отзывы, вопросы и ответы на них" },
  { id: "supplies", bit: 10, label: "Поставки", purpose: "Поставки на склады WB" },
  { id: "finance", bit: 13, label: "Финансы", purpose: "Отчёты о реализации и баланс" },
];

const READ_ONLY_BIT = 30;

export type WbTokenInfo = {
  type: WbTokenType;
  /** null — в токене нет поля с правами, сказать нечего. */
  categories: WbCategoryId[] | null;
  readOnly: boolean | null;
  expiresAt: string | null;
};

function payloadOf(token: string): Record<string, unknown> | null {
  const parts = token.replace(/^Bearer\s+/i, "").trim().split(".");
  if (parts.length !== 3) return null;
  try {
    const base64 = parts[1]!.replace(/-/g, "+").replace(/_/g, "/");
    const data: unknown = JSON.parse(atob(base64 + "=".repeat((4 - (base64.length % 4)) % 4)));
    return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
  } catch {
    return null;
  }
}

function typeOf(payload: Record<string, unknown>): WbTokenType {
  const acc = Number(payload.acc);
  const target = typeof payload.for === "string" ? payload.for : "";
  if (acc === 4 || target.startsWith("asid:")) return "service";
  if (acc === 3 || target === "self") return "personal";
  if (acc === 2 || payload.t === true) return "test";
  return acc === 1 ? "base" : "unknown";
}

export function readWbTokenInfo(token: string): WbTokenInfo | null {
  const payload = payloadOf(token);
  if (!payload) return null;
  const mask = typeof payload.s === "number" && Number.isFinite(payload.s) ? payload.s : null;
  const has = (bit: number) => mask != null && Math.floor(mask / 2 ** bit) % 2 === 1;
  const exp = Number(payload.exp);
  return {
    type: typeOf(payload),
    categories: mask == null ? null : WB_CATEGORIES.filter((c) => has(c.bit)).map((c) => c.id),
    readOnly: mask == null ? null : has(READ_ONLY_BIT),
    expiresAt: Number.isFinite(exp) && exp > 0 && exp <= 8640000000000 ? new Date(exp * 1000).toISOString() : null,
  };
}

export function wbConnectionError(token: string): string | null {
  const type = readWbTokenInfo(token.trim().replace(/^Bearer\s+/i, ""))?.type;
  if (type === "personal") return "Wildberries запрещает передавать персональный токен облачным сервисам. Создайте отдельный базовый токен для KARTO.";
  if (type === "test") return "Тестовый токен подходит только для песочницы Wildberries.";
  return null;
}
