import { NextRequest, NextResponse } from "next/server";
import { createServerClient } from "@/lib/supabase/server";
import { generationErrorToClient } from "@/lib/services/generation-errors";
import { getFreeGenImageProvider } from "@/lib/services/free-gen-provider";
import { generateWithEvolinkGemini } from "@/lib/services/evolink-images";
import { generateWaveSpeedImage } from "@/lib/services/wavespeed-images";
import { CREDIT_PHOTO_4K } from "@/lib/credits-pricing";
import { saveFreeImageToFeed } from "@/lib/services/free-feed";
import { generateFlowImage, isFlowMockImagesEnabled } from "@/lib/services/flow-image-generation";

/** Подсказки для разных вариантов одного запроса: чтобы 2–4 кадра не получались одинаковыми. */
const VARIATION_HINTS = [
  "Композиция по центру, прямой ракурс, мягкий ровный свет.",
  "Другой ракурс: вид под углом три четверти, выразительные боковые тени.",
  "Другая композиция: крупнее план, предмет смещён от центра, больше воздуха и глубины.",
  "Другое настроение: иное освещение и цветовая гамма фона, атмосфера отличается от остальных вариантов.",
];
import { addCredits, consumeCredits, getCreditBalance, migrateLegacyCreativeToCredits } from "@/lib/credits";

/**
 * Свободная генерация изображений — списание CREDIT_PHOTO_4K кредитов.
 */
