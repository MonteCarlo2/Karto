import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";

/**
 * Сколько товаров разбирает агент по тарифу: самые продающиеся за период воронки.
 * null: все помещаются. Разделы с цифрами показывают весь кабинет, ограничена только работа агента.
 */
export function tariffProducts(snapshot: SellerCatalogSnapshot, limit: number): Set<string> | null {
  if (snapshot.items.length <= limit) return null;
  const sold = (nm: string) => snapshot.funnel?.byNm[nm]?.selected;
  const ranked = snapshot.items
    .map((item) => {
      const nm = String(item.externalId ?? "").trim();
      return { nm, sum: sold(nm)?.orderSum ?? 0, count: sold(nm)?.orderCount ?? 0, stock: item.totalStock ?? 0 };
    })
    .sort((a, b) => b.sum - a.sum || b.count - a.count || b.stock - a.stock || a.nm.localeCompare(b.nm));
  return new Set(ranked.slice(0, limit).map((r) => r.nm));
}
