/**
 * Постоянное хранение результатов генерации (фото). Временные ссылки провайдера и файлы на диске сервера
 * (/api/serve-file) пропадают при перезапуске и выкладке, поэтому всё, что пользователь должен видеть потом,
 * кладём в наше хранилище и отдаём постоянную ссылку.
 */

import { lookup } from "dns/promises";
import fs from "fs/promises";
import { BlockList, isIP } from "net";
import { downloadRemoteBufferRobust, getWritableFilePath } from "@/lib/services/image-processing";
import { createServerClient } from "@/lib/supabase/server";

const BUCKET = "generated-images";
const ATTEMPTS = 3;
const UPLOAD_TIMEOUT_MS = 40_000;

export function isPermanentMediaUrl(url: string): boolean {
  try {
    const u = new URL(url);
    return (u.hostname.endsWith(".supabase.co") || u.hostname.endsWith(".supabase.in")) && u.pathname.includes("/storage/v1/object/public/");
  } catch {
    return false;
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// Адреса внутренней сети: по ссылке из браузера сервер туда ходить не должен.
const internal = new BlockList();
for (const [net, bits] of [["0.0.0.0", 8], ["10.0.0.0", 8], ["100.64.0.0", 10], ["127.0.0.0", 8], ["169.254.0.0", 16], ["172.16.0.0", 12], ["192.168.0.0", 16], ["198.18.0.0", 15], ["224.0.0.0", 3]] as const) {
  internal.addSubnet(net, bits, "ipv4");
}

/** Только https и только внешний адрес. Для IPv6 разрешён лишь общедоступный диапазон 2000::/3. */
export async function isPublicHttpsUrl(url: string): Promise<boolean> {
  try {
    const u = new URL(url);
    if (u.protocol !== "https:") return false;
    const host = u.hostname.replace(/^\[|\]$/g, "");
    const addresses = isIP(host) ? [{ address: host, family: isIP(host) }] : await lookup(host, { all: true });
    return addresses.length > 0 && addresses.every((a) => (a.family === 4 ? !internal.check(a.address, "ipv4") : /^[23]/.test(a.address)));
  } catch {
    return false;
  }
}

function isImage(buffer: Buffer): boolean {
  const head = buffer.toString("ascii", 0, 12);
  return (buffer[0] === 0x89 && head.slice(1, 4) === "PNG") || (buffer[0] === 0xff && buffer[1] === 0xd8) || head.slice(8) === "WEBP" || head.startsWith("GIF8");
}

/** Ссылка из браузера: без перенаправлений и только на внешний адрес. */
async function readUntrusted(url: string): Promise<Buffer | null> {
  if (!(await isPublicHttpsUrl(url))) return null;
  const res = await fetch(url, { redirect: "error", signal: AbortSignal.timeout(90_000) });
  if (!res.ok) throw new Error("не удалось скачать: " + res.status);
  return Buffer.from(await res.arrayBuffer());
}

/** Байты картинки из любого вида ссылки, который выдаёт наш сервер или провайдер. */
async function readImage(source: string, untrusted: boolean): Promise<Buffer | null> {
  if (source.startsWith("data:")) {
    const marker = source.indexOf("base64,");
    return marker === -1 ? null : Buffer.from(source.slice(marker + 7), "base64");
  }
  if (source.startsWith("/api/serve-file")) {
    const u = new URL(source, "http://local.invalid");
    const f = u.searchParams.get("f");
    const dir = u.searchParams.get("dir");
    if (!f || f.includes("/") || f.includes("..") || (dir !== "temp" && dir !== "output")) return null;
    return fs.readFile(getWritableFilePath(f, dir));
  }
  if (/^https?:\/\//i.test(source)) return untrusted ? readUntrusted(source) : downloadRemoteBufferRobust(source, 90_000);
  return null;
}

function typeOf(buffer: Buffer): { ext: string; contentType: string } {
  if (buffer.length > 3 && buffer[0] === 0xff && buffer[1] === 0xd8) return { ext: "jpg", contentType: "image/jpeg" };
  if (buffer.length > 12 && buffer.toString("ascii", 8, 12) === "WEBP") return { ext: "webp", contentType: "image/webp" };
  return { ext: "png", contentType: "image/png" };
}

/**
 * Сохраняет картинку навсегда и возвращает постоянную ссылку. Три попытки; если все неудачны,
 * возвращает исходную ссылку (результат виден сейчас) и пишет ошибку в журнал.
 */
export async function persistImage(source: string, folder: string, options?: { untrusted?: boolean }): Promise<string> {
  const url = source.trim();
  if (!url || isPermanentMediaUrl(url)) return url;
  let lastError: unknown = null;
  for (let attempt = 1; attempt <= ATTEMPTS; attempt += 1) {
    try {
      const buffer = await readImage(url, Boolean(options?.untrusted));
      if (!buffer || buffer.length < 1024 || !isImage(buffer)) return url;
      const supabase = createServerClient();
      const { ext, contentType } = typeOf(buffer);
      const month = new Date().toISOString().slice(0, 7);
      const name = `${folder}/${month}/${Date.now()}-${Math.random().toString(36).slice(2, 10)}.${ext}`;
      const { error } = await Promise.race([
        supabase.storage.from(BUCKET).upload(name, buffer, { contentType, upsert: false, cacheControl: "31536000" }),
        sleep(UPLOAD_TIMEOUT_MS).then(() => ({ error: new Error("таймаут загрузки") })),
      ]);
      if (error) throw new Error(error.message);
      return supabase.storage.from(BUCKET).getPublicUrl(name).data.publicUrl || url;
    } catch (e) {
      lastError = e;
      if (attempt < ATTEMPTS) await sleep(1200 * attempt);
    }
  }
  console.error("[persist-media] не удалось сохранить картинку навсегда:", lastError instanceof Error ? lastError.message : lastError);
  return url;
}
