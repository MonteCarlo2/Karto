import {
  getNormalizedOpenRouterApiKey,
  getOpenRouterRequestHeaders,
} from "@/lib/openrouter-headers";
import { openRouterFetch } from "@/lib/openrouter-fetch";
import {
  resolveSuggestNamesModel,
  resolveVisionFallbackModel,
  resolveVisionPrimaryModel,
} from "@/lib/openrouter-studio-models";

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
const VISION_TIMEOUT_MS = 28_000;
const TEXT_TIMEOUT_MS = 20_000;

const PRODUCT_NAMES_SYSTEM =
  "Ты помощник для маркетплейсов. Твоя задача — смотреть на фото товара и давать ТОЛЬКО короткие названия товаров (5–7 вариантов), каждое с новой строки. НИКАКИХ предложений, описаний или объяснений. Только названия в формате: [Тип] [Материал/Цвет/Бренд]. Максимум 6 слов.";

const PRODUCT_NAMES_USER_PROMPT = `Посмотри на фото товара и напиши 5-7 коротких названий для маркетплейса (Ozon, Wildberries).

КРИТИЧЕСКИ ВАЖНО:
- Только названия товаров, БЕЗ предложений
- Каждое название с новой строки
- БЕЗ нумерации, тире, буллетов
- Максимум 6 слов в названии
- Формат: [Тип товара] [Материал/Цвет/Бренд/Особенность]
- Русский язык

ПРИМЕРЫ ПРАВИЛЬНЫХ НАЗВАНИЙ:
Кружка керамическая с принтом Brawl Stars
Кувшин глиняный декоративный коричневый
Блокнот с обложкой Joyful
Ведро пластиковое черное с ручкой

ЗАПРЕЩЕНО писать предложения типа:
- "Этот предмет - это..."
- "На фото изображен..."
- "Товар представляет собой..."
- "Кружка имеет черный цвет..."

Только названия!`;

type ChatContentPart =
  | { type: "text"; text: string }
  | { type: "image_url"; image_url: { url: string; detail?: "auto" | "low" | "high" } };

function extractMessageText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((part) => {
        if (typeof part === "string") return part;
        if (part && typeof part === "object" && "text" in part) return String((part as { text?: string }).text ?? "");
        return "";
      })
      .join("");
  }
  return "";
}

async function callOpenRouter(params: {
  model: string;
  messages: Array<{ role: "system" | "user" | "assistant"; content: string | ChatContentPart[] }>;
  temperature: number;
  maxTokens: number;
  title: string;
  timeoutMs?: number;
}): Promise<string> {
  const key = getNormalizedOpenRouterApiKey();
  if (!key) throw new Error("OPENROUTER_API_KEY не настроен");

  const response = await openRouterFetch(OPENROUTER_API_URL, {
    method: "POST",
    headers: getOpenRouterRequestHeaders(params.title),
    signal: AbortSignal.timeout(params.timeoutMs ?? VISION_TIMEOUT_MS),
    body: JSON.stringify({
      model: params.model,
      messages: params.messages,
      temperature: params.temperature,
      max_tokens: params.maxTokens,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => "");
    throw new Error(`OpenRouter ${response.status}: ${errText.slice(0, 300)}`);
  }

  const data = (await response.json()) as {
    choices?: { message?: { content?: unknown } }[];
  };

  return extractMessageText(data?.choices?.[0]?.message?.content).trim();
}

/** Жёсткий парсер названий — тот же критерий, что на Replicate. */
export function parseProductNamesFromText(text: string): string[] {
  const reject = (s: string) => {
    if (!s || s.length < 3 || s.length > 60) return true;
    if (/^(Этот|Данный|Он|Она|Оно|На фото|На изображении|Кубок имеет|Продукт|Товар|Изображен|Показан|Виден|Это|Этот предмет|Данный товар)\s/i.test(s)) {
      return true;
    }
    if (
      /(представляет собой|является|имеет черный|имеет логотип|сделан из|предназначен|также имеет| и изображение| и логотип|украшена|украшен|стоит|которая|который|— это|это )/i.test(s)
    ) {
      return true;
    }
    if (/^[а-яА-ЯёЁ]+ [а-яА-ЯёЁ]+ — (это|это )/i.test(s)) return true;
    if (/^(красивая|красивый|красивое)\s/i.test(s)) return true;
    if (/,$/.test(s) || /^и /i.test(s)) return true;
    return false;
  };

  return text
    .split(/\n+/)
    .map((line) => line.replace(/^[\d.\-•*)\]\s]+/, "").trim())
    .filter((line) => line && !reject(line))
    .slice(0, 7);
}

