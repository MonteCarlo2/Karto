import { NextRequest, NextResponse } from "next/server";
import { requireApiUser } from "@/lib/auth/require-api-user";
import { requireSellerHubUser } from "@/lib/seller-hub/access";
import { createServerClient } from "@/lib/supabase/server";
import { actionTarget, brandCreationId, reserveAction, reserveBrand, reserveTool, type Reservation } from "./guard";
import type { BrandStep } from "./limits";

/** Обёртки маршрутов: сначала норма тарифа, потом сама работа. Сбой проверки тарифа услугу не отключает. */

type Handler = (request: NextRequest) => Promise<Response>;

const refuse = (r: Extract<Reservation, { ok: false }>) => NextResponse.json({ ok: false, success: false, error: r.message, message: r.message, outcome: "failed", code: "TARIFF_LIMIT" }, { status: r.status });

async function succeeded(res: Response): Promise<boolean> {
  if (!res.ok) return false;
  const body = (await res.clone().json().catch(() => null)) as { ok?: boolean; success?: boolean } | null;
  return body?.ok !== false && body?.success !== false;
}

async function guarded(request: NextRequest, handler: Handler, reserve: () => Promise<Reservation>): Promise<Response> {
  let reservation: Reservation | null = null;
  try {
    reservation = await reserve();
  } catch (error) {
    console.error("[tariffs] проверка нормы не удалась:", error instanceof Error ? error.message : error);
  }
  if (reservation && !reservation.ok) return refuse(reservation);
  let success = false;
  try {
    const res = await handler(request);
    success = await succeeded(res);
    return res;
  } finally {
    if (reservation?.ok) await reservation.done(success).catch((e) => console.error("[tariffs] норма не закрыта:", e instanceof Error ? e.message : e));
  }
}

/** SEO-описания. Без входа в аккаунт маршрут работает как раньше. */
export function withTariffTool(tool: "seo", handler: Handler): Handler {
  return async (request) => {
    const auth = await requireApiUser(request).catch(() => null);
    if (!auth?.user) return handler(request);
    const userId = auth.user.id;
    return guarded(request, handler, () => reserveTool(createServerClient(), userId, tool));
  };
}

/** Названия и логотип: общее создание бренда, его номер приходит заголовком. */
export function withTariffBrand(step: BrandStep, handler: Handler): Handler {
  return async (request) => {
    const auth = await requireApiUser(request).catch(() => null);
    if (!auth?.user) return handler(request);
    const userId = auth.user.id;
    const creation = brandCreationId(request.headers.get("x-brand-creation"), Date.now());
    return guarded(request, handler, () => reserveBrand(createServerClient(), userId, step, creation));
  };
}

/** Изменение цены или рекламы кнопкой. */
export function withTariffAction(kind: string, handler: Handler): Handler {
  return async (request) => {
    const auth = await requireSellerHubUser(request);
    if (!auth.user) return handler(request);
    const userId = auth.user.id;
    const body = await request.clone().json().catch(() => null);
    const { target, amount } = actionTarget(kind, body);
    return guarded(request, handler, () => reserveAction(createServerClient(), userId, target, amount));
  };
}
