/**
 * Изображения на WaveSpeed (REST v3): Поток, Креатив, логотип.
 *
 * Основная модель — GPT Image 2.5 Sunburst (качество medium), запасная — Nano Banana 2.1.
 * Цены на 26.11.2026 за 4K: GPT $0.085 + $0.015 за каждое фото сверх первого; Nano $0.1215 + $0.0018 за фото.
 * Переключить основную модель без кода: WAVESPEED_IMAGE_FAMILY=nano. Качество GPT: WAVESPEED_IMAGE_QUALITY.
 */

import { readFlowImageBuffer, isWaveSpeedReadyReferenceUrl } from "@/lib/flow/resolve-flow-reference";
import { prepareEvolinkImageUrls } from "@/lib/services/evolink-images";
import { getPublicUrl, saveBase64Image } from "@/lib/services/image-processing";

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs: number
): Promise<Response> {
  const controller = new AbortController();
  const tid = setTimeout(() => controller.abort(), timeoutMs);
  try {
    return await fetch(input, { ...init, signal: controller.signal });
  } finally {
    clearTimeout(tid);
  }
}

const DEFAULT_ORIGIN = "https://api.wavespeed.ai";

const DEFAULT_TEXT_PATH = "google/nano-banana-2.1/text-to-image";
const DEFAULT_EDIT_PATH = "google/nano-banana-2.1/edit";
const GPT_TEXT_PATH = "openai/gpt-image-2.5-sunburst/text-to-image";
const GPT_EDIT_PATH = "openai/gpt-image-2.5-sunburst/edit";

type ImageFamily = "gpt" | "nano";

function getWsApiKey(): string {
  const k = process.env.WAVESPEED_API_KEY?.trim();
  if (!k) throw new Error("WAVESPEED_API_KEY не установлен в .env.local");
  return k;
}

function wsOrigin(): string {
  const raw = process.env.WAVESPEED_API_ORIGIN?.trim();
  const base =
    raw && /^https?:\/\//i.test(raw)
      ? raw.replace(/\/+$/, "")
      : DEFAULT_ORIGIN;
  return base;
}

/** Путь после /api/v3/ без слеша. */
function wsTextModelPath(): string {
  const p = process.env.WAVESPEED_SUBMIT_MODEL_PATH?.trim()?.replace(/^\/+|\/+$/g, "");
  return p && p.length > 0 ? p : DEFAULT_TEXT_PATH;
}

function wsEditModelPath(): string {
  const p = process.env.WAVESPEED_EDIT_MODEL_PATH?.trim()?.replace(/^\/+|\/+$/g, "");
  return p && p.length > 0 ? p : DEFAULT_EDIT_PATH;
}

function normalizeNanoResolution(raw: string | undefined, fallback: string): string {
  const fb = (() => {
    const f = fallback.trim().toLowerCase();
    return f === "0.5k" || f === "1k" || f === "2k" || f === "4k" ? f : "4k";
  })();

  const trimmed = raw?.trim().toLowerCase() ?? "";
  if (trimmed === "0.5k" || trimmed === "1k" || trimmed === "2k" || trimmed === "4k") {
    return trimmed;
  }
  const n = trimmed.replace(/\s+/g, "");
  if (["0.5k", "1k", "2k", "4k"].includes(n)) return n;
  if (!raw?.trim()) return fb;
  return fb;
}

function envBool(name: string, def: boolean): boolean {
  const v = process.env[name]?.trim().toLowerCase();
  if (v === "false" || v === "0") return false;
  if (v === "true" || v === "1") return true;
  return def;
}

type WsEnvelope = {
  code?: number;
  message?: string;
  data?: Record<string, unknown>;
};

function getInnerData(json: Record<string, unknown>): Record<string, unknown> {
  const d = json.data;
  return d && typeof d === "object" ? (d as Record<string, unknown>) : json;
}

