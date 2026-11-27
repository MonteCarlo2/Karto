/**
 * Сервис для генерации описаний товаров через OpenRouter API (chat/completions).
 */

// Используем только ключ из окружения (без fallback), чтобы не маскировать проблемы конфигурации
import {
  getNormalizedOpenRouterApiKey,
  getOpenRouterRequestHeaders,
} from "@/lib/openrouter-headers";
import {
  buildOpenRouterModelChain,
  isOpenRouterModelRoutingError,
  resolveOpenRouterTextPrimary,
} from "@/lib/openrouter-default-models";
import { openRouterFetch } from "@/lib/openrouter-fetch";
import { lightSanitizeDescriptionStream } from "@/lib/utils/marketplace-formatter";

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";

/**
 * Основная модель для описаний (OpenRouter id). Сравнение на одном товаре: GPT-4.1 не придумывает свойства и пишет живее,
 * чем облегчённые модели. Заменить можно переменной OPENROUTER_DESCRIPTION_MODEL.
 */
export function getPrimaryDescriptionModel(): string {
  return resolveOpenRouterTextPrimary(process.env.OPENROUTER_DESCRIPTION_MODEL || "openai/gpt-4.1");
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/**
 * Удаляем markdown-заголовки (#, ##, ###...), которые иногда возвращает модель
 * несмотря на инструкции в промпте.
 */
function sanitizeDescriptionOutput(text: string, markHighlights = false): string {
  if (markHighlights) {
    // Для SEO-описаний сохраняем **жирный** и ⟦триггеры⟧
    const cleaned = text
      .replace(/^\s{0,3}#{1,6}\s+/gm, "")
      .replace(/`([^`]+)`/g, "$1")
      .replace(/\r\n/g, "\n")
      .replace(/\n{3,}/g, "\n\n")
      .trim();
    // Закрывающий маркер не должен разрывать слово («⟦12 л⟧итров»): переносим его в конец слова.
    // Автоматическую «добивку» подсветок не используем: она не понимает границы русских слов и резала их пополам.
    return cleaned.replace(/⟧(\p{L}+)/gu, "$1⟧");
  }
  return lightSanitizeDescriptionStream(text);
}

async function readDescriptionFromOpenRouterResponse(
  response: Response,
  style: number,
  markHighlights = false
): Promise<string> {
  const data = await response.json();
  let content = data?.choices?.[0]?.message?.content;
  if (Array.isArray(content)) {
    content = content
      .map((part: { text?: string }) => (typeof part?.text === "string" ? part.text : ""))
      .join("");
  }
  const description = typeof content === "string" ? content.trim() : "";
  if (!description || description.length < 80) {
    throw new Error("OpenRouter вернул пустой/слишком короткий ответ");
  }
  return sanitizeDescriptionOutput(description, markHighlights);
}

export type DescriptionTextLength = "shorter" | "medium" | "longer";

export type GenerateDescriptionOptions = {
  textLength?: DescriptionTextLength;
  /** Обернуть ключевые продающие фразы в маркеры ⟦…⟧ для UI-подсветки */
  markHighlights?: boolean;
  /** SEO-ключи (поисковые запросы покупателей), которые нужно естественно вплести в текст */
  seoKeywords?: string[];
  /** Режим правки: исходный текст (baseDescription) меняется только по этим указаниям */
  editInstructions?: string;
  /** Что видно на фото товара: тоже источник фактов. */
  photoFacts?: string;
};

const LENGTH_REQUIREMENTS: Record<DescriptionTextLength, string> = {
  shorter: "700–1100 знаков с пробелами. Только суть: что это, для чего, ключевые параметры.",
  medium: "1400–1850 знаков с пробелами. Никогда не больше 1950: это должно целиком помещаться в карточку Wildberries.",
  longer: "2800–4000 знаков с пробелами: подробнее о сценариях использования, параметрах и выборе. Без воды и повторов.",
};

/**
 * Генерация описания товара через OpenRouter
 * Полностью сохраняет функционал и промпты из Replicate версии
 */
export async function generateProductDescription(
  productName: string,
  userPreferences: string = "",
  selectedBlocks: string[] = [],
  photoUrl?: string,
  style: 1 | 2 | 3 | 4 = 1,
  wantsStickers: boolean = false,
  baseDescription?: string,
  options: GenerateDescriptionOptions = {}
): Promise<string> {
  const textLength: DescriptionTextLength = options.textLength ?? "medium";
  const markHighlights = Boolean(options.markHighlights);
  const editInstructions = (options.editInstructions ?? "").trim();
  const isEditMode = Boolean(baseDescription && editInstructions);
  const seoKeywords = (options.seoKeywords ?? []).map((k) => k.trim()).filter(Boolean).slice(0, 12);
  const styleNames = { 1: "Официальный", 2: "Продающий", 3: "Структурированный", 4: "Сбалансированный" };
  const primaryModel = getPrimaryDescriptionModel();
  console.log(
    `🔄 [СТИЛЬ ${style}] Генерируем описание через OpenRouter, модель ${primaryModel} (${styleNames[style]})...`
  );
  console.log(`🔄 [СТИЛЬ ${style}] Товар: "${productName}"`);
  
  // Стиль меняет подачу, но не факты.
  const stylePrompts = {
    1: "Официальный: деловой, точный, без обращений и восклицаний. Сначала назначение, затем параметры.",
    2: "Продающий: от задачи покупателя к тому, как товар её решает. Живо и уверенно, без восторгов и обещаний.",
    3: "Структурированный: короткие смысловые разделы с подзаголовками и один-два коротких списка. Удобно читать по диагонали.",
    4: "Сбалансированный: спокойный связный рассказ, один компактный список в конце.",
  };

  const styleDescription = stylePrompts[style];

  const blocksText = selectedBlocks.length > 0
    ? `\nОбязательно включи в описание:\n${selectedBlocks.map(b => `- ${b}`).join("\n")}`
    : "";

  const highlightsInstruction = markHighlights
    ? `
ВЫДЕЛЕНИЕ: оберни в ⟦…⟧ 4–6 коротких фраз (2–5 слов) с самыми важными для выбора фактами: объём, материал, комплектация, назначение. Только факты из списка выше. Не выделяй заголовки и целые предложения. Скобки ставь только вокруг слов внутри готовых предложений: отдельной строкой или перечнем выделенные фразы не выписывай.`
    : "";

  const seoBlock =
    seoKeywords.length > 0
      ? `
SEO-КЛЮЧИ (по этим запросам покупатели ищут такой товар на Wildberries и Ozon):
Главный: «${seoKeywords[0]}» — в первом предложении.
Остальные: ${seoKeywords.slice(1).map((k) => `«${k}»`).join(", ")}.
Правила ключей:
- Используй КАЖДЫЙ ключ минимум один раз, один ключ не больше двух раз (главный не больше трёх).
- Слова ключа стоят подряд и в том же порядке; можно менять падеж и число.
- Ключ должен быть частью грамотного предложения, а не вставкой. Списком ключи не перечисляй.
- Пропусти ключ только если он приписывает товару свойство, которого нет в фактах.`
      : "";

  const preferencesBlock = userPreferences.trim()
    ? `
ПОЖЕЛАНИЯ ПРОДАВЦА (важнее стиля; всё, что продавец сообщает о товаре, — это факты):
"""
${userPreferences.trim()}
"""`
    : "";

  const photoBlock = options.photoFacts?.trim()
    ? `
ЧТО ВИДНО НА ФОТО ТОВАРА (это тоже факты; цвет, форму и надписи бери отсюда):
"""
${options.photoFacts.trim().slice(0, 1500)}
"""`
    : "";

  const systemPrompt = `Ты опытный копирайтер карточек Wildberries и Ozon. Пишешь по-русски описание, которое находится поиском и помогает покупателю решить, подходит ли ему товар.

ФАКТЫ — главное правило:
- Используй только то, что есть в названии товара, в пожеланиях продавца и на фото.
- Не придумывай материал, свойства, цифры, комплектацию, сертификаты, гарантии, страну, устойчивость к морозу, химии, ударам, пригодность для еды и напитков.
- Если о свойстве ничего не сказано, не упоминай его. Лучше короче, чем выдумано.
- В частности, не упоминай ручку, крышку, форму, вес, габариты, толщину стенок, прочность и «лёгкость», если этого нет в фактах.
- Сценарии использования только прямые и безопасные для такого товара.

ЯЗЫК:
- Простые конкретные предложения. Каждое сообщает что-то полезное, без повторов.
- Не пересказывай одну мысль в разных разделах и не ставь ключевые запросы в соседних предложениях подряд.
- Запрещены штампы: «идеальный помощник», «незаменимый», «верный помощник», «если вы ищете», «обратите внимание», «не упустите», «высокое качество», «отличный выбор», «справится с любыми задачами», «широкая область применения».
- Без призывов купить, скидок, сравнений с другими продавцами и слов «лучший», «хит», «топ».
- Без markdown, решёток и стрелок. Только русский язык.`;

  const baseTextBlock = baseDescription
    ? `Исходный текст (перепиши его с учётом пожеланий, не добавляя новых фактов):\n\"\"\"\n${baseDescription}\n\"\"\"`
    : "";

  const userPrompt = `Товар: ${productName}
${preferencesBlock}
${photoBlock}
${seoBlock}
${blocksText}
${baseTextBlock ? `\n${baseTextBlock}\n` : ""}

Стиль: ${styleDescription}

Структура:
1. Первый абзац (2–3 предложения): что это и для чего, с главным ключом.
2. Два-три раздела: строка-подзаголовок с двоеточием в конце, под ней связный абзац.
3. В конце короткий список через «-» (3–5 пунктов): параметры или кому и для чего подходит.
Между абзацами одна пустая строка.
${wantsStickers ? "Добавь немного эмодзи (✓, ★, 🔥, ✨) там, где они помогают читать." : "Без эмодзи и стикеров, если пожелания не просят иного."}
${highlightsInstruction}

Объём: ${LENGTH_REQUIREMENTS[textLength]}

Напиши только текст описания.`;

  // При правке ключи не навязываем: иначе «убери про дачу» спорило бы с требованием вставить ключ «ведро для дачи».
  const editSeoBlock = seoKeywords.length
    ? `\nПоисковые запросы, уже учтённые в тексте: ${seoKeywords.map((k) => `«${k}»`).join(", ")}. Сохраняй те, которых правка не касается. Запросы, связанные с тем, что просят убрать или изменить, удали вместе с этим. Новые факты ради запросов не добавляй.`
    : "";

  const editUserPrompt = `Ты редактор описаний для маркетплейсов. Ниже готовое описание товара и правки пользователя. Выполни правки пользователя в любом масштабе, который он просит: можно поменять отдельные слова, полностью переписать или убрать абзац или раздел, добавить новое, сменить тон и подачу всего текста. То, чего правки не касаются, оставь как есть.

Товар: ${productName}
${editSeoBlock}

ИСХОДНОЕ ОПИСАНИЕ:
"""
${baseDescription ?? ""}
"""

ПРАВКИ ПОЛЬЗОВАТЕЛЯ (обязательны к выполнению, важнее всего остального):
"""
${editInstructions}
"""

Как выполнять правки:
- «Убери / удали X»: полностью удали упомянутый раздел или предложения вместе с его подзаголовком. Не оставляй пустых подзаголовков и ссылок на удалённое.
- Изменение числа, объёма, размера или другого параметра («было 16, нужно 12»): замени значение ВЕЗДЕ, где оно встречается: в абзацах, подзаголовках, списках. Старое значение не должно остаться нигде.
- «Добавь X»: добавь только то, что названо в правке. Не выдумывай новых фактов, цифр и свойств, которых нет в исходном тексте или в правке.
- «Короче / длиннее / официальнее / проще»: измени подачу всего текста, но не теряй факты.
- Если пользователь просит переписать абзац или раздел, переписывай его по-настоящему, а не косметически: новая структура, новые формулировки, другой ход мысли. Участки, о которых он не говорил, не трогай.
- «Убери всё про X» означает все упоминания X и его синонимов во всём тексте: в абзацах, списках и подзаголовках. Перед ответом проверь, что не осталось ни одного.
- Формат: подзаголовки строкой с двоеточием в конце, под ними связные абзацы, между абзацами пустая строка. Без markdown (#, **), без эмодзи (если их не было в исходном тексте). Только русский язык.

Верни только итоговый текст описания, без пояснений и без кавычек вокруг.`;

  try {
    if (!getNormalizedOpenRouterApiKey()) {
      throw new Error("OPENROUTER_API_KEY не настроен или пустой после нормализации");
    }
    console.log(`🔄 [СТИЛЬ ${style}] Запускаем запрос к OpenRouter...`);
    console.log(`🔄 [СТИЛЬ ${style}] Длина промпта: ${userPrompt.length} символов`);
    
    const messages = [
      { role: "system" as const, content: systemPrompt },
      { role: "user" as const, content: isEditMode ? editUserPrompt : userPrompt },
    ];

    const requestBodyBase = {
      messages,
      stream: false,
      temperature: isEditMode ? 0.25 : 0.55,
      max_tokens: isEditMode || textLength === "longer" ? 3200 : 1800,
    };

    const modelChain = buildOpenRouterModelChain(primaryModel);

    // Делаем запрос с retry логикой
    let attempts = 0;
    const maxAttempts = 3;
    let modelIndex = 0;
    while (attempts < maxAttempts) {
      try {
        const activeModel = modelChain[modelIndex] ?? modelChain[0];
        console.log(
          `🔄 [СТИЛЬ ${style}] Запрос к OpenRouter (попытка ${attempts + 1}/${maxAttempts}, модель ${activeModel})...`
        );

        const response = await openRouterFetch(OPENROUTER_API_URL, {
          method: "POST",
          headers: getOpenRouterRequestHeaders("KARTO - Product Description Generator"),
          body: JSON.stringify({ ...requestBodyBase, model: activeModel }),
        });

        if (!response.ok) {
          const errorText = await response.text();
          const lastStatus = response.status;

          console.error(`❌ [СТИЛЬ ${style}] OpenRouter API error: ${lastStatus} - ${errorText}`);

          if (isOpenRouterModelRoutingError(lastStatus, errorText) && modelIndex < modelChain.length - 1) {
            modelIndex += 1;
            console.warn(
              `⚠️ [СТИЛЬ ${style}] Модель ${activeModel} недоступна, пробуем ${modelChain[modelIndex]}`
            );
            continue;
          }

          if (lastStatus === 429) {
            attempts++;
            const retryAfter = response.headers.get("retry-after");
            const delay = retryAfter ? parseInt(retryAfter, 10) * 1000 : 10000;
            console.log(`⏳ [СТИЛЬ ${style}] Rate limit (429), ждем ${delay / 1000}s перед повтором...`);
            await sleep(delay);
            continue;
          }

          throw new Error(`OpenRouter API error: ${lastStatus} - ${errorText}`);
        }

        const description = await readDescriptionFromOpenRouterResponse(
          response,
          style,
          markHighlights
        );
        console.log(
          `✅ [СТИЛЬ ${style}] Описание сгенерировано (${modelChain[modelIndex] ?? primaryModel}, ${description.length} символов)`
        );
        return description;
      } catch (requestError: any) {
        attempts++;
        const isRateLimit = String(requestError?.message || "").includes("429");
        const isLastAttempt = attempts >= maxAttempts;
        if (!isLastAttempt && isRateLimit) {
          const delay = 5000 * attempts;
          console.log(`⏳ [СТИЛЬ ${style}] Повтор после rate limit через ${delay/1000}с...`);
          await sleep(delay);
          continue;
        }
        if (!isLastAttempt) {
          const delay = 1500 * attempts;
          console.log(`⏳ [СТИЛЬ ${style}] Повтор через ${delay/1000}с из-за ошибки...`);
          await sleep(delay);
          continue;
        }
        throw requestError;
      }
    }

    throw new Error(`[СТИЛЬ ${style}] Не удалось получить ответ от OpenRouter после ${maxAttempts} попыток`);

  } catch (error: any) {
    const errorMessage = String(error?.message || error || "");
    console.error(`❌ [СТИЛЬ ${style}] Ошибка генерации через OpenRouter:`, errorMessage);
    console.error(`❌ [СТИЛЬ ${style}] Stack trace:`, error?.stack);
    throw error;
  }
}
