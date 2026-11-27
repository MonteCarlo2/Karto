/**
 * Видео на WaveSpeed (REST v3). Модели выбраны под текущие тарифы в кредитах (credits-pricing.ts),
 * чтобы маржа оставалась положительной. Меняя модель или тариф, пересчитайте себестоимость.
 *
 * Цены WaveSpeed на 26.11.2026, за 5 секунд:
 *  - minimax/h3-lite (только «Оживить»): 768p $0.20;
 *  - pruna-ai/p-video-2: 720p $0.125, 1080p $0.25, черновой режим 720p $0.075;
 *  - pruna-ai/p-video-2-pro: 768p $0.175 (только 5–15 с);
 *  - kwaivgi/kling-v2.6-pro: $0.35 без звука, $0.70 со звуком (только 5 и 10 с);
 *  - kwaivgi/kling-v2.6 motion-control: std $0.07/с, pro $0.112/с;
 *  - bytedance/seedance-v1.5-pro fast (только ролики по двум кадрам): 720p $0.10, 1080p $0.15 без звука, со звуком ×2.
 */
import { isPermanentMediaUrl } from "@/lib/services/persist-media";
import { createClient } from "@supabase/supabase-js";
import { spawn } from "child_process";
import { promises as fsp } from "fs";
import os from "os";
import path from "path";
import sharp from "sharp";
import { readFlowImageBuffer } from "@/lib/flow/resolve-flow-reference";
import { getFfmpegExecutable } from "@/lib/services/salute-speech-transcribe";
import { uploadBufferToWaveSpeedMedia } from "@/lib/services/wavespeed-images";

export const VIDEO_MODELS = {
  standardImage: "pruna-ai/p-video-2/image-to-video",
  standardText: "pruna-ai/p-video-2/text-to-video",
  animate: "minimax/h3-lite/image-to-video",
  twoFrames: "bytedance/seedance-v1.5-pro/image-to-video-fast",
  proImage720: "pruna-ai/p-video-2-pro/image-to-video",
  proText720: "pruna-ai/p-video-2-pro/text-to-video",
  proImage1080: "kwaivgi/kling-v2.6-pro/image-to-video",
  proText1080: "kwaivgi/kling-v2.6-pro/text-to-video",
  motion720: "kwaivgi/kling-v2.6-std/motion-control",
  motion1080: "kwaivgi/kling-v2.6-pro/motion-control",
} as const;

export type VideoAspect = "1:1" | "4:3" | "3:4" | "16:9" | "9:16" | "21:9";
export type VideoResolution = "480p" | "720p" | "1080p";

/** Пометка в идентификаторе задачи: звук из готового ролика нужно убрать (у модели нет такого переключателя). */
const MUTE_SUFFIX = "~mute";

const API_ORIGIN = () => process.env.WAVESPEED_API_ORIGIN?.trim().replace(/\/+$/, "") || "https://api.wavespeed.ai";

function apiKey(): string {
  const key = process.env.WAVESPEED_API_KEY?.trim();
  if (!key) throw new Error("WAVESPEED_API_KEY не установлен");
  return key;
}

