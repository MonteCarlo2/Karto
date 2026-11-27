/**
 * Генерация изображений для Потока (карточки, слайды, правки).
 * Провайдер: FLOW_IMAGE_PROVIDER (см. image-provider-keys). По умолчанию WaveSpeed.
 */
import { persistImage } from "@/lib/services/persist-media";
import { ContentFilteredError, isContentPolicyError } from "@/lib/services/generation-errors";
import { generateWithEvolinkGemini } from "@/lib/services/evolink-images";
import { generateWaveSpeedImage } from "@/lib/services/wavespeed-images";
import { getPublicUrl, saveBase64Image } from "@/lib/services/image-processing";
import {
  getFlowImageProvider,
  isImageGenerationConfigured,
  shouldFallbackWaveSpeedToEvolink,
  type FlowImageProvider,
} from "@/lib/image-provider-keys";

export type FlowImageGenerationResult = { imageUrl: string; referenceUsed: boolean };

export type FlowImageGenerationOptions = {
  /** WaveSpeed / Nano: "2k" | "4k" и т.п. Демо-поток → 2k */
  resolution?: string;
};

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeImageInput(imageInput?: string | string[]): string[] | undefined {
  if (!imageInput) return undefined;
  const arr = Array.isArray(imageInput) ? imageInput : [imageInput];
  const filtered = arr.filter((s) => typeof s === "string" && s.trim().length > 0);
  return filtered.length > 0 ? filtered : undefined;
}

/**
 * Тестовый режим БЕЗ расхода денег: FLOW_MOCK_IMAGES=true в .env.development.local.
 * Работает только в разработке (NODE_ENV !== "production"): на сервере включить его невозможно.
 * Вместо провайдера рисует нейтральную картинку нужного формата и сохраняет как обычный результат.
 */
export function isFlowMockImagesEnabled(): boolean {
  return process.env.NODE_ENV !== "production" && process.env.FLOW_MOCK_IMAGES === "true";
}

async function generateMockFlowImage(aspectRatio: string): Promise<FlowImageGenerationResult> {
  const [aw, ah] = aspectRatio.split(":").map((n) => parseInt(n, 10));
  const ratio = aw > 0 && ah > 0 ? aw / ah : 3 / 4;
  const height = 1024;
  const width = Math.max(256, Math.round(height * ratio));
  const palettes = [
    ["#E8E6DF", "#CFCBBF"],
    ["#DDE7E0", "#BCD0C3"],
    ["#E6E0EA", "#CDC3D6"],
    ["#EAE3D6", "#D6C8AA"],
  ];
  const [c1, c2] = palettes[Math.floor(Math.random() * palettes.length)]!;
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}">` +
    `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient></defs>` +
    `<rect width="100%" height="100%" fill="url(#g)"/>` +
    `<text x="50%" y="48%" text-anchor="middle" font-family="Arial, sans-serif" font-size="${Math.round(width / 12)}" fill="#3a3a36" opacity="0.65">ТЕСТОВАЯ КАРТОЧКА</text>` +
    `<text x="50%" y="55%" text-anchor="middle" font-family="Arial, sans-serif" font-size="${Math.round(width / 22)}" fill="#3a3a36" opacity="0.5">без реальной генерации · ${aspectRatio}</text>` +
    `</svg>`;
  const sharp = (await import("sharp")).default;
  const png = await sharp(Buffer.from(svg)).png().toBuffer();
  const filepath = await saveBase64Image(`data:image/png;base64,${png.toString("base64")}`);
  await sleep(1200);
  console.log(`🧪 [Flow/Image] ТЕСТОВЫЙ режим: картинка нарисована локально (${aspectRatio}), провайдер не вызывался`);
  return { imageUrl: getPublicUrl(filepath), referenceUsed: true };
}

export function isFlowImageProviderConfigured(): boolean {
  if (isFlowMockImagesEnabled()) return true;
  return isImageGenerationConfigured();
}

