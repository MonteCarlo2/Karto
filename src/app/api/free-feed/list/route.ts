import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { apiUnauthorizedResponse, requireApiUser } from "@/lib/auth/require-api-user";

function emptyOkResponse(details?: { degraded?: boolean; message?: string }) {
  return NextResponse.json({
    success: true,
    data: [] as unknown[],
    ...details,
  });
}

/**
 * Загрузка ленты свободной генерации пользователя
 */
export async function GET(request: NextRequest) {
  // Каждый видит только свою ленту.
  const auth = await requireApiUser(request);
  if (!auth.user) return apiUnauthorizedResponse(auth);

  let supabase: ReturnType<typeof createServerClient>;
  try {
    supabase = createServerClient();
  } catch (e: unknown) {
    const msg = e instanceof Error ? e.message : String(e);
    console.error("[free-feed/list] Серверный Supabase не настроен:", msg);
    return emptyOkResponse({
      degraded: true,
      message: "База недоступна (проверьте .env.local). Лента из localStorage.",
    });
  }

  try {
    const { searchParams } = new URL(request.url);
    const onlyFavorites = searchParams.get("favorites") === "true";

    let query = supabase
      .from("free_generation_feed")
      .select("*")
      .eq("user_id", auth.user.id)
      .order("created_at", { ascending: false });

    if (onlyFavorites) {
      query = query.eq("is_favorite", true);
    }

    const { data, error } = await query;

    if (error) {
      console.error("❌ Ошибка загрузки ленты free_generation_feed:", error);
      return emptyOkResponse({
        degraded: true,
        message: error.message ?? "Ошибка БД при чтении ленты",
      });
    }

    return NextResponse.json({
      success: true,
      data: data || [],
    });
  } catch (error: unknown) {
    console.error("Ошибка API (list free feed):", error);
    const msg = error instanceof Error ? error.message : String(error);
    return emptyOkResponse({
      degraded: true,
      message: msg || "Внутренняя ошибка сервера",
    });
  }
}
