import { createServerClient } from "@/lib/supabase/server";
import { wbConnectionError } from "@/lib/seller-hub/wb-token-info";
import { isStoredRef, referencedShop } from "./stored-ref";
import { decryptAutoReplySecret } from "./server-secrets";
import type { AutoRepliesMarketplaceId } from "./types";

export async function resolveMarketplaceKey(user: string, market: AutoRepliesMarketplaceId, body: { apiKey?: string }) {
  if (!body || typeof body !== "object") return { error: "Проверьте данные подключения.", status: 400 };
  const value = typeof body.apiKey === "string" ? body.apiKey.trim() : "";
  if (!isStoredRef(value)) {
    const error = market === "wildberries" && wbConnectionError(value);
    return error ? { error, status: 400 } : { key: value, stored: false };
  }
  const shop = referencedShop(value, user, market);
  const requested = "shopId" in body ? body.shopId : null;
  const missing = { error: "Проверьте подключение магазина в настройках.", status: 400 };
  if (!shop || (requested && requested !== shop)) return missing;
  try {
    const { data, error } = await createServerClient().from("auto_reply_marketplace_secrets")
      .select("api_key_ciphertext").eq("user_id", user).eq("shop_id", shop)
      .eq("marketplace_id", market).maybeSingle();
    if (error) throw new Error();
    if (!data) return missing;
    const key = decryptAutoReplySecret(data.api_key_ciphertext, user, shop, market);
    return { key, stored: true };
  } catch {
    return { error: "Подключение временно недоступно. Попробуйте ещё раз.", status: 503 };
  }
}