function readStatus(inner: Record<string, unknown>): string {
  const s = inner.status;
  return typeof s === "string" ? s : "";
}

function readOutputs(inner: Record<string, unknown>): string[] {
  const o = inner.outputs;
  if (!Array.isArray(o)) return [];
  const out: string[] = [];
  for (const x of o) {
    if (typeof x === "string" && x.trim()) out.push(x.trim());
  }
  return out;
}

function outputLogLabel(output: string): string {
  if (/^https?:\/\//i.test(output)) return output;
  return `[base64 ${Math.round(output.length / 1024)} KB]`;
}

/** Начало декодированных байт похоже на PNG, JPEG или WebP. Без регулярных выражений по всей строке. */
function looksLikeImageBase64(base64: string): boolean {
  const head = Buffer.from(base64.slice(0, 64), "base64");
  const png = head.length >= 4 && head[0] === 0x89 && head[1] === 0x50 && head[2] === 0x4e && head[3] === 0x47;
  const jpeg = head.length >= 3 && head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff;
  const webp = head.length >= 12 && head.toString("ascii", 0, 4) === "RIFF" && head.toString("ascii", 8, 12) === "WEBP";
  return png || jpeg || webp;
}

async function materializeWaveSpeedOutput(output: string): Promise<string> {
  if (/^https?:\/\//i.test(output)) {
    // Ссылки WaveSpeed временные: забираем файл к себе. Не вышло — отдаём ссылку как есть.
    try {
      const res = await fetchWithTimeout(output, {}, 90_000);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const bytes = Buffer.from(await res.arrayBuffer()).toString("base64");
      return getPublicUrl(await saveBase64Image(`data:image/png;base64,${bytes}`));
    } catch (e) {
      console.warn("[WaveSpeed] не удалось скачать результат:", e instanceof Error ? e.message : e);
      return output;
    }
  }
  // Ответ WaveSpeed в base64 весит 15–30 МБ. Регулярные выражения на такой строке на сервере падали
  // с «Maximum call stack size exceeded», поэтому префикс режем вручную, а корректность проверяем по самим байтам.
  let base64 = output;
  if (base64.startsWith("data:")) {
    const marker = base64.indexOf("base64,");
    if (marker === -1 || marker > 80) throw new Error("WaveSpeed вернул некорректное изображение");
    base64 = base64.slice(marker + "base64,".length);
  }
  if (base64.length < 128 || !looksLikeImageBase64(base64)) {
    throw new Error("WaveSpeed вернул некорректное изображение");
  }
  const path = await saveBase64Image(`data:image/png;base64,${base64}`);
  return getPublicUrl(path);
}

function isCompletedLike(st: string): boolean {
  const x = st.toLowerCase();
  return x === "completed" || x === "success" || x === "succeeded";
}

function commonNanoBody(
  prompt: string,
  aspect_ratio: string,
  resolutionOverride?: string
): Record<string, unknown> {
  const resolution = normalizeNanoResolution(
    resolutionOverride ?? process.env.WAVESPEED_NANO_RESOLUTION,
    resolutionOverride ? resolutionOverride : "4k"
  );

  /** Sync дожидается результата на стороне WaveSpeed в одном HTTP; на Vercel / хостах с лимитом 60s может дать 504. Включить явно: WAVESPEED_ENABLE_SYNC_MODE=true */
  const syncDefault = envBool("WAVESPEED_ENABLE_SYNC_MODE", false);

  return {
    prompt: prompt.trim(),
    aspect_ratio,
    resolution,
    enable_web_search: envBool("WAVESPEED_ENABLE_WEB_SEARCH", false),
    enable_image_search: envBool("WAVESPEED_ENABLE_IMAGE_SEARCH", false),
    output_format: (process.env.WAVESPEED_OUTPUT_FORMAT?.trim().toLowerCase() === "jpeg"
      ? "jpeg"
      : "png") as "png" | "jpeg",
    enable_sync_mode: syncDefault,
    // CDN WaveSpeed нестабилен на Windows/localhost. Base64 приходит прямо
    // в result API и сразу сохраняется в /api/serve-file без второй сети.
    enable_base64_output: envBool("WAVESPEED_ENABLE_BASE64_OUTPUT", true),
  };
}

async function submitWsPrediction(
  apiPathRelative: string,
  body: Record<string, unknown>
): Promise<{ taskId: string; pollUrlHint: string | null; immediateUrl: string | null }> {
  const apiKey = getWsApiKey();
  const origin = wsOrigin();

  const sync = body.enable_sync_mode === true;
  const defaultTimeout = sync ? "390000" : "90000";
  const timeoutMs = parseInt(
    process.env.WAVESPEED_SUBMIT_TIMEOUT_MS ?? defaultTimeout,
    10
  );

  const submitUrl = `${origin}/api/v3/${apiPathRelative}`;

  console.log(`🌊 [WaveSpeed] POST ${submitUrl} sync=${sync}`);

  const response = await fetchWithTimeout(
    submitUrl,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
    timeoutMs
  );

  const text = await response.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(
      `WaveSpeed: некорректный JSON (${response.status}): ${text.slice(0, 400)}`
    );
  }

  if (!response.ok) {
    const msg =
      typeof (json as WsEnvelope).message === "string"
        ? (json as WsEnvelope).message
        : text.slice(0, 600);
    throw new Error(`WaveSpeed POST ${response.status}: ${msg}`);
  }

  const code = (json as WsEnvelope).code;
  if (typeof code === "number" && code !== 200 && code !== 0) {
    throw new Error(
      `WaveSpeed: code=${code}: ${String((json as WsEnvelope).message ?? text).slice(0, 500)}`
    );
  }

  const inner = getInnerData(json);
  const taskId = typeof inner.id === "string" ? inner.id.trim() : "";
  if (!taskId) {
    console.error("[WaveSpeed] нет data.id:", JSON.stringify(json).slice(0, 2500));
    throw new Error("WaveSpeed не вернул id задачи");
  }

  const urls = inner.urls;
  let pollHint: string | null = null;
  if (urls && typeof urls === "object" && "get" in urls) {
    const g = (urls as { get?: unknown }).get;
    if (typeof g === "string" && g.startsWith("http")) pollHint = g.trim();
  }

  const outsNow = readOutputs(inner);
  const statusNow = readStatus(inner);

  /** Sync держит соединение — результат может быть сразу в POST; асинхронно только если статус финальный. */
  let immediateUrl: string | null = null;
  if (
    outsNow.length > 0 &&
    (sync || isCompletedLike(statusNow))
  ) {
    immediateUrl = outsNow[0];
  }

  if (immediateUrl) {
    console.log(
      "✅ [WaveSpeed] результат в POST (sync или completed):",
      outputLogLabel(immediateUrl)
    );
    return { taskId, pollUrlHint: pollHint, immediateUrl };
  }

  console.log("✅ [WaveSpeed] Задача создана:", taskId);
  return { taskId, pollUrlHint: pollHint, immediateUrl: null };
}

