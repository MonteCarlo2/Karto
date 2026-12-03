import { NextRequest, NextResponse } from "next/server";
import { writeWbCard, type CardPatch } from "@/lib/seller-hub/card-write";
import { requireSellerHubWbToken } from "@/lib/seller-hub/wb-token-http";

import { withSyncInvalidation } from "@/lib/seller-hub/sync/invalidate";
export const maxDuration = 60;

async function handlePost(request: NextRequest) {
  const access = await requireSellerHubWbToken(request);
  if (!access.ok) return access.response;

  let body: Partial<CardPatch>;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ ok: false, error: "Нужен JSON" }, { status: 400 });
  }

  const nmId = Number(body.nmId);
  if (!Number.isFinite(nmId)) {
    return NextResponse.json({ ok: false, error: "Нужен артикул WB" }, { status: 400 });
  }

  const result = await writeWbCard(access.token, { ...body, nmId });
  return result.ok ? NextResponse.json({ ok: true }) : NextResponse.json({ ok: false, error: result.error, code: result.code }, { status: result.status });
}

/** После изменения в кабинете серверный снимок устарел: помечаем источники, воркер перечитает их в ближайшую минуту. */
export const POST = withSyncInvalidation(handlePost, ["base"]);
