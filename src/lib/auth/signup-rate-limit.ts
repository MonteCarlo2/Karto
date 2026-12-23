import type { NextRequest } from "next/server";
import { createHash } from "node:crypto";

// Ограничение в одном процессе до обращения к внешней службе.
const WINDOW_MS = 10 * 60_000;
const MAX_KEYS = 5000;
const attempts = new Map<string, number[]>();

export function allowSignupRequest(request: NextRequest, email: string, now = Date.now()): boolean {
  const forwarded = (request.headers.get("x-forwarded-for") ?? "").split(",").map((item) => item.trim()).filter(Boolean);
  const candidate = forwarded[forwarded.length - 1] ?? request.headers.get("x-real-ip")?.trim() ?? "";
  const ip = /^[0-9a-fA-F:.]{3,45}$/.test(candidate) ? candidate : "unknown";
  const emailHash = createHash("sha256").update(email.toLowerCase()).digest("hex");
  const limits: Array<[string, number]> = [[`ip:${ip}`, 20], [`email:${emailHash}`, 4]];
  for (const [key, values] of attempts) {
    if (values.every((time) => now - time >= WINDOW_MS)) attempts.delete(key);
  }
  if (attempts.size >= MAX_KEYS && limits.some(([key]) => !attempts.has(key))) return false;
  if (limits.some(([key, max]) => (attempts.get(key) ?? []).filter((time) => now - time < WINDOW_MS).length >= max)) return false;
  for (const [key] of limits) {
    attempts.set(key, [...(attempts.get(key) ?? []).filter((time) => now - time < WINDOW_MS), now]);
  }
  return true;
}
