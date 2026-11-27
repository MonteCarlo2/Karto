import { getNormalizedOpenRouterApiKey, getOpenRouterRequestHeaders } from "@/lib/openrouter-headers";
import { openRouterFetch } from "@/lib/openrouter-fetch";

/** Название карточки: три варианта с главными запросами, до 60 знаков (ограничение названия на Wildberries). */
export const CARD_TITLE_LIMIT = 60;

export async function suggestCardTitles(productName: string, keywords: string[], facts: string, model: string): Promise<string[]> {
  if (!getNormalizedOpenRouterApiKey()) return [];
  const prompt = `Товар: ${productName}
Поисковые запросы покупателей (от частых к редким): ${keywords.slice(0, 8).join(", ")}
${facts.trim() ? `Факты о товаре: ${facts.trim().slice(0, 600)}\n` : ""}
Составь 3 разных названия карточки для Wildberries и Ozon.
Правила: не длиннее ${CARD_TITLE_LIMIT} знаков с пробелами; начинай с того, что это за товар, затем главные характеристики; используй слова из запросов, но без повторов одного слова; только факты из названия и сведений выше, ничего не придумывай; без слов «купить», «лучший», «хит», без восклицаний и эмодзи; обычное предложение, не заглавными буквами.
Ответ: по одному названию на строке, без нумерации и кавычек.`;

  const response = await openRouterFetch("https://openrouter.ai/api/v1/chat/completions", {
    method: "POST",
    headers: getOpenRouterRequestHeaders("KARTO card title"),
    signal: AbortSignal.timeout(25_000),
    body: JSON.stringify({ model, messages: [{ role: "user", content: prompt }], temperature: 0.4, max_tokens: 200 }),
  });
  if (!response.ok) throw new Error(`OpenRouter ${response.status}`);
  const data = (await response.json()) as { choices?: { message?: { content?: string } }[] };
  const lines = String(data?.choices?.[0]?.message?.content ?? "")
    .split(/\n+/)
    .map((line) => line.replace(/^[\d.\-•*)\]\s«"]+/, "").replace(/[»".]+$/g, "").trim())
    // Длиннее лимита не показываем: такое название маркетплейс не примет.
    .filter((line) => line.length >= 10 && line.length <= CARD_TITLE_LIMIT)
    .map((line) => line.charAt(0).toUpperCase() + line.slice(1));
  return [...new Set(lines)].slice(0, 3);
}
