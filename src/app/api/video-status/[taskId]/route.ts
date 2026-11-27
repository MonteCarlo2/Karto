import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { checkVideoTaskStatus, saveVideoToSupabase } from "@/lib/services/wavespeed-video";
import { refundVideoCharge } from "@/lib/services/video-charges";
import { getCreditBalance } from "@/lib/credits";
import { getFlowSessionCredits } from "@/lib/flow/flow-session-credits";

/**
 * Проверка статуса задачи видео-генерации.
 * GET /api/video-status/:taskId
 *
 * Ответ:
 *   { status: "processing" }
 *   { status: "success", videoUrl: "https://..." }
 *   { status: "failed", error: "..." }
 */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ taskId: string }> }
) {
  try {
    // ── Авторизация (лёгкая проверка токена) ─────────────────────────────────
    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Требуется авторизация" },
        { status: 401 }
      );
    }

    const supabase = createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Неверный токен" },
        { status: 401 }
      );
    }

    const { taskId } = await params;
    if (!taskId) {
      return NextResponse.json(
        { success: false, error: "taskId обязателен" },
        { status: 400 }
      );
    }

    // ── Запрашиваем статус ──────────────────────────────────────────────
    // Обрыв связи с сервисом — ещё не провал: задача идёт, спросим позже.
    const result = await checkVideoTaskStatus(taskId).catch((e: unknown) => {
      console.warn("[video-status] сервис не ответил:", e instanceof Error ? e.message : e);
      return { status: "processing" as const, videoUrl: undefined, failMsg: undefined, mute: undefined };
    });

    if (result.status === "success" && result.videoUrl) {
      // Сохраняем видео в Supabase Storage для постоянного хранения
      const permanentUrl = await saveVideoToSupabase(result.videoUrl, user.id, { mute: result.mute });
      return NextResponse.json({
        success: true,
        status: "success",
        videoUrl: permanentUrl,
      });
    }

    if (result.status === "failed") {
      const normalized = (result.failMsg || "").toLowerCase();

      // Английские ответы сервиса клиенту не показываем
      let userMessage = "Видео не получилось. Попробуйте ещё раз или измените описание.";
      if (/sensitive|policy|safety|nsfw|moderation|flagged/.test(normalized)) {
        userMessage = "Модель отклонила запрос по правилам безопасности. Попробуйте другое фото или описание.";
      } else if (normalized.includes("rate limit") || normalized.includes("too many")) {
        userMessage = "Слишком много запросов к модели. Попробуйте повторить позже.";
      }

      // Видео не вышло — возвращаем списанное (один раз) и сообщаем новый остаток.
      const refunded = await refundVideoCharge(taskId, user.id);
      let balance: Record<string, number> = {};
      if (refunded > 0) {
        userMessage += " Кредиты вернули.";
        const { data: charge } = await supabase.from("video_task_charges").select("kind, session_id").eq("task_id", taskId).maybeSingle();
        if (charge?.kind === "flow" && charge.session_id) {
          const flow = await getFlowSessionCredits(supabase as never, String(charge.session_id));
          if (flow) balance = { credits_remaining: flow.credits_remaining, credits_total: flow.credits_total };
        } else {
          balance = { creditBalance: await getCreditBalance(supabase as never, user.id) };
        }
      }

      return NextResponse.json({
        success: true,
        status: "failed",
        error: userMessage,
        ...balance,
      });
    }

    // processing
    return NextResponse.json({ success: true, status: "processing" });
  } catch (error: any) {
    console.error("❌ [video-status] Ошибка:", error);
    return NextResponse.json(
      {
        success: false,
        status: "failed",
        error: "Ошибка проверки статуса. Попробуйте снова.",
        details: error.message,
      },
      { status: 500 }
    );
  }
}