/** Соответствует UI студии при Nano Banana. */
export function wavespeedNanoAspectRatio(ar: string): string {
  const a = ar.trim();
  const allowed = new Set([
    "1:1",
    "3:2",
    "2:3",
    "3:4",
    "4:3",
    "4:5",
    "5:4",
    "9:16",
    "16:9",
    "21:9",
    "1:4",
    "4:1",
    "1:8",
    "8:1",
  ]);
  if (allowed.has(a)) return a;
  return "3:4";
}

async function pollUntilImageUrl(
  taskId: string,
  pollUrlHint: string | null
): Promise<string> {
  const apiKey = getWsApiKey();
  const origin = wsOrigin();

  const urlWithResult = `${origin}/api/v3/predictions/${encodeURIComponent(taskId)}/result`;
  const urlBare = `${origin}/api/v3/predictions/${encodeURIComponent(taskId)}`;

  let primary =
    pollUrlHint && /^https?:\/\//i.test(pollUrlHint.trim())
      ? pollUrlHint.trim()
      : urlWithResult;

  const pollMs = parseInt(process.env.WAVESPEED_POLL_INTERVAL_MS ?? "800", 10);
  const maxMs = parseInt(process.env.WAVESPEED_TASK_MAX_WAIT_MS ?? "340000", 10);
  const reqMs = parseInt(process.env.WAVESPEED_POLL_REQUEST_TIMEOUT_MS ?? "25000", 10);

  const started = Date.now();
  console.log("⏳ [WaveSpeed] fallback-опрос:", primary);

  let switchedFrom404 = false;

  while (Date.now() - started < maxMs) {
    const response = await fetchWithTimeout(
      primary,
      { headers: { Authorization: `Bearer ${apiKey}` } },
      reqMs
    );

    const text = await response.text();

    if (
      response.status === 404 &&
      !switchedFrom404 &&
      primary.includes("/result")
    ) {
      switchedFrom404 = true;
      primary = urlBare;
      console.warn("[WaveSpeed] 404 на /result — переключение на GET predictions/{id}");
      await sleep(Math.min(pollMs, 400));
      continue;
    }

    let json: Record<string, unknown>;
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      await sleep(pollMs);
      continue;
    }

    if (!response.ok) {
      await sleep(pollMs);
      continue;
    }

    const inner = getInnerData(json);
    const st = readStatus(inner).toLowerCase();

    if (st === "failed") {
      const err =
        typeof inner.error === "string"
          ? inner.error
          : JSON.stringify(inner.error ?? inner).slice(0, 800);
      throw new Error(`WaveSpeed задача failed: ${err}`);
    }

    if (st === "completed") {
      const outs = readOutputs(inner);
      if (outs.length > 0) {
        console.log("✅ [WaveSpeed] Готово:", outputLogLabel(outs[0]));
        return outs[0];
      }
    }

    const outsEarly = readOutputs(inner);
    if (
      outsEarly.length > 0 &&
      (st === "" || ["processing", "created", "pending", "running"].includes(st))
    ) {
      console.log(
        "✅ [WaveSpeed] outputs есть при статусе",
        st || "?",
        outputLogLabel(outsEarly[0])
      );
      return outsEarly[0];
    }

    await sleep(pollMs);
  }

  throw new Error("Превышено время ожидания результата WaveSpeed");
}

