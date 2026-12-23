import { NextRequest, NextResponse } from "next/server";
import { generateProductDescription, getPrimaryDescriptionModel } from "@/lib/services/openrouter-description";
import { suggestCardTitles } from "@/lib/services/openrouter-card-title";
import { readTrainingImage } from "@/lib/services/openrouter-training-vision";
import { suggestSeoKeywordsOpenRouter } from "@/lib/services/openrouter-product-vision";
import { missingKeys, seoCoverage } from "@/lib/utils/seo-keys";
import { createServerClient } from "@/lib/supabase/server";
import {
  assertDemoDescriptionGenAllowed,
  consumeDemoDescriptionGeneration,
  isDemoProductSession,
} from "@/lib/demo-flow-server";
import {
  DEMO_FLOW_DESCRIPTION_STYLE_NAMES,
  DEMO_FLOW_DESCRIPTION_STYLES,
} from "@/lib/demo-flow";
import { apiUnauthorizedResponse, requireApiUser } from "@/lib/auth/require-api-user";
import { recordUsage } from "@/lib/seller-hub/tariffs/record";
import { guardFlowApiSession } from "@/lib/flow/guard-flow-api-session";
import { withTariffTool } from "@/lib/seller-hub/tariffs/routes";

// Допускаем долгий ответ (4 параллельных запроса к OpenRouter), чтобы не обрывать по таймауту
export const maxDuration = 120;

function messageWhenAllOpenRouterVariantsFailed(reason: unknown): {
  error: string;
  hint?: string;
} {
  const msg = String((reason as Error)?.message || reason || "");
  if (/403/.test(msg) && /Terms Of Service/i.test(msg)) {
    return {
      error:
        "OpenRouter отклонил основную модель описаний (403, чаще у anthropic/*). В актуальной версии должен сработать автоматический fallback на другую модель; если видите это сообщение — обновите деплой или задайте OPENROUTER_DESCRIPTION_MODEL / OPENROUTER_DESCRIPTION_FALLBACK_MODEL.",
      hint:
        "Старого ключа в репозитории нет: используется только OPENROUTER_API_KEY с сервера. Проверьте кабинет openrouter.ai и при необходимости поддержку (user_id в логах).",
    };
  }
  if (/401/.test(msg)) {
    return {
      error:
        "Ключ OpenRouter не принят (401). Проверьте OPENROUTER_API_KEY на хостинге: полная строка sk-or-v1-… без кавычек и пробелов по краям.",
    };
  }
  return {
    error: "OpenRouter временно недоступен или вернул ошибку. Описания не сгенерированы.",
    hint: msg.length > 0 ? msg.slice(0, 280) : undefined,
  };
}

async function gateDemoDescriptionPost(
  sessionId: unknown
): Promise<{ ok: true; isDemo: boolean; sessionId?: string } | { ok: false; response: NextResponse }> {
  if (typeof sessionId !== "string" || !sessionId.trim()) {
    return { ok: true, isDemo: false };
  }
  try {
    const supabase = createServerClient();
    const sid = sessionId.trim();
    const isDemo = await isDemoProductSession(supabase as any, sid);
    if (!isDemo) return { ok: true, isDemo: false };

    const gate = await assertDemoDescriptionGenAllowed(supabase as any, sid);
    if ("error" in gate) {
      return {
        ok: false,
        response: NextResponse.json(
          { error: gate.error, code: "DEMO_DESCRIPTION_LIMIT" },
          { status: gate.status }
        ),
      };
    }
    return { ok: true, isDemo: true, sessionId: sid };
  } catch (e) {
    console.warn("[generate-description] demo gate failed:", e);
    return { ok: true, isDemo: false };
  }
}

/**
 * Генерация 4 вариантов описания товара через OpenRouter
 * ВАЖНО: Все операции через серверный API route для безопасности
 */
