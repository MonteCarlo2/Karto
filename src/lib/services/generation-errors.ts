/**
 * Человекочитаемые сообщения об ошибках генерации (фильтры контента, лимиты).
 */

export const CONTENT_FILTER_MESSAGE =
  "Не удалось создать изображение: запрос отклонён фильтром безопасности модели. Так бывает с узнаваемыми кадрами из фильмов и сериалов, известными брендами или темами, которые модель по правилам безопасности не может создать. Попробуйте другой референс или опишите желаемый стиль словами, без копирования конкретной сцены.";

/** Сообщения моделей при блокировке вывода */
export function isContentPolicyError(message: string): boolean {
  const s = message.toLowerCase();
  return (
    s.includes("prohibited use") ||
    s.includes("generative ai prohibited") ||
    s.includes("filtered out") ||
    s.includes("no images found in ai response") ||
    s.includes("content policy") ||
    s.includes("blocked by") ||
    s.includes("safety filter") ||
    s.includes("responsible ai") ||
    s.includes("policy violation") ||
    (s.includes("safety") && s.includes("block")) ||
    (s.includes("image") && s.includes("filtered") && s.includes("violated"))
  );
}

export class ContentFilteredError extends Error {
  readonly code = "CONTENT_FILTER" as const;

  constructor() {
    super(CONTENT_FILTER_MESSAGE);
    this.name = "ContentFilteredError";
  }
}

/**
 * Текст для JSON ответа API и тоста на фронте (без сырого английского от модели/API).
 */
export function generationErrorToClient(error: unknown): { message: string; code?: "CONTENT_FILTER" } {
  if (error instanceof ContentFilteredError) {
    return { message: error.message, code: "CONTENT_FILTER" };
  }

  const raw = error instanceof Error ? error.message : String(error);
  if (isContentPolicyError(raw)) {
    return { message: CONTENT_FILTER_MESSAGE, code: "CONTENT_FILTER" };
  }

  if (/insufficient credits|top up|unauthorized|api_key/i.test(raw)) {
    return { message: "Генерация временно недоступна. Кредиты не списаны, попробуйте позже." };
  }

  const m = raw
    .replace(/^WaveSpeed задача failed:\s*/i, "")
    .replace(/^WaveSpeed POST \d+:\s*/i, "")
    .trim();

  // Клиенту показываем только понятный русский текст, без ключей, балансов и английских ответов сервиса
  if (m.length <= 220 && /[а-яё]/i.test(m) && !/wavespeed|api_key|env/i.test(m)) {
    return { message: m };
  }

  return {
    message:
      "Не удалось сгенерировать изображение. Попробуйте позже, измените промпт или референс.",
  };
}
