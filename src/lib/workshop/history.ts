/**
 * История инструментов Мастерской: SEO-описания и подобранные названия бренда.
 * Сразу пишется в этот браузер и, если в базе есть таблица workshop_history, на сервер (тогда видна на любом устройстве).
 * Пока таблицы нет, всё работает по-прежнему из браузера, ошибок пользователь не видит.
 */

import { createBrowserClient } from "@/lib/supabase/client";

export const SEO_HISTORY_LIMIT = 50;
export const NAME_HISTORY_LIMIT = 30;

export type SeoHistoryItem = {
  id: string;
  at: string;
  productName: string;
  variants: Array<{ id: number; style: string; description: string; preview: string }>;
  seoKeywords: string[];
  titles: string[];
};

export type NameIdea = { name: string; at: string };

const TABLE = "workshop_history";
const seoKey = (userId: string) => `karto-seo-history:${userId}`;
const nameKey = (userId: string) => `karto-brand-names:${userId}`;

function readList<T>(key: string): T[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(window.localStorage.getItem(key) ?? "[]");
    return Array.isArray(raw) ? (raw as T[]) : [];
  } catch {
    return [];
  }
}

function writeList(key: string, list: unknown[]) {
  try {
    window.localStorage.setItem(key, JSON.stringify(list));
  } catch {
    /* хранилище переполнено или недоступно: история просто не сохранится в браузере */
  }
}

async function pushRemote(userId: string, kind: "seo" | "brand_name", rows: Array<{ id: string; at: string; payload: unknown }>) {
  if (!rows.length) return;
  try {
    await createBrowserClient()
      .from(TABLE)
      .upsert(
        rows.map((r) => ({ user_id: userId, kind, item_id: r.id, payload: r.payload, created_at: r.at })),
        { onConflict: "user_id,kind,item_id" }
      );
  } catch {
    /* нет таблицы или сети: копия в браузере уже есть */
  }
}

async function pullRemote<T>(userId: string, kind: "seo" | "brand_name", limit: number): Promise<T[] | null> {
  try {
    const { data, error } = await createBrowserClient().from(TABLE).select("payload").eq("user_id", userId).eq("kind", kind).order("created_at", { ascending: false }).limit(limit);
    if (error) return null;
    return (data ?? []).map((row) => (row as { payload: T }).payload);
  } catch {
    return null;
  }
}

export function readSeoHistory(userId: string): SeoHistoryItem[] {
  return readList<SeoHistoryItem>(seoKey(userId)).filter((x) => x && typeof x.id === "string" && Array.isArray(x.variants));
}

/** Новая запись встаёт первой; запись с тем же id (правка текста) обновляется на месте. */
export function saveSeoHistory(userId: string, item: SeoHistoryItem) {
  const list = readSeoHistory(userId);
  const at = list.findIndex((x) => x.id === item.id);
  if (at >= 0) list[at] = item;
  else list.unshift(item);
  writeList(seoKey(userId), list.slice(0, SEO_HISTORY_LIMIT));
  void pushRemote(userId, "seo", [{ id: item.id, at: item.at, payload: item }]);
}

/** Объединяет историю браузера и сервера; то, чего на сервере ещё нет, отправляет туда. */
export async function loadSeoHistory(userId: string): Promise<SeoHistoryItem[]> {
  const local = readSeoHistory(userId);
  const remote = await pullRemote<SeoHistoryItem>(userId, "seo", SEO_HISTORY_LIMIT);
  if (!remote) return local;
  const known = new Set(remote.map((x) => x.id));
  const missing = local.filter((x) => !known.has(x.id));
  void pushRemote(userId, "seo", missing.map((x) => ({ id: x.id, at: x.at, payload: x })));
  const merged = [...remote, ...missing].sort((a, b) => b.at.localeCompare(a.at)).slice(0, SEO_HISTORY_LIMIT);
  writeList(seoKey(userId), merged);
  return merged;
}

export function readNameIdeas(userId: string): NameIdea[] {
  return readList<NameIdea>(nameKey(userId)).filter((x) => x && typeof x.name === "string");
}

export function saveNameIdeas(userId: string, names: string[]) {
  const at = new Date().toISOString();
  const fresh = [...new Set(names.map((name) => name.trim()).filter(Boolean))];
  const old = readNameIdeas(userId).filter((x) => !fresh.includes(x.name));
  const items = fresh.map((name) => ({ name, at }));
  writeList(nameKey(userId), [...items, ...old].slice(0, NAME_HISTORY_LIMIT));
  void pushRemote(userId, "brand_name", items.map((x) => ({ id: x.name, at: x.at, payload: x })));
}

export async function loadNameIdeas(userId: string): Promise<NameIdea[]> {
  const local = readNameIdeas(userId);
  const remote = await pullRemote<NameIdea>(userId, "brand_name", NAME_HISTORY_LIMIT);
  if (!remote) return local;
  const known = new Set(remote.map((x) => x.name));
  const missing = local.filter((x) => !known.has(x.name));
  void pushRemote(userId, "brand_name", missing.map((x) => ({ id: x.name, at: x.at, payload: x })));
  const merged = [...remote, ...missing].sort((a, b) => b.at.localeCompare(a.at)).slice(0, NAME_HISTORY_LIMIT);
  writeList(nameKey(userId), merged);
  return merged;
}
