import type { SellerCatalogItem, SellerCatalogSnapshot } from "@/lib/seller-hub/types";

type SandboxFetch = (url: string | URL, init?: RequestInit) => Promise<Response>;
type Card = { nmID?: unknown; vendorCode?: unknown; title?: unknown; brand?: unknown; description?: unknown; subjectName?: unknown };

/** Первая страница тестового каталога WB. Реальные данные и пользовательское хранилище не читает. */
export async function loadSandboxCatalog(sandboxFetch: SandboxFetch): Promise<SellerCatalogSnapshot> {
  const response = await sandboxFetch("https://content-api.wildberries.ru/content/v2/get/cards/list", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ settings: { cursor: { limit: 100 }, filter: { withPhoto: -1 } } }),
    signal: AbortSignal.timeout(30_000),
  });
  if (!response.ok) throw new Error(response.status === 401 || response.status === 403 ? "Тестовый токен не принят песочницей Wildberries." : "Не удалось загрузить тестовый каталог Wildberries.");
  const payload: unknown = await response.json();
  if (!payload || typeof payload !== "object" || !Array.isArray((payload as { cards?: unknown }).cards)) throw new Error("Песочница вернула непонятный ответ каталога.");
  const rows = (payload as { cards: Card[] }).cards.slice(0, 100);
  const items: SellerCatalogItem[] = rows.flatMap(card => {
    if (!card || typeof card !== "object" || typeof card.nmID !== "number" || !Number.isSafeInteger(card.nmID) || card.nmID <= 0) return [];
    const clean = (v: unknown) => typeof v === "string" ? v.trim().slice(0, 5000) : "";
    return [{ id: `wb:${card.nmID}`, marketplaceId: "wildberries", externalId: String(card.nmID), vendorCode: clean(card.vendorCode) || "—", title: clean(card.title) || `Артикул ${card.nmID}`, brand: clean(card.brand) || undefined, category: clean(card.subjectName) || undefined, description: clean(card.description) || undefined }];
  });
  return { marketplaceId: "wildberries", items, totalCount: items.length, syncedAt: new Date().toISOString(), truncated: rows.length >= 100 };
}
