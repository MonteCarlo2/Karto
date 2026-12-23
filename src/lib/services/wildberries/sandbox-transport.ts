import { detectWildberriesTokenType } from "./token-meta";

/** Официальные тестовые домены WB. Неизвестные и недоступные категории запрещены. */
const SANDBOX_HOSTS: Readonly<Record<string, string>> = {
  "content-api.wildberries.ru": "content-api-sandbox.wildberries.ru",
  "discounts-prices-api.wildberries.ru": "discounts-prices-api-sandbox.wildberries.ru",
  "marketplace-api.wildberries.ru": "marketplace-api-sandbox.wildberries.ru",
  "supplies-api.wildberries.ru": "supplies-api-sandbox.wildberries.ru",
  "advert-api.wildberries.ru": "advert-api-sandbox.wildberries.ru",
  "feedbacks-api.wildberries.ru": "feedbacks-api-sandbox.wildberries.ru",
  "statistics-api.wildberries.ru": "statistics-api-sandbox.wildberries.ru",
};

/** Только разрешённый HTTPS-адрес песочницы; на боевой домен при ошибке не переключаемся. */
export function wildberriesSandboxUrl(input: string | URL): URL {
  const url = new URL(input.toString());
  const host = Object.hasOwn(SANDBOX_HOSTS, url.hostname) ? SANDBOX_HOSTS[url.hostname] : undefined;
  if (url.protocol !== "https:" || !host || url.port || url.username || url.password) {
    throw new Error("Этот адрес WB недоступен в тестовой среде.");
  }
  url.hostname = host;
  return url;
}

/**
 * Изолированный транспорт для серверного демо. Проверка типа по полям JWT — предварительная,
 * подлинность и срок действия токена проверяет WB. Токен не передаётся в клиентский код.
 */
export function createWildberriesSandboxFetch(token: string, baseFetch: typeof fetch = fetch) {
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  if (detectWildberriesTokenType(clean) !== "test") throw new Error("Для демо нужен тестовый токен Wildberries.");
  return async (input: string | URL, init: RequestInit = {}): Promise<Response> => {
    const url = wildberriesSandboxUrl(input);
    const headers = new Headers(init.headers);
    headers.delete("cookie");
    headers.delete("proxy-authorization");
    headers.set("Authorization", `Bearer ${clean}`);
    // Автоматический переход мог бы переслать ключ за пределы песочницы.
    return baseFetch(url, { ...init, headers, redirect: "error", credentials: "omit", cache: "no-store" });
  };
}