async function getProductNamesFromVisionModel(imageUrl: string, model: string): Promise<string[]> {
  console.log(`🔄 Распознаём товар через ${model} (OpenRouter)...`);

  const isClaude = model.includes("claude") || model.includes("anthropic");

  const messages: Array<{ role: "system" | "user"; content: string | ChatContentPart[] }> = isClaude
    ? [
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: imageUrl, detail: "auto" } },
            { type: "text", text: `${PRODUCT_NAMES_SYSTEM}\n\n${PRODUCT_NAMES_USER_PROMPT}` },
          ],
        },
      ]
    : [
        { role: "system", content: PRODUCT_NAMES_SYSTEM },
        {
          role: "user",
          content: [
            { type: "image_url", image_url: { url: imageUrl, detail: "auto" } },
            { type: "text", text: PRODUCT_NAMES_USER_PROMPT },
          ],
        },
      ];

  const fullText = await callOpenRouter({
    model,
    messages,
    temperature: 0.2,
    maxTokens: 300,
    title: "KARTO - Product Recognition",
  });

  const names = parseProductNamesFromText(fullText);
  if (names.length === 0) {
    console.warn(`⚠️ ${model}: пустой или нераспознанный ответ`);
  }
  return names;
}

/** Основной vision: GPT-4o-mini (аналог Replicate). */
export async function getProductNamesFromOpenRouterVision(imageUrl: string): Promise<string[]> {
  return getProductNamesFromVisionModel(imageUrl, resolveVisionPrimaryModel());
}

/** Запасной vision: Claude Sonnet (аналог Replicate). */
export async function getProductNamesFromOpenRouterVisionFallback(imageUrl: string): Promise<string[]> {
  return getProductNamesFromVisionModel(imageUrl, resolveVisionFallbackModel());
}

/** Цепочка: primary → fallback. */
export async function getProductNamesWithVisionFallback(imageUrl: string): Promise<string[]> {
  try {
    const primary = await getProductNamesFromOpenRouterVision(imageUrl);
    if (primary.length > 0) return primary;
  } catch (e) {
    console.warn("[openrouter-vision] primary failed:", e instanceof Error ? e.message : e);
  }

  try {
    const fallback = await getProductNamesFromOpenRouterVisionFallback(imageUrl);
    if (fallback.length > 0) return fallback;
  } catch (e) {
    console.warn("[openrouter-vision] fallback failed:", e instanceof Error ? e.message : e);
  }

  return [];
}

/** Описание товара по фото (резерв после vision-названий). */
export async function describeProductFromImageOpenRouter(imageUrl: string): Promise<string> {
  const model = resolveVisionPrimaryModel();
  const text = await callOpenRouter({
    model,
    messages: [
      {
        role: "user",
        content: [
          { type: "image_url", image_url: { url: imageUrl, detail: "auto" } },
          {
            type: "text",
            text: "Опиши товар на фото подробно: что это, материал, цвет, особенности. Ответ на русском, 2–4 предложения.",
          },
        ],
      },
    ],
    temperature: 0.3,
    maxTokens: 400,
    title: "KARTO - Product Describe",
  });
  return text;
}

/** Названия по текстовому описанию (резерв). */
export async function generateProductNamesFromDescriptionOpenRouter(description: string): Promise<string[]> {
  if (!description || description.length < 10) return [];

  const prompt = `Задача: по описанию товара напиши от 5 до 7 коротких названий для Ozon или Wildberries.

ПРАВИЛА:
- СТРОГО только названия, каждое с новой строки
- Без нумерации, тире, буллетов, точек
- Максимум 6 слов в каждом названии
- Формат: тип товара + ключевые признаки (материал, цвет, бренд, назначение)
- Русский язык
- НЕ пиши предложения типа "Ваза имеет...", "Она стоит...", "Этот предмет..."

Описание товара: ${description.slice(0, 500)}

Названия (только названия, по одному на строку):`;

  const fullText = await callOpenRouter({
    model: resolveSuggestNamesModel(),
    messages: [
      {
        role: "system",
        content:
          "Ты помощник для генерации коротких названий товаров для маркетплейсов. Отвечай только названиями, без предложений.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.15,
    maxTokens: 400,
    title: "KARTO - Names From Description",
    timeoutMs: TEXT_TIMEOUT_MS,
  });

  return parseProductNamesFromText(fullText);
}

/** Подсказки при вводе названия (до 4 слов префикса). */
export async function suggestProductNameCompletionsOpenRouter(prefix: string): Promise<string[]> {
  const prompt = `Пользователь вводит название товара для карточки на маркетплейсе (Wildberries, Ozon): "${prefix}"

Предложи 5 готовых названий, каждое из которых начинается с "${prefix}" и дополняет его.

Правила хорошего названия для маркетплейса:
- Сначала тип товара, потом то, что решает выбор покупателя: материал, цвет, размер, назначение, комплектность.
- Не больше 60 символов, не больше 8 слов. Без брендов, если их нет в тексте пользователя. Без ВСЕХ ЗАГЛАВНЫХ, восклицаний, эмодзи и слов вроде «лучший», «хит».
- Только то, что реально бывает у такого товара. Не выдумывай характеристики, которые могут не подходить.

Пять вариантов должны отличаться по смыслу, не повторять друг друга:
1. Самый универсальный и точный (его мы покажем как рекомендуемый).
2. С материалом или составом.
3. С цветом или размером.
4. С назначением или местом использования.
5. С комплектностью (набор, количество) или особенностью.

Формат ответа: только названия, по одному на строку, без нумерации, тире и точек.`;

  const fullText = await callOpenRouter({
    model: resolveSuggestNamesModel(),
    messages: [
      {
        role: "system",
        content: "Ты помощник для маркетплейсов. Отвечай только названиями товаров.",
      },
      { role: "user", content: prompt },
    ],
    temperature: 0.6,
    maxTokens: 220,
    title: "KARTO - Name Suggestions",
    timeoutMs: TEXT_TIMEOUT_MS,
  });

  return fullText
    .split(/\n+/)
    .map((line) => line.replace(/^[\d.\-•*)\]\s]+/, "").trim())
    .filter((line) => {
      if (!line || line.length < prefix.length + 3) return false;
      if (line.length > 60) return false;
      if (!line.toLowerCase().startsWith(prefix.toLowerCase())) return false;
      if (/(имеет|стоит|является|представляет собой)/i.test(line)) return false;
      return true;
    })
    .slice(0, 5);
}

