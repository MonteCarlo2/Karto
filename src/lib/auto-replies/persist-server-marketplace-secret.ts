import type { SupabaseClient } from "@supabase/supabase-js";
import type { AutoRepliesMarketplaceId } from "./types";
import { upsertMarketplaceSecrets } from "./server-secrets";

export type ServerMarketplaceSecretInput = {
  shopId?: string;
  marketplaceId: AutoRepliesMarketplaceId;
  apiKey: string;
  clientId?: string | null;
  campaignId?: string | null;
  businessId?: string | null;
};

/** Сохранить токен на сервере для фонового cron (без localStorage). */
export async function persistServerMarketplaceSecret(
  supabase: SupabaseClient,
  userId: string,
  entry: ServerMarketplaceSecretInput
): Promise<{ ok: boolean; error?: string }> {
  const apiKey = entry.apiKey.trim();
  if (!apiKey) return { ok: true };

  try {
    await upsertMarketplaceSecrets(supabase, userId, [
      {
        shopId: (entry.shopId ?? "main").trim() || "main",
        marketplaceId: entry.marketplaceId,
        apiKey,
        clientId: entry.clientId ?? null,
        campaignId: entry.campaignId ?? null,
        businessId: entry.businessId ?? null,
      },
    ]);
    return { ok: true };
  } catch {
    return { ok: false, error: "Не удалось сохранить подключение. Повторите попытку." };
  }
}

/** Сохранить ключ на сервере при любой успешной проверке (в т.ч. из кэша) — для фонового cron без захода на сайт. */
export async function persistServerMarketplaceSecretBestEffort(
  supabase: SupabaseClient,
  userId: string,
  entry: ServerMarketplaceSecretInput
): Promise<void> {
  const result = await persistServerMarketplaceSecret(supabase, userId, entry);
  if (!result.ok) {
    console.warn("[auto-reply] server secret best-effort failed", entry.marketplaceId, result.error);
  }
}
