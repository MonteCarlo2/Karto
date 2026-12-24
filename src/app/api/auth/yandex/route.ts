import { randomUUID } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { getYandexRedirectUri } from "@/lib/auth/yandex-redirect-uri";
import { acceptedRegistrationDocuments } from "@/lib/auth/registration-consent";
import { parseBuy, type BuyIntent } from "@/lib/seller-hub/tariffs/buy-intent";

async function start(request: NextRequest, documents: unknown, buy: BuyIntent | null) {
  const configured = process.env.NEXT_PUBLIC_APP_URL?.trim();
  const base = process.env.NODE_ENV === "production" && configured
    ? new URL(configured).origin
    : request.nextUrl.origin;
  const redirectUri = getYandexRedirectUri(base);
  const clientId = process.env.YANDEX_CLIENT_ID;
  if (!clientId || new URL(redirectUri).origin !== base) {
    return NextResponse.json({ error: "Вход через Яндекс сейчас недоступен." }, { status: 503 });
  }
  const state = randomUUID();
  const params = new URLSearchParams({
    response_type: "code",
    client_id: clientId,
    redirect_uri: redirectUri,
    scope: "login:email login:info",
    state,
  });
  const response = NextResponse.json({ url: "https://oauth.yandex.ru/authorize?" + params });
  response.cookies.set("karto_yandex_oauth", JSON.stringify({ state, documents, buy, expiresAt: Date.now() + 600_000 }), {
    httpOnly: true, sameSite: "lax", secure: new URL(base).protocol === "https:",
    maxAge: 600, path: "/api/auth",
  });
  return response;
}

export async function POST(request: NextRequest) {
  const body = await request.json().catch(() => null);
  const registration = body?.register === true;
  if (registration && !acceptedRegistrationDocuments(body?.documents)) {
    return NextResponse.json({ error: "Для регистрации примите условия и подтвердите согласие на обработку данных." }, { status: 400 });
  }
  return start(request, registration ? body.documents : null, parseBuy(body?.buy));
}
