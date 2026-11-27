import { persistImage } from "@/lib/services/persist-media";
import type { SupabaseClient } from "@supabase/supabase-js";

const VALID_ASPECT_RATIOS = ["3:4", "4:3", "9:16", "1:1", "16:9", "21:9"];

/**
 * Сохраняет сгенерированное изображение в ленту прямо на сервере: если пользователь обновит страницу
 * во время генерации, результат не потеряется (кредиты уже списаны).
 * Возвращает постоянную ссылку или null, если сохранить не удалось (тогда клиент сохранит сам).
 */
export async function saveFreeImageToFeed(
  supabase: SupabaseClient,
  params: { userId: string; imageUrl: string; prompt: string | null; aspectRatio: string }
): Promise<string | null> {
  const { userId, imageUrl, prompt, aspectRatio } = params;
  if (!VALID_ASPECT_RATIOS.includes(aspectRatio)) return null;
  try {
    // Постоянная копия в нашем хранилище: ссылки провайдера и файлы на диске сервера живут недолго.
    const permanentUrl = await persistImage(imageUrl, `generated-images/${userId}`);
    const { error } = await supabase.from("free_generation_feed").insert({
      user_id: userId,
      image_url: permanentUrl,
      prompt: prompt || null,
      aspect_ratio: aspectRatio,
      generation_mode: "free",
      scenario: null,
      is_favorite: false,
    });
    if (error) {
      console.warn("[free-feed] не удалось сохранить на сервере:", error.message);
      return null;
    }
    return permanentUrl;
  } catch (e) {
    console.warn("[free-feed] ошибка серверного сохранения:", e instanceof Error ? e.message : e);
    return null;
  }
}
