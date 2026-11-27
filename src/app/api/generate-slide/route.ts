import { NextRequest, NextResponse } from "next/server";
import { generateFlowImage, isFlowImageProviderConfigured } from "@/lib/services/flow-image-generation";
import { ContentFilteredError, generationErrorToClient } from "@/lib/services/generation-errors";
import { createServerClient } from "@/lib/supabase/server";
import { getVisualQuota } from "@/lib/services/visual-generation-quota";
import {
  consumeFlowSessionCredits,
  refundFlowSessionCredits,
  getFlowSessionCredits,
} from "@/lib/flow/flow-session-credits";
import { photoCreditCost } from "@/lib/credits-pricing";
import { ensureWaveSpeedReferenceUrlWithFallback } from "@/lib/flow/resolve-flow-reference";
import {
  runSlideGenerationRace,
  SLIDE_GENERATION_CHECKPOINT_MS,
  SLIDE_GENERATION_MAX_WAIT_MS,
} from "@/lib/flow/slide-generation-race";
import { getSessionImageResolution } from "@/lib/demo-flow-server";
import { logFlowSessionStart } from "@/lib/flow/flow-generation-log";
import { requireApiUser, apiUnauthorizedResponse } from "@/lib/auth/require-api-user";
import {
  flowSessionAccessResponse,
  requireFlowSessionAccess,
} from "@/lib/flow/require-flow-session-access";

export const maxDuration = 600;

/**
 * Генерация слайда для серии карточек
 * Использует тот же товар (референс из первого слайда), но с новой обстановкой/сценарием
 */