export async function POST(request: NextRequest) {
  const tRequest = Date.now();
  const provider = getFreeGenImageProvider();

  if (provider === "wavespeed") {
    if (!process.env.WAVESPEED_API_KEY?.trim()) {
      console.error("[generate-free] WAVESPEED_API_KEY не настроен");
      return NextResponse.json({ success: false, error: "Генерация временно недоступна. Кредиты не списаны." }, { status: 500 });
    }
  } else if (!(process.env.EVOLINK_API_KEY?.trim() || process.env.WAVESPEED_API_KEY?.trim())) {
    console.error("[generate-free] EVOLINK_API_KEY не настроен");
    return NextResponse.json({ success: false, error: "Генерация временно недоступна. Кредиты не списаны." }, { status: 500 });
  }

  /** Возврат кредитов: один раз и только если они уже списаны. Любая ошибка после списания возвращает деньги клиенту. */
  let refund: (() => Promise<void>) | null = null;

  try {
    const authHeader = request.headers.get("authorization");
    const token = authHeader?.startsWith("Bearer ") ? authHeader.slice(7).trim() : null;
    if (!token) {
      return NextResponse.json(
        { success: false, error: "Войдите в аккаунт для генерации" },
        { status: 401 }
      );
    }
    const supabase = createServerClient();
    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) {
      return NextResponse.json(
        { success: false, error: "Войдите в аккаунт для генерации" },
        { status: 401 }
      );
    }

    // Тело читаем ДО списания кредитов: битый или обрезанный запрос не должен стоить клиенту денег.
    let body: {
      prompt?: string;
      aspectRatio?: string;
      referenceImages?: unknown;
      variationIndex?: number;
      variationTotal?: number;
      saveToFeed?: boolean;
      visiblePrompt?: string | null;
    };
    try {
      body = await request.json();
    } catch {
      return NextResponse.json(
        { success: false, error: "Запрос не дошёл до сервера целиком (возможно, слишком большое фото). Уменьшите изображение и попробуйте снова. Кредиты не списаны.", code: "REQUEST_TOO_LARGE" },
        { status: 413 }
      );
    }
    const { prompt, aspectRatio = "3:4", referenceImages, variationIndex = 0, variationTotal = 1, saveToFeed = false, visiblePrompt = null } = body;
    if (!prompt || !prompt.trim()) {
      return NextResponse.json(
        { success: false, error: "Требуется промпт для генерации" },
        { status: 400 }
      );
    }

    const total = Math.min(4, Math.max(1, Math.round(Number(variationTotal) || 1)));
    const index = Math.min(total - 1, Math.max(0, Math.round(Number(variationIndex) || 0)));
    const providerPrompt =
      total > 1 ? `${prompt.trim()}\n\nЭто вариант ${index + 1} из ${total}, он должен заметно отличаться от остальных. ${VARIATION_HINTS[index]}` : prompt.trim();

    // Локальный тестовый режим (только разработка): рисуем заглушку, кредиты не трогаем и в базу не пишем
    if (isFlowMockImagesEnabled()) {
      await new Promise((r) => setTimeout(r, 2500 + index * 900));
      const mock = await generateFlowImage(providerPrompt, [], aspectRatio);
      return NextResponse.json({
        success: true,
        mock: true,
        imageUrl: mock.imageUrl,
        referenceUsed: true,
        saved: false,
        creditsCharged: 0,
        creditBalance: await getCreditBalance(supabase as any, user.id),
      });
    }

    await migrateLegacyCreativeToCredits(supabase as any, user.id);
    const balance = await getCreditBalance(supabase as any, user.id);
    if (balance < CREDIT_PHOTO_4K) {
      return NextResponse.json(
        {
          success: false,
          error: `Недостаточно кредитов. Нужно ${CREDIT_PHOTO_4K}, доступно: ${balance}. Купите пакет на главной.`,
          code: "INSUFFICIENT_CREDITS",
          creditBalance: balance,
          creditsRequired: CREDIT_PHOTO_4K,
        },
        { status: 403 }
      );
    }

    const { ok: debited, error: debitErr } = await consumeCredits(
      supabase as any,
      user.id,
      CREDIT_PHOTO_4K
    );
    if (!debited) {
      return NextResponse.json(
        {
          success: false,
          error:
            debitErr === "insufficient_balance"
              ? "Недостаточно кредитов. Купите пакет на главной."
              : "Не удалось списать кредиты. Попробуйте ещё раз.",
          code: "INSUFFICIENT_CREDITS",
        },
        { status: 403 }
      );
    }

    // После списания любая ошибка возвращает кредиты (один раз).
    let refunded = false;
    refund = async () => {
      if (refunded) return;
      refunded = true;
      await addCredits(supabase as any, user.id, CREDIT_PHOTO_4K);
    };

    console.log(`🎨 [FREE GENERATION] Старт (провайдер: ${provider})…`);
    console.log("📝 Промпт:", prompt);
    console.log("📐 Соотношение сторон:", aspectRatio);
    console.log(
      "🖼️ Количество референсов:",
      Array.isArray(referenceImages) ? referenceImages.length : 0
    );

    // Готовим референсы (передаем до 4, как в UI)
    let imageInput: string | string[] | undefined = undefined;
    if (Array.isArray(referenceImages) && referenceImages.length > 0) {
      imageInput = referenceImages.slice(0, 4); // ограничимся 4, как в UI
    }

    console.log(`⏱️ [FREE] до вызова провайдера (${provider}), с начала запроса: ${Date.now() - tRequest} ms`);

    let generatedImageUrl: string;
    let referenceUsed: boolean;

    try {
      if (provider === "evolink") {
        const out = await generateWithEvolinkGemini(
          providerPrompt,
          imageInput as string[] | undefined,
          aspectRatio
        );
        generatedImageUrl = out.imageUrl;
        referenceUsed = out.referenceUsed;
      } else {
        const out = await generateWaveSpeedImage(
          providerPrompt,
          imageInput as string[] | undefined,
          aspectRatio
        );
        generatedImageUrl = out.imageUrl;
        referenceUsed = out.referenceUsed;
      }
    } catch (genErr) {
      throw genErr;
    }

    console.log("✅ [FREE GENERATION] Генерация завершена");
    console.log("🔗 URL:", generatedImageUrl);

    const savedUrl = saveToFeed
      ? await saveFreeImageToFeed(supabase as any, {
          userId: user.id,
          imageUrl: generatedImageUrl,
          prompt: typeof visiblePrompt === "string" && visiblePrompt.trim() ? visiblePrompt.trim() : prompt.trim(),
          aspectRatio,
        })
      : null;

    const newBalance = await getCreditBalance(supabase as any, user.id);

    return NextResponse.json({
      success: true,
      saved: Boolean(savedUrl),
      imageUrl: savedUrl ?? generatedImageUrl,
      referenceUsed: !!referenceUsed,
      creditsCharged: CREDIT_PHOTO_4K,
      creditBalance: newBalance,
    });

  } catch (error: any) {
    console.error("❌ [FREE GENERATION] Ошибка:", error);
    try {
      await refund?.();
    } catch (refundErr) {
      console.error("[generate-free] Не удалось вернуть кредиты:", refundErr);
    }
    const { message, code } = generationErrorToClient(error);
    const status = code === "CONTENT_FILTER" ? 422 : 500;
    return NextResponse.json(
      {
        success: false,
        error: message,
        ...(code ? { code } : {}),
      },
      { status }
    );
  }
}
