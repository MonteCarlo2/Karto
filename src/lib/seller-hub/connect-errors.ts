/**
 * Ошибки подключения человеческими словами: что случилось и что сделать.
 * На входе то, что вернули сервер, Wildberries или браузер; английские и технические тексты наружу не уходят.
 */

export type ConnectError = { title: string; text: string; /** guide: нужен новый токен; retry: достаточно повторить. */ fix: "guide" | "retry" };

const RULES: Array<[RegExp, ConnectError]> = [
  [/войдите|нужно заново войти|jwt expired/i, { title: "Нужно войти заново", text: "Обновите страницу и войдите в аккаунт KARTO.", fix: "retry" }],
  [/токен не принят|не подтвердил токен|\b401\b|unauthorized/i, { title: "Wildberries не принял токен", text: "Он скопирован не целиком, удалён или просрочен. Создайте новый и вставьте его.", fix: "guide" }],
  [/недостаточно прав|\b403\b|forbidden|scope/i, { title: "Токену не хватает доступа", text: "Нужна категория «Контент». Создайте новый токен и отметьте категории.", fix: "guide" }],
  [/ограничил|частоту запросов|\b429\b|too many/i, { title: "Wildberries просит подождать", text: "Слишком много запросов подряд. Повторите через минуту.", fix: "retry" }],
  [/не ответил вовремя|timeout|timed out|abort|fetch failed|failed to fetch|network|econn|enotfound/i, { title: "Нет ответа", text: "Wildberries или сеть не ответили вовремя. Токен на месте, повторите.", fix: "retry" }],
  [/сохранить подключение/i, { title: "Не удалось сохранить", text: "Токен проверен, но не записался. Повторите, прежнее подключение не тронуто.", fix: "retry" }],
  [/прочитать подключение/i, { title: "Подключение не читается", text: "Сервер на секунду не отдал данные. Повторите.", fix: "retry" }],
  [/укажите api-токен/i, { title: "Поле пустое", text: "Вставьте токен целиком.", fix: "guide" }],
];

export function connectError(message: string | null | undefined): ConnectError {
  const raw = (message ?? "").trim();
  for (const [pattern, result] of RULES) if (pattern.test(raw)) return result;
  // Своё объяснение на русском показываем как есть; всё остальное заменяем общим.
  const russian = /[а-яё]/i.test(raw) && !/api вернул/i.test(raw);
  return { title: "Не получилось", text: russian ? raw : "Повторите через минуту. Прежнее подключение не тронуто.", fix: "retry" };
}