/** Загрузка референса на CDN WaveSpeed (обход Supabase Storage). */
function detectUploadMime(buffer: Buffer): { mime: string; filename: string } {
  if (
    buffer.length >= 4 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47
  ) {
    return { mime: "image/png", filename: "ref.png" };
  }
  if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return { mime: "image/jpeg", filename: "ref.jpg" };
  }
  if (
    buffer.length >= 12 &&
    buffer[0] === 0x52 &&
    buffer[1] === 0x49 &&
    buffer[2] === 0x46 &&
    buffer[3] === 0x46
  ) {
    return { mime: "image/webp", filename: "ref.webp" };
  }
  if (buffer.length >= 12 && buffer.toString("ascii", 4, 8) === "ftyp") {
    return buffer.toString("ascii", 8, 12).startsWith("qt")
      ? { mime: "video/quicktime", filename: "ref.mov" }
      : { mime: "video/mp4", filename: "ref.mp4" };
  }
  if (buffer.length >= 4 && buffer[0] === 0x1a && buffer[1] === 0x45 && buffer[2] === 0xdf && buffer[3] === 0xa3) {
    return { mime: "video/webm", filename: "ref.webm" };
  }
  return { mime: "image/jpeg", filename: "ref.jpg" };
}

export async function uploadBufferToWaveSpeedMedia(
  buffer: Buffer,
  filename?: string
): Promise<string> {
  const apiKey = getWsApiKey();
  const uploadUrl = `${wsOrigin()}/api/v3/media/upload/binary`;
  const detected = detectUploadMime(buffer);
  const uploadName = filename?.trim() || detected.filename;
  const form = new FormData();
  form.append(
    "file",
    new Blob([new Uint8Array(buffer)], { type: detected.mime }),
    uploadName
  );

  const response = await fetchWithTimeout(
    uploadUrl,
    {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}` },
      body: form,
    },
    detected.mime.startsWith("video/") ? 180_000 : 60_000
  );

  const text = await response.text();
  let json: Record<string, unknown>;
  try {
    json = JSON.parse(text) as Record<string, unknown>;
  } catch {
    throw new Error(`WaveSpeed upload: некорректный JSON (${response.status})`);
  }

  if (!response.ok) {
    const msg =
      typeof json.message === "string" ? json.message : text.slice(0, 400);
    throw new Error(`WaveSpeed upload ${response.status}: ${msg}`);
  }

  const data = json.data as Record<string, unknown> | undefined;
  const url =
    (typeof data?.download_url === "string" && data.download_url) ||
    (typeof data?.url === "string" && data.url) ||
    "";
  if (!url.startsWith("http")) {
    throw new Error("WaveSpeed upload не вернул download_url");
  }
  console.log(`✅ [WaveSpeed] Референс загружен: ${url.slice(0, 80)}…`);
  return url;
}

async function referenceSourceToBuffer(source: string): Promise<Buffer> {
  if (source.startsWith("data:image")) {
    return readFlowImageBuffer(source);
  }
  if (
    source.includes("/api/serve-file") ||
    source.startsWith("/temp/") ||
    source.startsWith("/output/") ||
    (source.startsWith("/") && !source.startsWith("//"))
  ) {
    return readFlowImageBuffer(source);
  }
  const res = await fetch(source);
  if (!res.ok) throw new Error(`Download ref failed: ${res.status}`);
  return Buffer.from(await res.arrayBuffer());
}

/** Публичные URL референсов для edit: сначала WaveSpeed CDN, иначе Supabase/EvoLink. */
export async function prepareWaveSpeedReferenceUrls(inputs: string[]): Promise<string[]> {
  const slice = inputs.slice(0, 14);
  const out: string[] = [];

  for (let i = 0; i < slice.length; i++) {
    const source = slice[i]?.trim();
    if (!source) continue;

    if (source.startsWith("https://") && isWaveSpeedReadyReferenceUrl(source)) {
      out.push(source);
      continue;
    }
    if (
      source.startsWith("http://") &&
      !source.includes("localhost") &&
      !source.includes("127.0.0.1")
    ) {
      out.push(source);
      continue;
    }

    try {
      const buf = await referenceSourceToBuffer(source);
      out.push(await uploadBufferToWaveSpeedMedia(buf, `flow-ref-${i + 1}.jpg`));
    } catch (wsErr) {
      console.warn(`⚠️ [WaveSpeed] upload ref ${i + 1} failed, fallback:`, wsErr);
      const fallback = await prepareEvolinkImageUrls([source]);
      if (fallback[0]) out.push(fallback[0]);
    }
  }

  return out;
}

export type WavespeedNanoGenerationResult = {
  imageUrl: string;
  referenceUsed: boolean;
};

/** GPT Image не знает самых вытянутых форматов Nano — берём ближайший. */
function gptAspectRatio(ar: string): string {
  if (ar === "1:4" || ar === "1:8") return "1:3";
  if (ar === "4:1" || ar === "8:1") return "3:1";
  return ar;
}

function buildRequest(
  family: ImageFamily,
  prompt: string,
  aspect: string,
  imageUrls: string[] | null,
  resolutionOverride?: string
): { pathRel: string; body: Record<string, unknown> } {
  const nano = commonNanoBody(prompt, aspect, resolutionOverride);
  if (nano.resolution === "0.5k") nano.resolution = "1k";
  const images = imageUrls && imageUrls.length > 0 ? { images: imageUrls } : {};

  if (family === "nano") {
    return { pathRel: imageUrls ? wsEditModelPath() : wsTextModelPath(), body: { ...images, ...nano } };
  }
  return {
    pathRel: imageUrls ? GPT_EDIT_PATH : GPT_TEXT_PATH,
    body: {
      ...images,
      prompt: nano.prompt,
      aspect_ratio: gptAspectRatio(aspect),
      resolution: nano.resolution,
      quality: process.env.WAVESPEED_IMAGE_QUALITY?.trim() || "medium",
      output_format: nano.output_format,
      enable_sync_mode: nano.enable_sync_mode,
      enable_base64_output: nano.enable_base64_output,
    },
  };
}

async function runImageModel(pathRel: string, body: Record<string, unknown>): Promise<string> {
  console.log(`🎨 [WaveSpeed] ${pathRel}, aspect_ratio=${body.aspect_ratio}, resolution=${body.resolution}`);
  const { taskId, pollUrlHint, immediateUrl } = await submitWsPrediction(pathRel, body);
  const output = immediateUrl ? immediateUrl : await pollUntilImageUrl(taskId, pollUrlHint);
  return materializeWaveSpeedOutput(output);
}

/**
 * Картинка на WaveSpeed: text-to-image или edit с референсами (URL через WaveSpeed CDN).
 * @param resolutionOverride — напр. "2k" для демо-потока; иначе env / 4k
 */
export async function generateWaveSpeedImage(
  prompt: string,
  imageInput: string[] | undefined,
  aspectRatio: string,
  resolutionOverride?: string
): Promise<WavespeedNanoGenerationResult> {
  const t0 = Date.now();
  const ar = wavespeedNanoAspectRatio(aspectRatio);

  let imageUrls: string[] | null = null;
  const hasReferenceInput = Boolean(imageInput && imageInput.length > 0);
  if (hasReferenceInput) {
    imageUrls = await prepareWaveSpeedReferenceUrls(imageInput!.slice(0, 4));
    if (imageUrls.length === 0) {
      throw new Error(
        "Не удалось подготовить фото товара для WaveSpeed. Загрузите фото на этапе «Понимание»."
      );
    }
  }

  const urls = imageUrls ? imageUrls.slice(0, 4) : null;
  if (hasReferenceInput && !urls) {
    throw new Error("Референс передан, но модель не получила фото — генерация без фото запрещена");
  }

  const family: ImageFamily = process.env.WAVESPEED_IMAGE_FAMILY?.trim().toLowerCase() === "nano" ? "nano" : "gpt";
  const primary = buildRequest(family, prompt, ar, urls, resolutionOverride);
  let imageUrl: string;
  try {
    imageUrl = await runImageModel(primary.pathRel, primary.body);
  } catch (error) {
    // Долгое ожидание не повторяем: клиент ждал бы вдвое дольше
    const message = error instanceof Error ? error.message : String(error);
    // Пустой баланс и неверный ключ запасная модель не исправит
    if (message.includes("Превышено время ожидания") || /insufficient|unauthorized|POST 401/i.test(message)) throw error;
    console.warn("⚠️ [WaveSpeed] основная модель не справилась, пробуем запасную:", message.slice(0, 300));
    const spare = buildRequest(family === "gpt" ? "nano" : "gpt", prompt, ar, urls, resolutionOverride);
    imageUrl = await runImageModel(spare.pathRel, spare.body);
  }

  console.log(`⏱️ [WaveSpeed] всего до URL: ${Date.now() - t0} ms`);

  return {
    imageUrl,
    referenceUsed: Boolean(imageUrls && imageUrls.length > 0),
  };
}