/** Сравнение названия товара с распознанными на фото. */
export function productNamesMatch(productName: string, recognizedNames: string[]): boolean {
  const normalize = (str: string) => str.toLowerCase().replace(/[^\w\s]/g, "").trim();
  const normalizedProductName = normalize(productName);

  return recognizedNames.some((recognized) => {
    const normalizedRecognized = normalize(recognized);
    const productWords = normalizedProductName.split(/\s+/).filter((w) => w.length > 2);
    const recognizedWords = normalizedRecognized.split(/\s+/).filter((w) => w.length > 2);
    const commonWords = productWords.filter((w) => recognizedWords.includes(w));

    return (
      commonWords.length >= 2 ||
      normalizedProductName.includes(normalizedRecognized.substring(0, 10)) ||
      normalizedRecognized.includes(normalizedProductName.substring(0, 10))
    );
  });
}

export function isOpenRouterConfigured(): boolean {
  return Boolean(getNormalizedOpenRouterApiKey());
}


/**
 * SEO-ядро для описания: поисковые запросы, которые покупатели вводят на Wildberries и Ozon по такому товару.
 * Это оценка модели (вероятные запросы от самых частых к редким), а не выгрузка реальной частотности.
 */
export async function suggestSeoKeywordsOpenRouter(productName: string, context: string = ""): Promise<string[]> {
  const contextLine = context.trim() ? `\nПожелания продавца и акценты текста: ${context.trim().slice(0, 400)}\n` : "";
  const prompt = `Ты опытный SEO-специалист по Wildberries и Ozon. Товар: "${productName}".${contextLine}
Составь семантическое ядро: 12 поисковых запросов, которые покупатели реально вводят в строку поиска маркетплейса и которые выбирают именно такой товар. Ориентируйся на поисковые подсказки маркетплейсов: люди пишут «тип товара + характеристика», а не рекламные слова.

Состав ядра, от самых частотных к редким:
1. Главный запрос: 1–3 слова, самая частая формулировка (например «блокнот а5»). Не одно слишком общее слово, если есть более точная связка.
2. Три-четыре синонима и частые вариации (разные названия одного и того же товара: чашка/кружка, рюкзак/портфель и т.п.).
3. Четыре-пять уточняющих запросов: материал, цвет, размер или объём, назначение, аудитория, сезон, повод.
4. Два-три длинных запроса из 3–5 слов, которые описывают реальный сценарий выбора.

Правила: русский язык, строчные буквы. Запросы должны точно подходить этому товару и не противоречить названию (не меняй объём, размер, цвет, материал, если они указаны). Без брендов (кроме указанных в названии), без цен и слов «купить», «дёшево», «лучший», «недорого». Не повторяй один и тот же запрос другими словами. Объём, размер и количество добавляй только в два-три запроса, а не в каждый: ядро должно состоять из разных слов. Не придумывай свойства, которых нет в названии (например «морозостойкое», «пищевое», «с крышкой»). Ядро не должно содержать взаимоисключающих вариантов (например «мягкая обложка» и «твёрдая обложка» вместе, разные цвета одного товара): выбирай то, что точно подходит товару или не противоречит названию. По одному запросу в строке, без нумерации, тире и точек.`;

  const fullText = await callOpenRouter({
    model: resolveSuggestNamesModel(),
    messages: [
      { role: "system", content: "Ты помощник по SEO для маркетплейсов. Отвечай только поисковыми запросами, по одному на строку." },
      { role: "user", content: prompt },
    ],
    temperature: 0.35,
    maxTokens: 300,
    title: "KARTO - SEO Keywords",
    timeoutMs: TEXT_TIMEOUT_MS,
  });

  const stem = (w: string) => (w.length > 6 ? w.slice(0, w.length - 2) : w.length > 4 ? w.slice(0, w.length - 1) : w);
  const productStems = productName
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter((w) => w.length >= 4)
    .map(stem);

  // Ключ вида «с ручкой», «без крышки» приписывает товару свойство: оставляем, только если продавец сам его назвал.
  const facts = `${productName} ${context}`.toLowerCase();
  const inventsProperty = (line: string) =>
    [...line.matchAll(/(?:^|\s)(?:с|со|без)\s+(\p{L}{3,})/gu)].some((m) => !facts.includes(m[1]!.slice(0, Math.max(3, m[1]!.length - 2))));

  const seenSets = new Set<string>();
  const cleaned = fullText
    .split(/\n+/)
    .map((line) => line.replace(/^[\d.\-•*)\]\s«»"]+/, "").replace(/[«»".]+$/g, "").trim().toLowerCase())
    .filter((line) => {
      if (!line || line.length < 3 || line.length > 60) return false;
      if (inventsProperty(line)) return false;
      if (line.split(/\s+/).length > 6) return false;
      if (/\b(купить|дешев|дёшев|недорого|лучший|топ)\b/i.test(line)) return false;
      // Числа, единицы и предлоги не делают запрос новым: сравниваем только смысловые слова.
      const words = line.split(/\s+/);
      const meaningful = words.filter((w) => !/^(\d+([.,]\d+)?|л|литр\p{L}*|шт|штук\p{L}*|мм|см|м|кг|г|мл|для|на|с|в|и|из|по|под|к)$/u.test(w));
      const sig = (meaningful.length ? meaningful : words).map(stem).sort().join("|");
      if (seenSets.has(sig)) return false;
      seenSets.add(sig);
      return true;
    });

  // Релевантность: ключ должен быть про тот же товар (общая основа слова с названием). Если фильтр съедает почти всё, оставляем как есть.
  const relevant = productStems.length > 0 ? cleaned.filter((k) => productStems.some((p) => k.includes(p.slice(0, Math.max(4, p.length - 1))))) : cleaned;
  const picked = relevant.length >= 6 ? relevant : cleaned;
  return picked.slice(0, 12);
}

