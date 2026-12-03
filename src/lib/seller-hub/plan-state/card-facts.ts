/**
 * Что план знает о карточке: те же оценки фото и текста, что показывает раздел карточек; варианты того же товара;
 * поля, которые программа может заполнить сама, потому что значение прямо написано в названии.
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { textContentHash, type TextResult } from "@/lib/seller-hub/card-text-score";
import type { VisionResult } from "@/lib/seller-hub/card-vision-score";
import { shortHash } from "@/lib/seller-hub/data-cache";
import type { SellerCatalogItem } from "@/lib/seller-hub/types";

export type CardQuality = { photo: number | null; text: number | null };

/** Разборы нейросети по текущим фото и тексту (устаревшие не берём). Ключи те же, что у раздела карточек. */
export async function loadCardQuality(db: SupabaseClient, userId: string, items: SellerCatalogItem[]): Promise<Map<string, CardQuality>> {
  const { data, error } = await db.from("seller_hub_data_cache").select("cache_key, payload").eq("user_id", userId).eq("marketplace_id", "wildberries").like("cache_key", "card-%").limit(2000);
  if (error) throw new Error(`Разборы карточек не прочитались: ${error.message}`);
  const cache = new Map((data ?? []).map((r) => [String(r.cache_key), r.payload as unknown]));
  return new Map(
    items.map((item) => {
      const nm = item.externalId;
      const urls = (item.imageUrls?.length ? item.imageUrls : item.imageUrl ? [item.imageUrl] : []).slice(0, 2);
      const vision = cache.get(`card-vision:v3:${nm}:${shortHash(urls.join("|"))}`) as VisionResult | undefined;
      const text = cache.get(`card-text:v1:${nm}`) as TextResult | undefined;
      const textCurrent = text && text.contentHash === textContentHash(item.title, item.description ?? null);
      return [nm, { photo: vision?.score ?? null, text: textCurrent ? text.score : null }];
    }),
  );
}

const PACK = /\s*,?\s*\d+\s*шт\.?\s*$/iu;

/** Название без количества в упаковке: по нему видно варианты одного товара. */
export const familyKey = (title: string): string => title.toLowerCase().replace(PACK, "").replace(/\s+/g, "").replace(/,+$/, "");

/** Количество в остальных вариантах: «3 шт., 10 шт.». */
export function siblings(items: SellerCatalogItem[], item: SellerCatalogItem): string[] {
  const key = familyKey(item.title);
  return items
    .filter((x) => x.externalId !== item.externalId && familyKey(x.title) === key)
    .map((x) => Number(x.title.match(/(\d+)\s*шт/iu)?.[1] ?? 0))
    .filter((n) => n > 0)
    .sort((a, b) => a - b)
    .map((n) => `${n} шт.`);
}

export type KnownField = { charcId: number; name: string; value: string | number };

/** Пустые поля, значение которых однозначно написано в названии: объём в литрах и количество в упаковке. Ничего не домысливаем. */
export function knownFields(item: SellerCatalogItem): KnownField[] {
  const filled = new Set((item.characteristics ?? []).filter((c) => c.value?.toString().trim()).map((c) => c.id));
  const volume = [...item.title.matchAll(/(\d+(?:[.,]\d+)?)\s*л(?![а-яё])/giu)];
  const pack = [...item.title.matchAll(/(\d+)\s*шт/giu)];
  return (item.categoryCharcs ?? []).flatMap((c) => {
    if (filled.has(c.id)) return [];
    // Два разных числа в названии — неясно, какое верное: такое поле оставляем человеку.
    if (/^(объ[её]м(\s+\S+)?|вместимость)\s*\(л\)$/iu.test(c.name.trim()) && volume.length === 1) {
      const value = Number(volume[0]![1]!.replace(",", "."));
      return [{ charcId: c.id, name: c.name, value: c.type === 4 ? value : String(value) }];
    }
    if (/^количество предметов в упаковке$/iu.test(c.name.trim()) && pack.length === 1) {
      const count = Number(pack[0]![1]);
      return [{ charcId: c.id, name: c.name, value: c.type === 4 ? count : `${count} шт.` }];
    }
    return [];
  });
}
