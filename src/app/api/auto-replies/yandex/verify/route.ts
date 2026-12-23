import { resolveMarketplaceKey } from "@/lib/auto-replies/resolve-key";
import { NextRequest, NextResponse } from "next/server";
import { parseApiKey, requireAutoRepliesUser } from "@/lib/auto-replies/api-auth";
import {
  cooldownRetryAfterSec,
  getCachedYandexVerify,
  getYandexVerifyCooldown,
  setCachedYandexVerify,
  setYandexVerifyCooldown,
  yandexCredentialsKey,
} from "@/lib/services/yandex/server-cache";
import { parseYandexCredentials, verifyYandexCredentials, YandexApiError } from "@/lib/services/yandex/client";
import { createServerClient } from "@/lib/supabase/server";
import { persistServerMarketplaceSecret } from "@/lib/auto-replies/persist-server-marketplace-secret";

export const runtime = "nodejs";
export const maxDuration = 30;

const VERIFY_OK_TTL_MS = 30 * 60 * 1000;
const VERIFY_429_COOLDOWN_SEC = 2 * 60;

function scheduleYandexSecretPersist(
  userId: string,
  parsed: { apiKey: string; campaignId: string; businessId?: string },
  shopId?: string
) {
  const supabase = createServerClient();
  return persistServerMarketplaceSecret(supabase, userId, {
    shopId,
    marketplaceId: "yandex",
    apiKey: parsed.apiKey,
    campaignId: parsed.campaignId,
    businessId: parsed.businessId ?? null,
  });
}

function saveFailure() {
  return NextResponse.json({ ok: false, error: "Не удалось сохранить подключение. Повторите попытку." }, { status: 503 });
}

export async function POST(request: NextRequest) {
  const auth = await requireAutoRepliesUser(request);
  if (!auth.user) {
    return NextResponse.json({ error: auth.error }, { status: auth.status });
  }

  let body: {
    apiKey?: string;
    campaignId?: string;
    businessId?: string;
    sellerNameHint?: string | null;
    shopId?: string;
  };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Нужен JSON-тело запроса" }, { status: 400 });
  }

  const resolved = await resolveMarketplaceKey(auth.user.id, "yandex", body);
  if (resolved.error) return NextResponse.json({ success: false, error: resolved.error }, { status: resolved.status });

  const parsed = parseYandexCredentials({
    apiKey: parseApiKey(resolved.key),
    campaignId: body.campaignId,
    businessId: body.businessId,
  });
  if (!parsed) {
    return NextResponse.json({ error: "Укажите токен и Campaign ID Яндекс Маркета" }, { status: 400 });
  }

  const cacheKey = yandexCredentialsKey(parsed.apiKey, parsed.campaignId);
  const cooldown = getYandexVerifyCooldown(cacheKey);
  if (cooldown) {
    return NextResponse.json(
      {
        ok: false,
        error: `${cooldown.message} Повтор через ~${Math.ceil(cooldownRetryAfterSec(cooldown) / 60)} мин.`,
        retryAfterSec: cooldownRetryAfterSec(cooldown),
      },
      { status: 429 }
    );
  }

  const cached = getCachedYandexVerify<{
    sellerName: string;
    businessId: string;
    campaignId: string;
    unansweredCount: number;
    processedCount: number;
  }>(cacheKey);
  if (cached) {
    if (!resolved.stored && !(await scheduleYandexSecretPersist(
      auth.user.id,
      { apiKey: parsed.apiKey, campaignId: cached.campaignId, businessId: cached.businessId },
      body.shopId
    )).ok) return saveFailure();
    return NextResponse.json({
      ok: true,
      ...cached,
      verifiedAt: new Date().toISOString(),
      cached: true,
    });
  }

  try {
    const result = await verifyYandexCredentials(parsed, body.sellerNameHint);
    setCachedYandexVerify(cacheKey, result, VERIFY_OK_TTL_MS);

    const supabase = createServerClient();
    const persisted = resolved.stored ? { ok: true, error: undefined } : await persistServerMarketplaceSecret(supabase, auth.user.id, {
      shopId: body.shopId,
      marketplaceId: "yandex",
      apiKey: parsed.apiKey,
      campaignId: result.campaignId,
      businessId: result.businessId,
    });
    if (!persisted.ok) return saveFailure();

    return NextResponse.json({
      ok: true,
      sellerName: result.sellerName,
      businessId: result.businessId,
      campaignId: result.campaignId,
      unansweredCount: result.unansweredCount,
      processedCount: result.processedCount,
      verifiedAt: new Date().toISOString(),
    });
  } catch (e) {
    const message =
      e instanceof YandexApiError ? e.message : e instanceof Error ? e.message : "Не удалось проверить подключение";

    const status = e instanceof YandexApiError && e.status >= 400 && e.status < 500 ? e.status : 502;

    if (status === 429) {
      setYandexVerifyCooldown(cacheKey, VERIFY_429_COOLDOWN_SEC, "Яндекс Маркет временно ограничивает запросы.");
    }

    return NextResponse.json(
      {
        ok: false,
        error: message,
        retryAfterSec: status === 429 ? VERIFY_429_COOLDOWN_SEC : undefined,
      },
      { status }
    );
  }
}
