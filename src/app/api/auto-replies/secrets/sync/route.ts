import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { requireAutoRepliesUser } from "@/lib/auto-replies/api-auth";
import { upsertMarketplaceSecrets } from "@/lib/auto-replies/server-secrets";
import type { AutoRepliesMarketplaceId } from "@/lib/auto-replies/types";

const VALID_MP = new Set<AutoRepliesMarketplaceId>(["wildberries", "ozon", "yandex"]);

export async function POST(request: NextRequest) {
  const auth = await requireAutoRepliesUser(request);
  if (!auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  let body: {
    entries?: Array<{
      shopId?: string;
      marketplaceId?: string;
      apiKey?: string;
      clientId?: string | null;
      campaignId?: string | null;
      businessId?: string | null;
    }>;
  };

  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ success: false, error: "Нужен JSON" }, { status: 400 });
  }

  // Saving requires provider verification. This endpoint only disconnects existing shops.
  if (!Array.isArray(body?.entries) || body.entries.length > 100 ||
      body.entries.some(e => !e || typeof e.apiKey !== "string" || !VALID_MP.has(e.marketplaceId as AutoRepliesMarketplaceId) || e.apiKey.trim() !== "" || typeof e.shopId !== "string" || !e.shopId.trim() || e.shopId.trim() === "seller-hub")) {
    return NextResponse.json({ success: false, error: "Проверьте данные подключения." }, { status: 400 });
  }
  const entries = body.entries.map(e => ({
    shopId: e.shopId!.trim(),
    marketplaceId: e.marketplaceId as AutoRepliesMarketplaceId,
    apiKey: "",
  }));
  try {
    await upsertMarketplaceSecrets(createServerClient(), auth.user.id, entries);
    return NextResponse.json({ success: true, stored: 0 });
  } catch {
    return NextResponse.json({ success: false, error: "Не удалось отключить магазин. Повторите попытку." }, { status: 503 });
  }
}
