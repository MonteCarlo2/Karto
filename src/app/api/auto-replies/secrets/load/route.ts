import { storedRef } from "@/lib/auto-replies/stored-ref";
import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { requireAutoRepliesUser } from "@/lib/auto-replies/api-auth";
import { SELLER_HUB_WB_SHOP_ID } from "@/lib/seller-hub/wb-token";

/** Only account-scoped references leave the server. */
export async function GET(request: NextRequest) {
  const auth = await requireAutoRepliesUser(request);
  if (!auth.user) {
    return NextResponse.json({ success: false, error: auth.error }, { status: auth.status });
  }

  try {
    const user = auth.user.id;
    // Restoring the interface never needs to read or decrypt any key.
    const { data, error } = await createServerClient().from("auto_reply_marketplace_secrets")
      .select("shop_id, marketplace_id, client_id, campaign_id, business_id")
      .eq("user_id", user)
      .neq("shop_id", SELLER_HUB_WB_SHOP_ID);
    if (error) throw new Error();
    return NextResponse.json({
      success: true,
      entries: (data ?? []).map(row => ({
        shopId: row.shop_id,
        marketplaceId: row.marketplace_id,
        apiKey: storedRef(user, row.shop_id, row.marketplace_id),
        clientId: row.client_id,
        campaignId: row.campaign_id,
        businessId: row.business_id,
      })),
    });
  } catch {
    return NextResponse.json({ success: false, error: "Не удалось загрузить подключения." }, { status: 503 });
  }
}