async function generateWithEvolinkFlow(
  prompt: string,
  imageArray: string[] | undefined,
  aspectRatio: string
): Promise<FlowImageGenerationResult> {
  console.log("🍌 [Flow/EvoLink] Генерация");
  return generateWithEvolinkGemini(prompt, imageArray, aspectRatio);
}

async function generateWithWaveSpeedFlow(
  prompt: string,
  imageArray: string[] | undefined,
  aspectRatio: string,
  resolution?: string
): Promise<FlowImageGenerationResult> {
  return generateWaveSpeedImage(prompt, imageArray, aspectRatio, resolution);
}

async function runProvider(
  provider: FlowImageProvider,
  prompt: string,
  imageArray: string[] | undefined,
  aspectRatio: string,
  resolution?: string
): Promise<FlowImageGenerationResult> {
  if (provider === "wavespeed") {
    try {
      return await generateWithWaveSpeedFlow(prompt, imageArray, aspectRatio, resolution);
    } catch (error: unknown) {
      if (shouldFallbackWaveSpeedToEvolink(error)) {
        console.warn("⚠️ [Flow/WaveSpeed] 401 → EvoLink");
        return generateWithEvolinkFlow(prompt, imageArray, aspectRatio);
      }
      throw error;
    }
  }
  return generateWithEvolinkFlow(prompt, imageArray, aspectRatio);
}

/**
 * Генерация изображения для Потока.
 */
export async function generateFlowImage(
  prompt: string,
  imageInput?: string | string[],
  aspectRatio: string = "3:4",
  options?: FlowImageGenerationOptions
): Promise<FlowImageGenerationResult> {
  if (isFlowMockImagesEnabled()) {
    return generateMockFlowImage(aspectRatio);
  }
  if (!isFlowImageProviderConfigured()) {
    throw new Error(
      "Не настроен ключ генерации изображений: задайте WAVESPEED_API_KEY"
    );
  }

  const imageArray = normalizeImageInput(imageInput);
  const provider = getFlowImageProvider();
  const resolution = options?.resolution;
  const maxAttempts = parseInt(process.env.FLOW_GENERATION_ATTEMPTS ?? "2", 10);
  const retryBackoffMs = parseInt(process.env.FLOW_GENERATION_RETRY_BACKOFF_MS ?? "2500", 10);

  console.log(
    `🎨 [Flow/Image] provider=${provider}, aspect=${aspectRatio}, resolution=${resolution ?? "default"}`
  );

  let lastError: unknown = null;

  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      const result = await runProvider(provider, prompt, imageArray, aspectRatio, resolution);
      return { ...result, imageUrl: await persistImage(result.imageUrl, "flow-cards") };
    } catch (error: unknown) {
      lastError = error;
      const errorMessage = error instanceof Error ? error.message : String(error);
      console.error(
        `❌ [Flow/Image] Ошибка (попытка ${attempt + 1}/${maxAttempts}, ${provider}):`,
        errorMessage
      );

      if (isContentPolicyError(errorMessage)) {
        throw new ContentFilteredError();
      }

      const isRetryable =
        errorMessage.includes("Internal Error") ||
        errorMessage.includes("Please try again later") ||
        errorMessage.includes("превышено время ожидания") ||
        errorMessage.includes("Превышено время ожидания") ||
        errorMessage.toLowerCase().includes("timeout") ||
        errorMessage.toLowerCase().includes("timed out") ||
        errorMessage.toLowerCase().includes("fetch failed") ||
        errorMessage.toLowerCase().includes("econnreset");

      if (!isRetryable || attempt >= maxAttempts - 1) {
        break;
      }

      const wait = retryBackoffMs * (attempt + 1);
      console.log(`🔄 [Flow/Image] Повтор через ${wait} ms…`);
      await sleep(wait);
    }
  }

  const msg =
    lastError instanceof Error ? lastError.message : String(lastError ?? "unknown");
  if (isContentPolicyError(msg)) {
    throw new ContentFilteredError();
  }
  throw lastError instanceof Error ? lastError : new Error(msg);
}