async function handlePost(request: NextRequest) {
  try {
    const auth = await requireApiUser(request);
    if (!auth.user) {
      return apiUnauthorizedResponse(auth);
    }

    const body = await request.json();

    const {
      product_name,
      photo_url,
      user_preferences = "",
      selected_blocks = [],
      wants_stickers = false,
      text_length = "medium",
      mark_highlights = false,
      session_id,
    } = body;

    if (typeof session_id === "string" && session_id.trim()) {
      const supabase = createServerClient();
      const guard = await guardFlowApiSession(request, supabase as any, session_id);
      if (!guard.ok) {
        return guard.response;
      }
    }

    const quotaGate = await gateDemoDescriptionPost(session_id);
    if (!quotaGate.ok) return quotaGate.response;
    const isDemo = quotaGate.isDemo;

    const textLength =
      text_length === "shorter" || text_length === "longer" || text_length === "medium"
        ? text_length
        : "medium";

    // Валидация
    if (!product_name) {
      return NextResponse.json(
        { error: "product_name обязателен" },
        { status: 400 }
      );
    }

    console.log(
      isDemo
        ? `🔄 Демо-поток: генерируем 2 стиля (Продающий + Структурированный) для: ${product_name}`
        : `🔄 Генерируем 4 варианта описания для: ${product_name}`
    );

    // Фото читаем один раз: цвет, форма и надписи становятся фактами для всех вариантов.
    let photoFacts = "";
    if (typeof photo_url === "string" && /^data:image\/(jpeg|png|webp);base64,/.test(photo_url) && photo_url.length < 6_000_000) {
      photoFacts = await readTrainingImage(photo_url, "фото товара").catch((e) => {
        console.warn("[generate-description] фото не прочитано:", (e as Error)?.message || e);
        return "";
      });
    }

    // SEO-ядро один раз на все стили; при сбое текст всё равно создаётся без ключей
    let seoKeywords: string[] = [];
    try {
      seoKeywords = await suggestSeoKeywordsOpenRouter(String(product_name), String(user_preferences || ""));
    } catch (e) {
      console.warn("[generate-description] SEO-ключи не получены:", (e as Error)?.message || e);
    }

    // Генерируем варианты ПАРАЛЛЕЛЬНО через OpenRouter
    const generateVariant = async (style: number, styleName: string, total: number) => {
      const startTime = Date.now();
      console.log(`🔄 [${style}/${total}] ⚡ ЗАПУСК генерации варианта "${styleName}"...`);
      try {
        const result = await generateProductDescription(
          product_name,
          user_preferences,
          selected_blocks,
          photo_url,
          style as 1 | 2 | 3 | 4,
          wants_stickers,
          undefined,
          {
            textLength,
            markHighlights: Boolean(mark_highlights),
            seoKeywords,
            photoFacts,
          }
        );
        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
        console.log(`✅ [${style}/${total}] Вариант "${styleName}" успешно сгенерирован за ${duration}с (${result.length} символов)`);
        return result;
      } catch (error: any) {
        const duration = ((Date.now() - startTime) / 1000).toFixed(1);
        console.error(`❌ [${style}/${total}] Ошибка генерации варианта "${styleName}" после ${duration}с:`, error?.message || error);
        throw error;
      }
    };

    const startTime = Date.now();
    const titlesTask = suggestCardTitles(String(product_name), seoKeywords, `${user_preferences}\n${photoFacts}`, getPrimaryDescriptionModel()).catch(() => [] as string[]);

    const descriptionTasks: Array<[1 | 2 | 3 | 4, string]> = isDemo
      ? DEMO_FLOW_DESCRIPTION_STYLES.map((style) => [
          style,
          DEMO_FLOW_DESCRIPTION_STYLE_NAMES[style],
        ])
      : [
          [1, "Официальный"],
          [2, "Продающий"],
          [3, "Структурированный"],
          [4, "Сбалансированный"],
        ];
    const results = await Promise.allSettled(
      descriptionTasks.map(([style, styleName]) =>
        generateVariant(style, styleName, descriptionTasks.length)
      )
    );
    const descriptions: PromiseSettledResult<string>[] = results;

    console.log(`📊 Promise.allSettled завершен. Получено результатов: ${descriptions.length}`);
    descriptions.forEach((result, index) => {
      if (result.status === "fulfilled") {
        console.log(`✅ Результат ${index + 1}: fulfilled, длина: ${result.value?.length || 0}`);
      } else {
        console.log(`❌ Результат ${index + 1}: rejected, ошибка: ${result.reason?.message || result.reason}`);
      }
    });

    const rejectedCount = descriptions.filter((r) => r.status === "rejected").length;
    if (rejectedCount === descriptions.length) {
      const firstError = descriptions.find((r) => r.status === "rejected") as PromiseRejectedResult | undefined;
      const { error: errText, hint } = messageWhenAllOpenRouterVariantsFailed(firstError?.reason);
      return NextResponse.json(
        {
          error: errText,
          hint,
          details:
            process.env.NODE_ENV === "development"
              ? String(firstError?.reason?.message || firstError?.reason || "")
              : undefined,
        },
        { status: 502 }
      );
    }
    
    const totalTime = ((Date.now() - startTime) / 1000).toFixed(1);
    console.log(`📊 Все ${descriptionTasks.length} запроса завершены за ${totalTime}с. Обрабатываем результаты...`);

    const processedDescriptions = descriptions.map((result, index) => {
      if (result.status === "fulfilled") {
        return result.value;
      }
      const [, styleName] = descriptionTasks[index];
      console.warn(`⚠️ Используем fallback для варианта "${styleName}"`);
      return `Описание товара "${product_name}". Стиль: ${styleName}.`;
    });

    // SEO-гарантия: если в тексте нет главного ключа или охвачено меньше 60% ядра, одной правкой вплетаем недостающие
    if (seoKeywords.length >= 4) {
      await Promise.all(
        processedDescriptions.map(async (text, index) => {
          let current = text;
          const [styleId, styleName] = descriptionTasks[index];
          for (let pass = 0; pass < 2; pass++) {
          const cov = seoCoverage(current, seoKeywords);
          if (cov.mainPresent && cov.ratio >= 0.75) break;
          const lacking = missingKeys(current, seoKeywords);
          if (lacking.length === 0) break;
          try {
            const fixed = await generateProductDescription(
              product_name,
              user_preferences,
              [],
              photo_url,
              styleId,
              wants_stickers,
              current,
              {
                textLength,
                markHighlights: Boolean(mark_highlights),
                seoKeywords,
                photoFacts,
                editInstructions: `Вплети в текст недостающие SEO-ключи: ${lacking.map((k) => `«${k}»`).join(", ")}. Главный ключ «${seoKeywords[0]}» должен стоять в первом предложении. Вплетай естественно в уже существующие предложения и абзацы, не добавляя новых фактов и не меняя смысл. Объём текста почти не увеличивай.`,
              }
            );
            const after = seoCoverage(fixed, seoKeywords);
            if (fixed && (after.ratio > cov.ratio || (!cov.mainPresent && after.mainPresent))) {
              current = fixed;
              processedDescriptions[index] = fixed;
              console.log(`🔎 [SEO] Стиль «${styleName}», проход ${pass + 1}: охват ключей ${Math.round(cov.ratio * 100)}% → ${Math.round(after.ratio * 100)}%`);
            } else {
              break;
            }
          } catch (e) {
            console.warn(`[SEO] не удалось добавить ключи в стиль «${styleName}»:`, (e as Error)?.message || e);
            break;
          }
          }
        })
      );
    }

    // «Авто» обязано помещаться в карточку Wildberries (2000 знаков): если ИИ вышел за предел, сокращаем одной правкой.
    if (textLength === "medium") {
      await Promise.all(
        processedDescriptions.map(async (text, index) => {
          if (text.replace(/[⟦⟧*]/g, "").length <= 2000) return;
          const [styleId] = descriptionTasks[index];
          const shorter = await generateProductDescription(product_name, user_preferences, [], undefined, styleId, wants_stickers, text, {
            textLength,
            markHighlights: Boolean(mark_highlights),
            seoKeywords,
            photoFacts,
            editInstructions: "Сократи до 1850 знаков с пробелами: убери повторы и общие фразы, ключевые запросы и факты сохрани.",
          }).catch(() => "");
          if (shorter && shorter.length < text.length) processedDescriptions[index] = shorter;
        })
      );
    }

    const variants = descriptionTasks.map(([styleId, styleName], index) => {
      const text = processedDescriptions[index] || `Описание товара "${product_name}". Стиль: ${styleName}.`;
      return {
        id: styleId,
        style: styleName,
        description: text,
        preview: text.substring(0, 150) + (text.length > 150 ? "..." : ""),
        seo_keywords: seoKeywords,
      };
    });

    console.log(`✅ Готово вариантов описания: ${variants.length}`);

    if (isDemo && quotaGate.sessionId) {
      try {
        const supabase = createServerClient();
        await consumeDemoDescriptionGeneration(supabase as any, quotaGate.sessionId);
      } catch (e) {
        console.warn("[generate-description] demo consume after success:", e);
      }
    }

    await recordUsage(auth.user.id, "seo-description");

    return NextResponse.json({
      success: true,
      variants,
      seo_keywords: seoKeywords,
      titles: await titlesTask,
      is_demo: isDemo,
    });
  } catch (error: any) {
    console.error("Ошибка API:", error);
    console.error("Детали ошибки:", error?.message, error?.stack);
    return NextResponse.json(
      { 
        error: "Ошибка генерации описаний",
        details: process.env.NODE_ENV === "development" ? error?.message : undefined
      },
      { status: 500 }
    );
  }
}

