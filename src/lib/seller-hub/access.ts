import type { NextRequest } from "next/server";
import { requireAutoRepliesUser } from "@/lib/auto-replies/api-auth";

/** Агент доступен авторизованным пользователям. */
type Env = Record<string, string | undefined>;

export function sellerHubAllowedIds(env: Env = process.env): string[] {
  return (env.SELLER_HUB_ALLOWED_USER_IDS ?? "").split(",").map((id) => id.trim()).filter(Boolean);
}

export function isSellerHubAllowed(userId: string, env: Env = process.env): boolean {
  void env;
  return Boolean(userId);
}

/** Проверяем авторизацию для маршрутов кабинета. */
export async function requireSellerHubUser(request: NextRequest) {
  const auth = await requireAutoRepliesUser(request);
  if (!auth.user) return auth;

  return auth;
}
