import { NextRequest, NextResponse } from "next/server";
import { requireSellerHubUser } from "@/lib/seller-hub/access";
import { isAdminStatsEmail } from "@/lib/admin/stats-access";
import { createServerClient } from "@/lib/supabase/server";
import { sellerHubSecretsKey } from "@/lib/seller-hub/wb-token";
import { saveSandboxToken } from "@/lib/services/wildberries/sandbox-vault";
import { supabaseSandboxSecretStore } from "@/lib/services/wildberries/sandbox-vault-store";
import { createWildberriesSandboxFetch } from "@/lib/services/wildberries/sandbox-transport";
import { loadSandboxCatalog } from "@/lib/services/wildberries/sandbox-catalog";

const headers = { "Cache-Control": "no-store", "X-Content-Type-Options": "nosniff" };

export async function GET(request: NextRequest) {
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Настройка пока доступна только локально." }, { status: 403, headers });
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status, headers });
  if (!isAdminStatsEmail(auth.user.email)) return NextResponse.json({ error: "У этого аккаунта нет доступа к настройке демо." }, { status: 403, headers });
  return NextResponse.json({ ok: true }, { headers });
}

export async function POST(request: NextRequest) {
  // Пока не готова защита публичного демо от злоупотреблений, настройка доступна только локально.
  if (process.env.NODE_ENV === "production") return NextResponse.json({ error: "Настройка пока доступна только локально." }, { status: 403, headers });
  const auth = await requireSellerHubUser(request);
  if (!auth.user) return NextResponse.json({ error: auth.error }, { status: auth.status, headers });
  if (!isAdminStatsEmail(auth.user.email)) return NextResponse.json({ error: "У этого аккаунта нет доступа к настройке демо." }, { status: 403, headers });
  const origin = request.headers.get("origin");
  if (!origin || origin !== request.nextUrl.origin || !["localhost", "127.0.0.1", "[::1]"].includes(request.nextUrl.hostname)) return NextResponse.json({ error: "Откройте страницу локально." }, { status: 403, headers });
  const secret = sellerHubSecretsKey();
  if (!secret) return NextResponse.json({ error: "Хранилище ещё не настроено." }, { status: 503, headers });
  const body = await request.json().catch(() => null) as { token?: unknown } | null;
  if (typeof body?.token !== "string" || body.token.length > 8192) return NextResponse.json({ error: "Укажите тестовый токен WB." }, { status: 400, headers });
  try {
    const store = supabaseSandboxSecretStore(createServerClient());
    const result = await saveSandboxToken(auth.user.id, body.token, secret, store, async token => {
      await loadSandboxCatalog(createWildberriesSandboxFetch(token));
    });
    return NextResponse.json({ ok: true, expiresAt: result.expiresAt }, { headers });
  } catch {
    return NextResponse.json({ error: "Не удалось подключить тестовый токен. Проверьте его тип, доступ к товарам и доступность песочницы WB." }, { status: 400, headers });
  }
}