/**
 * Короткий текст для инфографической карточки: заголовок и 3–4 преимущества.
 * Берёт факты только из названия и описания, ничего не выдумывает.
 */
export async function suggestCardTextOpenRouter(
  productName: string,
  description: string
): Promise<{ title: string; bullets: string[] }> {
  const prompt = `Ты дизайнер карточек для Wildberries и Ozon. Товар: "${productName}".
${description.trim() ? `Описание товара:\n"""\n${description.trim().slice(0, 2500)}\n"""\n` : ""}
Придумай короткий текст для картинки карточки:
1. Заголовок: 2–5 слов, суть товара или главная выгода (не длиннее 40 символов).
2. Три преимущества: каждое 2–4 слова (не длиннее 28 символов), конкретные факты из описания или названия (материал, размер, объём, назначение). Без общих слов вроде «высокое качество».

Только факты из названия и описания, ничего не выдумывай. Русский язык.
Формат ответа строго такой, без пояснений:
ЗАГОЛОВОК: ...
- ...
- ...
- ...`;

  const fullText = await callOpenRouter({
    model: resolveSuggestNamesModel(),
    messages: [
      { role: "system", content: "Ты помощник по оформлению карточек товара. Отвечай строго в заданном формате." },
      { role: "user", content: prompt },
    ],
    temperature: 0.4,
    maxTokens: 250,
    title: "KARTO - Card Text",
    timeoutMs: TEXT_TIMEOUT_MS,
  });

  const lines = fullText.split(/\n+/).map((l) => l.trim()).filter(Boolean);
  const titleLine = lines.find((l) => /^заголовок\s*:/i.test(l));
  const title = (titleLine ? titleLine.replace(/^заголовок\s*:/i, "") : "").replace(/[«»"]/g, "").trim().slice(0, 40);
  const bullets = lines
    .filter((l) => /^[-•*–—]\s*/.test(l))
    .map((l) => l.replace(/^[-•*–—]\s*/, "").replace(/[«».]+$/g, "").trim().slice(0, 28))
    .filter((l) => l.length >= 3)
    .slice(0, 4);
  return { title, bullets };
}