export async function POST(request: NextRequest) {
  // Возврат списанного, если генерация не удалась.
  let refund: (() => Promise<unknown>) | null = null;
  // Проверяем наличие API ключа
  if (!isFlowImageProviderConfigured()) {
    return NextResponse.json({
      success: false,
      error: "WAVESPEED_API_KEY не настроен",
      details: "Добавьте WAVESPEED_API_KEY в файл .env.local (генерация Потока на WaveSpeed)",
    }, { status: 500 });
  }

  try {
    const body = await request.json();
    
    const {
      sessionId,
      productName,
      productPhotoUrl,
      referenceImageUrl, // Карточка (для обстановки при чекбоксе; иначе запасной референс)
      environmentImageUrl, // Карточка как фон, если включён «Использовать обстановку»
      userPrompt,
      scenario,
      aspectRatio,
    } = body;

    // Проверяем обязательные поля
    if (!productName) {
      return NextResponse.json(
        { success: false, error: "Требуется название товара" },
        { status: 400 }
      );
    }

    if (!referenceImageUrl && !productPhotoUrl) {
      return NextResponse.json(
        { success: false, error: "Требуется референсное изображение" },
        { status: 400 }
      );
    }
    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: "sessionId обязателен для генерации визуала" },
        { status: 400 }
      );
    }

    const supabase = createServerClient();
    const auth = await requireApiUser(request);
    if (!auth.user) {
      return apiUnauthorizedResponse(auth);
    }
    const sessionAccess = await requireFlowSessionAccess(supabase as any, auth.user.id, sessionId);
    if (!sessionAccess.ok) {
      return NextResponse.json(flowSessionAccessResponse(sessionAccess), {
        status: sessionAccess.status,
      });
    }
    await logFlowSessionStart(supabase as any, "generate-slide", sessionId, {
      productName: String(productName).slice(0, 80),
    });
    const imageResolution = await getSessionImageResolution(supabase as any, sessionId);
    const photoCost = photoCreditCost(imageResolution);
    const creditsBefore = await getFlowSessionCredits(supabase as any, sessionId);
    if (!creditsBefore || creditsBefore.credits_remaining < photoCost) {
      const quotaBefore = await getVisualQuota(supabase as any, sessionId);
      return NextResponse.json(
        {
          success: false,
          error: `Недостаточно кредитов Потока (нужно ${photoCost}, осталось ${creditsBefore?.credits_remaining ?? 0}).`,
          code: "insufficient_flow_credits",
          credits_remaining: creditsBefore?.credits_remaining ?? 0,
          credits_total: creditsBefore?.credits_total ?? 0,
          generationUsed: quotaBefore.used,
          generationRemaining: quotaBefore.remaining,
          generationLimit: quotaBefore.limit,
        },
        { status: 403 }
      );
    }

    const useEnvironment = Boolean(environmentImageUrl);
    const productPhotoSource =
      typeof productPhotoUrl === "string" ? productPhotoUrl.trim() : "";
    const cardSource =
      typeof referenceImageUrl === "string" ? referenceImageUrl.trim() : "";
    const environmentSource = useEnvironment
      ? String(environmentImageUrl || cardSource).trim()
      : "";

    const imagesForApi: string[] = [];

    if (useEnvironment) {
      if (!productPhotoSource) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Для «Использовать обстановку» нужно фото товара с этапа «Понимание».",
            code: "PHOTO_REQUIRED",
          },
          { status: 400 }
        );
      }
      if (!environmentSource) {
        return NextResponse.json(
          {
            success: false,
            error: "Нужна первая карточка как референс обстановки.",
            code: "CARD_REQUIRED",
          },
          { status: 400 }
        );
      }

      const productRef = await ensureWaveSpeedReferenceUrlWithFallback(
        productPhotoSource,
        undefined,
        sessionId,
        "slide-product"
      );
      if (!productRef) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Не удалось подготовить фото товара. Вернитесь на «Понимание» и загрузите фото.",
            code: "PHOTO_REQUIRED",
          },
          { status: 400 }
        );
      }

      const envRef = await ensureWaveSpeedReferenceUrlWithFallback(
        environmentSource,
        cardSource || productPhotoSource,
        sessionId,
        "slide-env"
      );
      if (!envRef) {
        return NextResponse.json(
          {
            success: false,
            error: "Не удалось подготовить референс обстановки с карточки.",
            code: "ENV_REF_FAILED",
          },
          { status: 400 }
        );
      }

      imagesForApi.push(productRef);
      imagesForApi.push(envRef);
      console.log("📷 [slide] Референс товара (фото):", productRef.slice(0, 96));
      console.log("📷 [slide] Референс обстановки (карточка):", envRef.slice(0, 96));
    } else {
      const rawProductSource = productPhotoSource || cardSource;

      if (!rawProductSource) {
        return NextResponse.json(
          { success: false, error: "Требуется фото товара или карточка-референс" },
          { status: 400 }
        );
      }

      const productRef = await ensureWaveSpeedReferenceUrlWithFallback(
        rawProductSource,
        productPhotoSource || undefined,
        sessionId,
        "slide-product"
      );
      if (!productRef) {
        return NextResponse.json(
          {
            success: false,
            error:
              "Не удалось подготовить фото товара для WaveSpeed. Вернитесь на «Понимание» и загрузите фото.",
            code: "PHOTO_REQUIRED",
          },
          { status: 400 }
        );
      }
      imagesForApi.push(productRef);
      console.log("📷 [slide] Референс товара на WaveSpeed CDN:", productRef.slice(0, 96));
    }

    // Обстановка: два референса (товар + карточка) или один (товар без фона с карточки)
    let environmentReference = "";
    if (useEnvironment) {
      environmentReference = `\n\n=== РЕФЕРЕНС ОБСТАНОВКИ (второе изображение — карточка) ===
СТРОГО ВАЖНО: Передано ДВА изображения.
- ПЕРВОЕ изображение — фото товара: форма, цвет и вид товара бери ТОЛЬКО отсюда.
- ВТОРОЕ изображение — готовая карточка: используй ТОЛЬКО обстановку, фон, освещение, декор и атмосферу с этой карточки.
- НЕ копируй с карточки инфографику, текст, надписи и дизайн карточки — только среду/фон.
- Товар из первого фото размести в той же обстановке, что на втором изображении (карточке).`;
    } else {
      environmentReference = `\n\n=== НЕ ИСПОЛЬЗОВАТЬ ОБСТАНОВКУ С РЕФЕРЕНСА ===
КРИТИЧЕСКИ ВАЖНО: На референсе передан только ОДИН снимок (товар на фоне). НЕ копируй с него обстановку, фон, декор или окружение. Игнорируй фон на референсе полностью. Создай НОВУЮ обстановку СТРОГО по сценарию съемки ниже.`;
    }

    // Формируем промпт на основе сценария (обязательное применение выбранного сценария)
    let scenarioPrompt = "";
    
    switch (scenario) {
      case "studio":
        scenarioPrompt = `СТУДИЙНЫЙ ПОДИУМ: Товар "${productName}" находится на профессиональном студийном подиуме или стенде. Фон - чистый студийный фон (белый, серый или черный). Профессиональное студийное освещение с мягкими тенями. Товар один, без дополнительных предметов. Стиль профессиональной студийной съемки для каталога.`;
        break;
      case "lifestyle":
      case "living-space":
        scenarioPrompt = `ЖИЛОЕ ПРОСТРАНСТВО: Товар "${productName}" находится в домашней обстановке, в жилом пространстве. Реалистичная домашняя обстановка с соответствующими предметами интерьера, мебелью, декором. Естественное освещение, уютная атмосфера. Товар органично вписан в интерьер, выглядит естественно в домашней обстановке.`;
        break;
      case "macro":
        scenarioPrompt = `МАКРО-ДЕТАЛЬ: Товар "${productName}" сфотографирован крупным планом (макро-съемка). Детали товара видны очень четко, крупно. Фокус на деталях товара. Профессиональная макро-фотография с четкими деталями.`;
        break;
      case "with-person":
        scenarioPrompt = `С ЧЕЛОВЕКОМ: Товар "${productName}" находится в кадре с человеком. Человек присутствует в кадре естественно, может держать товар, использовать его или просто находиться рядом. Если это одежда - человек примеряет её. Реалистичный человек, естественная поза. Естественное освещение, реалистичная обстановка.`;
        break;
      default:
        scenarioPrompt = `Товар "${productName}" в реалистичной обстановке, соответствующей его назначению.`;
    }

    // Добавляем описание пользователя, если есть
    let userDescription = "";
    let requestedText = "";
    if (userPrompt && userPrompt.trim()) {
      // Извлекаем запрошенный текст, если пользователь явно просит добавить текст
      // Ищем явные указания на текст: "добавь текст", "напиши", "надпись", "подпись", "название", "заголовок"
      const textKeywords = /(?:добавь|напиши|текст|надпись|подпись|название|заголовок|сделай\s+надпись|сделай\s+текст)/i;
      const hasTextRequest = textKeywords.test(userPrompt);
      
      if (hasTextRequest) {
        // Извлекаем текст из кавычек или после ключевых слов
        const textMatch = userPrompt.match(/(?:добавь|напиши|текст|надпись|подпись|название|заголовок|сделай\s+надпись|сделай\s+текст)[\s:]+["']?([^"']+)["']?/i);
        if (textMatch && textMatch[1]) {
          requestedText = textMatch[1].trim();
        } else {
          // Если текст не найден в кавычках, ищем после двоеточия или просто берем часть после ключевого слова
          const afterKeyword = userPrompt.replace(textKeywords, "").trim();
          if (afterKeyword) {
            requestedText = afterKeyword.split(/[.,;!?]/)[0].trim(); // Берем первое предложение
          }
        }
        userDescription = `\n\nДОПОЛНИТЕЛЬНЫЕ ТРЕБОВАНИЯ ПОЛЬЗОВАТЕЛЯ:\n${userPrompt.trim()}\n\nВАЖНО: Реализуй эти требования, но сохрани основной сценарий выше.`;
      } else {
        // Если пользователь НЕ просит текст явно, подчеркиваем, что текст НЕ нужен
        userDescription = `\n\nДОПОЛНИТЕЛЬНЫЕ ТРЕБОВАНИЯ ПОЛЬЗОВАТЕЛЯ:\n${userPrompt.trim()}\n\nВАЖНО: Реализуй эти требования, но сохрани основной сценарий выше. НЕ добавляй никакого текста, надписей, логотипов - это должна быть чистая фотография без текста.`;
      }
    }

    // Строим промпт для генерации
    const finalPrompt = `Создай РЕАЛИСТИЧНУЮ ФОТОГРАФИЮ товара "${productName}".

🚫 КРИТИЧЕСКИ ВАЖНО - ЭТО ФОТОГРАФИЯ, НЕ КАРТОЧКА:
- НЕ создавай карточку с дизайном, инфографикой или текстом
- НЕ добавляй никакого текста, надписей, логотипов, характеристик, размеров
- Это должна быть РЕАЛИСТИЧНАЯ ФОТОГРАФИЯ, как будто снятая камерой
- Высокий реализм: естественное освещение, реалистичные тени, отражения, текстуры, небольшие естественные дефекты
- Должно выглядеть как реальная фотография, а НЕ как сгенерированное изображение

=== РЕФЕРЕНСНОЕ ИЗОБРАЖЕНИЕ ТОВАРА ===
СТРОГО ВАЖНО: Используй предоставленное изображение товара как референс.
- Товар должен выглядеть ТОЧНО ТАК ЖЕ, как на исходном изображении
- НЕ искажай его форму, размер, пропорции, ОРИЕНТАЦИЮ, РАКУРС
- Товар должен быть в ТОМ ЖЕ положении и с ТОГО ЖЕ ракурса, что и на исходном изображении:
  * Если на исходном изображении товар показан сбоку - покажи его сбоку, НЕ сверху и НЕ сзади!
  * Если на исходном изображении товар показан спереди - покажи его спереди, НЕ сбоку и НЕ сверху!
  * Если на исходном изображении товар показан сверху - покажи его сверху, НЕ сбоку и НЕ сзади!
  * НЕ меняй ракурс съемки - используй ТОТ ЖЕ ракурс, что на исходном изображении!
- НЕ делай товар мультяшным, нереалистичным или фантастическим - он должен выглядеть РЕАЛЬНО
- НЕ наклоняй товар, НЕ поворачивай его - сохрани ТОЧНО ту же ориентацию, что на исходном изображении!
- Товар должен быть узнаваемым и соответствовать исходному изображению и названию "${productName}"

=== СЦЕНАРИЙ СЪЕМКИ (ОБЯЗАТЕЛЬНО ПРИМЕНИ) ===
КРИТИЧЕСКИ ВАЖНО: Сценарий ниже ОБЯЗАТЕЛЕН к применению. Не игнорируй его. Результат должен строго соответствовать сценарию.
${scenarioPrompt}${environmentReference}${userDescription}
ФИНАЛЬНОЕ НАПОМИНАНИЕ: Итоговая фотография должна строго соответствовать выбранному сценарию съемки выше.

=== КРИТИЧЕСКИ ВАЖНЫЕ ПРАВИЛА ===
1. ТОВАР:
   - СТРОГО: Товар должен выглядеть ТОЧНО ТАК ЖЕ, как на исходном изображении
   - СТРОГО: НЕ меняй ракурс, ориентацию, положение товара
   - СТРОГО: НЕ наклоняй товар, НЕ поворачивай его
   - Размести товар ЛОГИЧНО и ПРАВИЛЬНО в соответствии со сценарием
   - Товар должен занимать значительную часть кадра (50-70%)
   - Высокое качество изображения, четкость, реалистичность

2. ТЕКСТ:
   ${requestedText 
     ? `- ✅ ПОЛЬЗОВАТЕЛЬ ЯВНО ПОПРОСИЛ ДОБАВИТЬ ТЕКСТ: "${requestedText}"
   - Добавь ТОЛЬКО этот текст, НИЧЕГО БОЛЬШЕ
   - Текст должен быть на русском языке кириллицей, четко и читаемо
   - Текст должен быть органично вписан в фотографию, не выглядеть как наклейка
   - 🚫 ЗАПРЕЩЕНО добавлять любой другой текст, кроме "${requestedText}"`
     : `- 🚫 КРИТИЧЕСКИ ВАЖНО: НЕ добавляй НИКАКОГО текста, надписей, логотипов, характеристик, размеров, названий, подписей
   - Это ФОТОГРАФИЯ, а не карточка с текстом
   - НЕ добавляй текст даже если он был на референсном изображении
   - НЕ добавляй текст даже если он кажется уместным
   - Это должна быть ЧИСТАЯ ФОТОГРАФИЯ без текста`}

3. РЕАЛИСТИЧНОСТЬ:
   - Должно выглядеть как РЕАЛЬНАЯ ФОТОГРАФИЯ, снятая камерой
   - Естественное освещение, реалистичные тени, отражения, текстуры
   - Небольшие естественные дефекты (пыль, царапины, отпечатки пальцев) для реализма
   - Избегай "идеальности" - сделай так, чтобы выглядело как реальная фотография

4. КАЧЕСТВО:
   - Высокое разрешение, готово для использования
   - Профессиональное качество съемки
   - Четкие края, без размытия
   - Правильные пропорции товара`;

    console.log("═══════════════════════════════════════");
    console.log("📝 ПРОМПТ ДЛЯ ГЕНЕРАЦИИ СЛАЙДА:");
    console.log(finalPrompt);
    console.log("═══════════════════════════════════════");
    console.log("📋 Параметры генерации:");
    console.log("  - Название товара:", productName);
    console.log("  - Сценарий:", scenario || "не выбран");
    console.log("  - Описание пользователя:", userPrompt || "нет");
    console.log("  - Aspect Ratio:", aspectRatio || "3:4");
    console.log("  - Референсных изображений:", imagesForApi.length);
    console.log("  - Фото товара:", productPhotoSource ? "да" : "нет");
    console.log("  - Карточка (обстановка):", useEnvironment ? "да" : "нет");
    console.log("═══════════════════════════════════════");
    
    // Генерируем через WaveSpeed (Nano Banana 2) — гонка: через 3 мин без успеха второй запрос параллельно
    const finalAspectRatio = aspectRatio || "3:4";

    console.log("📐 Final Aspect Ratio:", finalAspectRatio);
    console.log("🖼️ Image Inputs:", imagesForApi.length);
    console.log("📏 Длина промпта:", finalPrompt.length, "символов");
    console.log(
      `⏱️ [slide] checkpoint=${SLIDE_GENERATION_CHECKPOINT_MS / 1000}s maxWait=${SLIDE_GENERATION_MAX_WAIT_MS / 1000}s`
    );

    const runWaveSpeedOnce = async (
      attemptLabel: string
    ): Promise<{ url: string | null; error?: string; code?: string }> => {
      try {
        console.log(`🎬 [slide] Запрос ${attemptLabel}`);
        const result = await generateFlowImage(
          finalPrompt,
          imagesForApi,
          finalAspectRatio,
          { resolution: imageResolution }
        );
        if (!result.referenceUsed) {
          return {
            url: null,
            error:
              "WaveSpeed не принял референс (text-to-image вместо edit). Проверьте фото товара.",
          };
        }
        console.log(`✅ [slide] ${attemptLabel} готово (CDN)`);
        return { url: result.imageUrl };
      } catch (error: unknown) {
        if (error instanceof ContentFilteredError) throw error;
        const msg = error instanceof Error ? error.message : String(error);
        console.error(`❌ [slide] ${attemptLabel}:`, msg);
        return {
          url: null,
          error: `Модель не смогла сгенерировать изображение. Ошибка: ${msg || "Неизвестная ошибка"}`,
        };
      }
    };

    const consumed = await consumeFlowSessionCredits(supabase as any, sessionId, photoCost);
    if (!consumed.ok) {
      return NextResponse.json(
        {
          success: false,
          error: "Недостаточно кредитов Потока.",
          code: "insufficient_flow_credits",
          credits_remaining: consumed.state?.credits_remaining ?? 0,
          credits_total: consumed.state?.credits_total ?? 0,
        },
        { status: 403 }
      );
    }
    refund = () => refundFlowSessionCredits(supabase as any, sessionId, photoCost);

    const { url: generatedLocalUrl, errors: slideErrors } = await runSlideGenerationRace(
      runWaveSpeedOnce
    );

    if (!generatedLocalUrl) {
      const firstErr = slideErrors.find((e) => e.error)?.error;
      throw new Error(
        firstErr ||
          `Не удалось сгенерировать слайд за ${SLIDE_GENERATION_MAX_WAIT_MS / 60_000} мин. Попробуйте ещё раз.`
      );
    }

    console.log(`✅ Слайд сгенерирован: ${generatedLocalUrl}`);

    refund = null;
    const quotaAfter = await getVisualQuota(supabase as any, sessionId);

    return NextResponse.json({
      success: true,
      imageUrl: generatedLocalUrl,
      message: "Слайд создан!",
      credits_remaining: consumed.state?.credits_remaining ?? creditsBefore.credits_remaining - photoCost,
      credits_total: consumed.state?.credits_total ?? creditsBefore.credits_total,
      generationUsed: quotaAfter.used,
      generationRemaining: quotaAfter.remaining,
      generationLimit: quotaAfter.limit,
    });

  } catch (error: any) {
    console.error("❌ Ошибка генерации слайда:", error);
    await refund?.();
    const errorString = String(error?.message ?? error);
    let status = 500;

    if (errorString.includes("401") || errorString.includes("Unauthorized")) {
      return NextResponse.json(
        { success: false, error: "Ошибка авторизации сервиса генерации." },
        { status: 500 }
      );
    }
    if (errorString.includes("429")) {
      return NextResponse.json(
        { success: false, error: "Превышен лимит запросов. Подождите минуту." },
        { status: 429 }
      );
    }
    if (errorString.includes("insufficient") || errorString.includes("402")) {
      return NextResponse.json(
        { success: false, error: "Временная недоступность сервиса генерации." },
        { status: 503 }
      );
    }

    const payload = generationErrorToClient(error);
    if (payload.code === "CONTENT_FILTER") status = 422;
    return NextResponse.json(
      { success: false, error: payload.message, ...(payload.code ? { code: payload.code } : {}) },
      { status }
    );
  }
}
