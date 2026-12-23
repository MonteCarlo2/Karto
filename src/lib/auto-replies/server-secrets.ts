import { isStoredRef } from "./stored-ref";
import { wbConnectionError } from "../seller-hub/wb-token-info";
import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "crypto";
import type { SupabaseClient } from "@supabase/supabase-js";
import { SELLER_HUB_WB_SHOP_ID } from "@/lib/seller-hub/wb-token";
import type { AutoRepliesMarketplaceId } from "./types";

const ALGO = "aes-256-gcm";
const IV_LEN = 12;

/** Строка Seller Hub в общей таблице — не читать/не перешифровывать кодом автоответов. */
export function isSellerHubSecretShopId(shopId: string): boolean {
  return shopId === SELLER_HUB_WB_SHOP_ID;
}

function deriveKey(raw: string): Buffer {
  return scryptSync(raw, "karto-auto-reply-secrets-v1", 32);
}


function encryptionKey(): Buffer {
  const raw = process.env.AUTO_REPLY_SECRETS_KEY?.trim();
  if (!raw || raw === "karto-auto-reply-dev-key") throw new Error("Marketplace storage unavailable");
  return deriveKey(raw);
}

function scope(user: string, shop: string, market: string) {
  return Buffer.from(JSON.stringify(["auto-replies", user, shop, market]));
}

export function encryptAutoReplySecret(plain: string, owner: Buffer): string {
  const iv = randomBytes(IV_LEN);
  const cipher = createCipheriv(ALGO, encryptionKey(), iv);
  cipher.setAAD(owner);
  const enc = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `v2.${iv.toString("base64")}.${tag.toString("base64")}.${enc.toString("base64")}`;
}

function decryptWithKey(ciphertext: string, key: Buffer, owner: Buffer): string {
  const parts = ciphertext.split(".");
  const bound = parts.length === 4 && parts[0] === "v2";
  if (bound) parts.shift();
  if (parts.length !== 3) throw new Error("Invalid ciphertext");
  const [ivB64, tagB64, dataB64] = parts;
  if (!ivB64 || !tagB64 || !dataB64) throw new Error("Invalid ciphertext");
  const iv = Buffer.from(ivB64, "base64");
  const tag = Buffer.from(tagB64, "base64");
  const data = Buffer.from(dataB64, "base64");
  const decipher = createDecipheriv(ALGO, key, iv, { authTagLength: 16 });
  if (bound) decipher.setAAD(owner);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function decryptAutoReplySecret(ciphertext: string, user: string, shop: string, market: string): string {
  const owner = scope(user, shop, market);
  try {
    return decryptWithKey(ciphertext, encryptionKey(), owner);
  } catch {
    const previous = process.env.AUTO_REPLY_LEGACY_READ_KEY?.trim();
    if (!previous || ciphertext.startsWith("v2.") || !process.env.AUTO_REPLY_SECRETS_KEY?.trim()) {
      throw new Error("Cannot open marketplace connection");
    }
    return decryptWithKey(ciphertext, deriveKey(previous), owner);
  }
}

export type MarketplaceSecretRow = {
  user_id: string;
  shop_id: string;
  marketplace_id: AutoRepliesMarketplaceId;
  api_key_ciphertext: string;
  client_id?: string | null;
  campaign_id?: string | null;
  business_id?: string | null;
};

export async function upsertMarketplaceSecrets(
  supabase: SupabaseClient,
  userId: string,
  entries: Array<{
    shopId: string;
    marketplaceId: AutoRepliesMarketplaceId;
    apiKey: string;
    clientId?: string | null;
    campaignId?: string | null;
    businessId?: string | null;
  }>
): Promise<void> {
  const now = new Date().toISOString();
  for (const entry of entries) {
    if (isSellerHubSecretShopId(entry.shopId)) {
      throw new Error("Seller Hub shop_id is reserved and cannot be written by auto-replies");
    }
    const token = entry.apiKey.trim();
    if (isStoredRef(token)) continue;
    if (entry.marketplaceId === "wildberries" && token && wbConnectionError(token)) throw new Error("Unsupported token type");
    if (!token) {
      const { error } = await supabase
        .from("auto_reply_marketplace_secrets")
        .delete()
        .eq("user_id", userId)
        .eq("shop_id", entry.shopId)
        .eq("marketplace_id", entry.marketplaceId);
      if (error) throw new Error("Connection removal failed");
      continue;
    }
    const { error } = await supabase.from("auto_reply_marketplace_secrets").upsert(
      {
        user_id: userId,
        shop_id: entry.shopId,
        marketplace_id: entry.marketplaceId,
        api_key_ciphertext: encryptAutoReplySecret(token, scope(userId, entry.shopId, entry.marketplaceId)),
        client_id: entry.clientId ?? null,
        campaign_id: entry.campaignId ?? null,
        business_id: entry.businessId ?? null,
        updated_at: now,
      },
      { onConflict: "user_id,shop_id,marketplace_id" }
    );
    if (error) throw new Error("Connection save failed");
  }
}

export async function listMarketplaceSecretsForUser(
  supabase: SupabaseClient,
  userId: string
): Promise<Array<{ shopId: string; marketplaceId: AutoRepliesMarketplaceId; apiKey: string; clientId?: string; campaignId?: string; businessId?: string }>> {
  const { data, error } = await supabase
    .from("auto_reply_marketplace_secrets")
    .select("shop_id, marketplace_id, api_key_ciphertext, client_id, campaign_id, business_id")
    .eq("user_id", userId)
    .neq("shop_id", SELLER_HUB_WB_SHOP_ID);

  if (error) {
    if (/does not exist|relation.*auto_reply_marketplace_secrets/i.test(error.message)) {
      return [];
    }
    throw error;
  }

  const rows = ((data ?? []) as MarketplaceSecretRow[]).filter(
    (row) => !isSellerHubSecretShopId(row.shop_id),
  );
  const out: Array<{
    shopId: string;
    marketplaceId: AutoRepliesMarketplaceId;
    apiKey: string;
    clientId?: string;
    campaignId?: string;
    businessId?: string;
  }> = [];

  for (const row of rows) {
    try {
      const apiKey = decryptAutoReplySecret(row.api_key_ciphertext, userId, row.shop_id, row.marketplace_id);
      out.push({
        shopId: row.shop_id,
        marketplaceId: row.marketplace_id as AutoRepliesMarketplaceId,
        apiKey,
        clientId: row.client_id ?? undefined,
        campaignId: row.campaign_id ?? undefined,
        businessId: row.business_id ?? undefined,
      });
      if (process.env.MARKETPLACE_UPGRADE_ON_READ === "1" && !row.api_key_ciphertext.startsWith("v2.")) {
        const reencrypted = encryptAutoReplySecret(apiKey, scope(userId, row.shop_id, row.marketplace_id));
        await supabase
          .from("auto_reply_marketplace_secrets")
          .update({ api_key_ciphertext: reencrypted, updated_at: new Date().toISOString() })
          .eq("user_id", userId)
          .eq("shop_id", row.shop_id)
          .eq("marketplace_id", row.marketplace_id)
          .eq("api_key_ciphertext", row.api_key_ciphertext);
      }
    } catch {
      console.error("[auto-reply] connection unavailable");
    }
  }
  return out;
}