async function submit(model: string, body: Record<string, unknown>): Promise<string> {
  console.log(`🌊 [WaveSpeed video] ${model}`, { ...body, image: undefined, last_image: undefined, video: undefined, prompt: String(body.prompt ?? "").slice(0, 80) });
  const response = await fetch(`${API_ORIGIN()}/api/v3/${model}`, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey()}`, "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(90_000),
  });
  const json = (await response.json().catch(() => ({}))) as { code?: number; message?: string; data?: { id?: string } };
  const id = json.data?.id;
  if (!response.ok || !id) {
    throw new Error(`WaveSpeed видео ${response.status}: ${json.message ?? "задача не создана"}`);
  }
  return id;
}

/** Фото из любого источника (data:, serve-file, https) → JPEG. Если задан формат, вписываем фото целиком на размытый фон: товар не обрезается. */
async function uploadImage(source: string, aspect?: VideoAspect): Promise<string> {
  const raw = await readFlowImageBuffer(source);
  let jpeg = await sharp(raw).rotate().resize(2048, 2048, { fit: "inside", withoutEnlargement: true }).flatten({ background: "#ffffff" }).jpeg({ quality: 92 }).toBuffer();

  if (aspect) {
    const [aw, ah] = aspect.split(":").map(Number);
    const target = aw / ah;
    const meta = await sharp(jpeg).metadata();
    const width = meta.width ?? 0;
    const height = meta.height ?? 0;
    if (width && height && Math.abs(width / height / target - 1) > 0.03) {
      const canvasW = Math.round(width / height > target ? width : height * target);
      const canvasH = Math.round(width / height > target ? width / target : height);
      const scale = Math.min(1, 2048 / Math.max(canvasW, canvasH));
      const w = Math.round(canvasW * scale);
      const h = Math.round(canvasH * scale);
      const background = await sharp(jpeg).resize(w, h, { fit: "cover" }).blur(40).toBuffer();
      const front = await sharp(jpeg).resize(w, h, { fit: "inside" }).toBuffer();
      jpeg = await sharp(background).composite([{ input: front, gravity: "centre" }]).jpeg({ quality: 92 }).toBuffer();
    }
  }

  return uploadBufferToWaveSpeedMedia(jpeg, `ref-${Date.now()}.jpg`);
}

async function uploadVideoDataUrl(dataUrl: string): Promise<string> {
  const comma = dataUrl.indexOf(",");
  const buffer = Buffer.from(dataUrl.slice(comma + 1), "base64");
  if (comma < 0 || buffer.length === 0) throw new Error("Не удалось загрузить эталонное видео");
  return uploadBufferToWaveSpeedMedia(buffer);
}

const wideOr = (aspect: VideoAspect) => (aspect === "21:9" ? "16:9" : aspect);

export interface FreeVideoTaskParams {
  prompt: string;
  aspectRatio: VideoAspect;
  resolution?: VideoResolution;
  duration?: number;
  fixedLens?: boolean;
  generateAudio?: boolean;
  /** 0–2 фото: одно — первый кадр, два — первый и последний */
  referenceImageDataUrls?: string[];
  userId: string;
}

/** «Стандарт» в Креативе. */
export async function createFreeVideoTask(params: FreeVideoTaskParams): Promise<string> {
  const { aspectRatio, resolution = "1080p", duration = 8, fixedLens = false, generateAudio = false } = params;
  const prompt = fixedLens ? `${params.prompt}, static camera, fixed shot` : params.prompt;
  const refs = (params.referenceImageDataUrls ?? []).slice(0, 2);

  if (refs.length === 2) {
    const [first, last] = await Promise.all(refs.map((r) => uploadImage(r, aspectRatio)));
    return submit(VIDEO_MODELS.twoFrames, {
      prompt,
      image: first,
      last_image: last,
      aspect_ratio: aspectRatio,
      resolution: resolution === "1080p" ? "1080p" : "720p",
      duration,
      generate_audio: generateAudio,
      camera_fixed: fixedLens,
    });
  }

  // 480p — самый дешёвый тариф: черновой режим той же модели
  const quality = resolution === "480p" ? { resolution: "720p", draft: true } : { resolution };
  const common = { prompt, duration, save_audio: generateAudio, ...quality };

  if (refs.length === 1) {
    return submit(VIDEO_MODELS.standardImage, { ...common, image: await uploadImage(refs[0], aspectRatio) });
  }
  return submit(VIDEO_MODELS.standardText, { ...common, aspect_ratio: wideOr(aspectRatio) });
}

/** «Оживить карточку» в Потоке: MiniMax H3 Lite 768p, 4 с. Звук у модели есть всегда, поэтому убираем его после генерации. */
export async function createFlowAnimateVideoTask(params: { prompt: string; imageUrl: string; aspectRatio: VideoAspect }): Promise<string> {
  const id = await submit(VIDEO_MODELS.animate, {
    prompt: params.prompt,
    image: await uploadImage(params.imageUrl, params.aspectRatio),
    resolution: "768p",
    duration: 4,
  });
  return `${id}${MUTE_SUFFIX}`;
}

/** Видео по описанию в Потоке: 720p, 3–10 с, со звуком. */
export async function createFlowPromptVideoTask(params: { prompt: string; imageUrl: string; aspectRatio: VideoAspect; duration: number }): Promise<string> {
  return submit(VIDEO_MODELS.standardImage, {
    prompt: params.prompt,
    image: await uploadImage(params.imageUrl, params.aspectRatio),
    resolution: "720p",
    duration: Math.max(3, Math.min(10, Math.round(params.duration))),
    save_audio: true,
  });
}

/** «Про»: 720p — P-Video 2 Pro (768p), 1080p — Kling 2.6 Pro. */
export async function createProVideoTask(params: {
  prompt: string;
  aspectRatio: VideoAspect;
  resolution?: VideoResolution;
  duration?: 5 | 10;
  generateAudio?: boolean;
  referenceImageDataUrls?: string[];
}): Promise<string> {
  const { prompt, aspectRatio, resolution = "1080p", duration = 5, generateAudio = false } = params;
  const ref = params.referenceImageDataUrls?.[0];
  const image = ref ? await uploadImage(ref, aspectRatio) : null;

  if (resolution === "1080p") {
    if (image) return submit(VIDEO_MODELS.proImage1080, { prompt, image, duration, sound: generateAudio });
    const klingAspect = aspectRatio === "1:1" ? "1:1" : aspectRatio === "9:16" || aspectRatio === "3:4" ? "9:16" : "16:9";
    return submit(VIDEO_MODELS.proText1080, { prompt, aspect_ratio: klingAspect, duration, sound: generateAudio });
  }

  const common = { prompt, duration, resolution: "768p", mode: "speed" };
  const id = image
    ? await submit(VIDEO_MODELS.proImage720, { ...common, image })
    : await submit(VIDEO_MODELS.proText720, { ...common, aspect_ratio: wideOr(aspectRatio) });
  return generateAudio ? id : `${id}${MUTE_SUFFIX}`;
}

/** «Синхрон»: перенос движения с эталонного видео (Kling 2.6 Motion Control). */
export async function createMotionControlVideoTask(params: {
  prompt: string;
  resolution: "720p" | "1080p";
  generateAudio?: boolean;
  characterOrientation: "image" | "video";
  inputImageDataUrl: string;
  referenceVideoDataUrl: string;
}): Promise<string> {
  const [image, video] = await Promise.all([uploadImage(params.inputImageDataUrl), uploadVideoDataUrl(params.referenceVideoDataUrl)]);
  return submit(params.resolution === "1080p" ? VIDEO_MODELS.motion1080 : VIDEO_MODELS.motion720, {
    prompt: params.prompt,
    image,
    video,
    character_orientation: params.characterOrientation,
    keep_original_sound: Boolean(params.generateAudio),
  });
}

/** «Для товара»: ролик по фото без звука. */
export async function createVideoProductTask(params: {
  prompt: string;
  productImageDataUrl: string;
  resolution: "720p" | "1080p";
  duration: 5 | 10;
}): Promise<string> {
  return submit(VIDEO_MODELS.standardImage, {
    prompt: params.prompt,
    image: await uploadImage(params.productImageDataUrl),
    resolution: params.resolution,
    duration: params.duration,
    save_audio: false,
  });
}

export async function checkVideoTaskStatus(taskId: string): Promise<{
  status: "processing" | "success" | "failed";
  videoUrl?: string;
  failMsg?: string;
  mute?: boolean;
}> {
  const mute = taskId.endsWith(MUTE_SUFFIX);
  const id = mute ? taskId.slice(0, -MUTE_SUFFIX.length) : taskId;
  if (!/^[A-Za-z0-9_-]+$/.test(id)) return { status: "failed", failMsg: "task not found" };

  const response = await fetch(`${API_ORIGIN()}/api/v3/predictions/${id}/result`, {
    headers: { Authorization: `Bearer ${apiKey()}` },
    signal: AbortSignal.timeout(25_000),
  });
  // Временный сбой сервиса: задача продолжает выполняться, спросим ещё раз
  if (response.status >= 500 || response.status === 429) return { status: "processing" };

  const json = (await response.json().catch(() => ({}))) as { message?: string; data?: { status?: string; outputs?: unknown[]; error?: string } };
  if (!response.ok) return { status: "failed", failMsg: json.message ?? `HTTP ${response.status}` };

  const data = json.data ?? {};
  if (data.status === "failed") {
    console.warn("⚠️ [WaveSpeed video] задача провалилась:", data.error);
    return { status: "failed", failMsg: data.error ?? "" };
  }
  const output = data.outputs?.find((o): o is string => typeof o === "string" && o.startsWith("http"));
  if (data.status === "completed") {
    return output ? { status: "success", videoUrl: output, mute } : { status: "failed", failMsg: "empty result" };
  }
  return { status: "processing" };
}

/** Убирает звуковую дорожку без перекодирования. При неудаче возвращает исходный файл. */
async function stripAudio(buffer: Buffer): Promise<Buffer> {
  const base = path.join(os.tmpdir(), `karto-mute-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`);
  const input = `${base}.mp4`;
  const output = `${base}-silent.mp4`;
  try {
    await fsp.writeFile(input, buffer);
    await new Promise<void>((resolve, reject) => {
      const child = spawn(getFfmpegExecutable(), ["-hide_banner", "-loglevel", "error", "-y", "-i", input, "-c:v", "copy", "-an", "-movflags", "+faststart", output], { stdio: "ignore" });
      child.on("error", reject);
      child.on("close", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))));
    });
    return await fsp.readFile(output);
  } catch (e) {
    console.warn("[WaveSpeed video] не удалось убрать звук:", e instanceof Error ? e.message : e);
    return buffer;
  } finally {
    await Promise.allSettled([fsp.unlink(input), fsp.unlink(output)]);
  }
}

/** Сохраняет готовое видео в Supabase Storage (постоянная ссылка). Если не вышло — возвращает исходную. */
export async function saveVideoToSupabase(videoUrl: string, userId: string, options?: { mute?: boolean }): Promise<string> {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!supabaseUrl || !serviceKey) return videoUrl;
  if (isPermanentMediaUrl(videoUrl)) return videoUrl;

  try {
    const supabase = createClient(supabaseUrl, serviceKey);
    // Скачивание тоже с повторами: один обрыв связи не должен оставить в ленте временную ссылку.
    let downloaded: Buffer | null = null;
    for (let attempt = 1; attempt <= 3 && !downloaded; attempt += 1) {
      try {
        const res = await fetch(videoUrl, { signal: AbortSignal.timeout(90_000) });
        if (res.ok) downloaded = Buffer.from(await res.arrayBuffer());
      } catch (e) {
        console.warn("[WaveSpeed video] скачивание не удалось:", e instanceof Error ? e.message : e);
      }
      if (!downloaded && attempt < 3) await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
    if (!downloaded) {
      console.error("[WaveSpeed video] не удалось скачать видео для постоянного хранения");
      return videoUrl;
    }

    let buffer: Buffer = downloaded;
    if (options?.mute) buffer = await stripAudio(buffer);

    const fileName = `generated-videos/${userId}/${Date.now()}.mp4`;
    let error: { message: string } | null = null;
    for (let attempt = 1; attempt <= 3; attempt += 1) {
      ({ error } = await supabase.storage.from("generated-images").upload(fileName, buffer, { contentType: "video/mp4", upsert: true, cacheControl: "31536000" }));
      if (!error) break;
      await new Promise((resolve) => setTimeout(resolve, 1500 * attempt));
    }
    if (error) {
      console.error("[WaveSpeed video] не удалось сохранить видео навсегда:", error.message);
      return videoUrl;
    }

    return supabase.storage.from("generated-images").getPublicUrl(fileName).data.publicUrl || videoUrl;
  } catch {
    return videoUrl;
  }
}
