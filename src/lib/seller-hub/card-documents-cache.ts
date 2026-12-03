import type { SupabaseClient } from "@supabase/supabase-js";
import { documentsMissing, type WbCardDocuments } from "@/lib/seller-hub/card-documents";
import { supabaseCacheStore } from "@/lib/seller-hub/data-cache";
import { openSellerHubWbToken, wbAuthorization } from "@/lib/seller-hub/wb-token";
import { supabaseSellerHubSecretDb } from "@/lib/seller-hub/wb-token-store";

/**
 * Какие карточки сейчас без разрешительных документов. Читается из Wildberries прямо перед тем, как показать человеку
 * правку карточки: снимок каталога мог быть собран раньше и этого признака не знать. Только чтение.
 */

const KEY = "card-docs:v1";
const FRESH_MS = 3_600_000;
const MAX_PAGES = 30;

type Saved = { missing: string[] };

export async function loadMissingDocs(db: SupabaseClient, userId: string): Promise<Set<string>> {
  try {
    const hit = await supabaseCacheStore(db, userId).read<Saved>(KEY);
    return new Set(hit?.payload?.missing ?? []);
  } catch {
    return new Set();
  }
}

export async function refreshMissingDocs(db: SupabaseClient, userId: string, nowMs = Date.now()): Promise<void> {
  try {
    const store = supabaseCacheStore(db, userId);
    const hit = await store.read<Saved>(KEY);
    if (hit && nowMs - Date.parse(hit.loadedAt) < FRESH_MS) return;
    const opened = await openSellerHubWbToken(userId, supabaseSellerHubSecretDb(db));
    if (!opened.ok) return;
    const missing: string[] = [];
    let cursor: { updatedAt?: string; nmID?: number } = {};
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const res = await fetch("https://content-api.wildberries.ru/content/v2/get/cards/list", {
        method: "POST",
        headers: { Authorization: wbAuthorization(opened.token), Accept: "application/json", "Content-Type": "application/json" },
        body: JSON.stringify({ settings: { filter: { withPhoto: -1 }, cursor: { limit: 100, ...cursor } } }),
        signal: AbortSignal.timeout(15_000),
      });
      // Прочитано не всё: старый список лучше неполного.
      if (!res.ok) return;
      const body = (await res.json()) as { cards?: Array<{ nmID?: number; documents?: WbCardDocuments }>; cursor?: { updatedAt?: string; nmID?: number; total?: number } };
      for (const card of body.cards ?? []) if (card.nmID && documentsMissing(card.documents)) missing.push(String(card.nmID));
      if ((body.cursor?.total ?? 0) < 100 || !body.cursor?.updatedAt) break;
      cursor = { updatedAt: body.cursor.updatedAt, nmID: body.cursor.nmID };
      await new Promise((resolve) => setTimeout(resolve, 700));
    }
    await store.write(KEY, { missing } satisfies Saved);
  } catch (e) {
    console.warn("[seller-hub] документы карточек не прочитались:", e instanceof Error ? e.message.slice(0, 200) : String(e));
  }
}