/**
 * Перегенерация одного варианта описания с учетом правок
 */
export async function PUT(request: NextRequest) {
  try {
    const auth = await requireApiUser(request);
    if (!auth.user) {
      return apiUnauthorizedResponse(auth);
    }

    const body = await request.json();

    const {
      product_name,
      photo_url,
      user_preferences = "",
      selected_blocks = [],
      current_description,
      edit_instructions,
      wants_stickers = false,
      selected_style = 4, // Стиль выбранного варианта
      text_length = "medium",
      mark_highlights = false,
      seo_keywords = [],
      session_id,
    } = body;

    if (typeof session_id === "string" && session_id.trim()) {
      try {
        const supabase = createServerClient();
        const editGate = await assertDemoDescriptionGenAllowed(
          supabase as any,
          session_id.trim()
        );
        if ("error" in editGate) {
          return NextResponse.json(
            { error: editGate.error, code: "DEMO_DESCRIPTION_LIMIT" },
            { status: editGate.status }
          );
        }
      } catch (e) {
        console.warn("[generate-description] PUT demo gate:", e);
      }
    }

    const textLength =
      text_length === "shorter" || text_length === "longer" || text_length === "medium"
        ? text_length
        : "medium";

    if (!product_name || !current_description || !edit_instructions) {
      return NextResponse.json(
        { error: "product_name, current_description и edit_instructions обязательны" },
        { status: 400 }
      );
    }

    console.log("🔄 Перегенерируем описание с учетом правок");

    // Объединяем текущие пожелания с новыми правками и даём модели исходный текст
    const lengthHint =
      textLength === "shorter"
        ? "Обязательно сделай текст заметно короче (режим «Короче»)."
        : textLength === "longer"
          ? "Обязательно сделай текст заметно длиннее и подробнее (режим «Длиннее»)."
          : "Сохрани стандартный объём текста (режим «Авто»).";
    const editsBlock = `Конкретные правки пользователя: ${edit_instructions}. ${lengthHint}`;
    const combinedPreferences = user_preferences
      ? `${user_preferences}. ${editsBlock}`
      : editsBlock;

    // Генерируем улучшенное описание (используем стиль выбранного варианта + исходный текст)
    const improvedDescription = await generateProductDescription(
      product_name,
      user_preferences,
      selected_blocks,
      photo_url,
      selected_style as 1 | 2 | 3 | 4, // Используем стиль выбранного варианта
      wants_stickers,
      current_description,
      {
        textLength,
        markHighlights: Boolean(mark_highlights),
        editInstructions: textLength === "medium" ? String(edit_instructions).trim() : `${String(edit_instructions).trim()}. ${lengthHint}`,
        seoKeywords: Array.isArray(seo_keywords) ? seo_keywords.filter((k: unknown) => typeof k === "string").slice(0, 12) : [],
      }
    ).catch((e) => {
      console.error("Ошибка перегенерации:", e);
      return current_description; // Возвращаем исходное при ошибке
    });

    if (
      typeof session_id === "string" &&
      session_id.trim() &&
      improvedDescription &&
      improvedDescription !== current_description
    ) {
      try {
        const supabase = createServerClient();
        const isDemo = await isDemoProductSession(supabase as any, session_id.trim());
        if (isDemo) {
          await consumeDemoDescriptionGeneration(supabase as any, session_id.trim());
        }
      } catch (e) {
        console.warn("[generate-description] PUT demo consume:", e);
      }
    }

    await recordUsage(auth.user.id, "seo-description-edit");

    return NextResponse.json({
      success: true,
      description: improvedDescription,
    });
  } catch (error: any) {
    console.error("Ошибка API:", error);
    console.error("Детали ошибки:", error?.message, error?.stack);
    return NextResponse.json(
      { 
        error: "Ошибка перегенерации описания",
        details: process.env.NODE_ENV === "development" ? error?.message : undefined
      },
      { status: 500 }
    );
  }
}

/** Норма тарифа и запрет второго запуска, пока идёт первый. */
export const POST = withTariffTool("seo", handlePost);
