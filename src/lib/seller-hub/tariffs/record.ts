import type { SupabaseClient } from "@supabase/supabase-js";
import { recordAiUsage } from "@/lib/seller-hub/agent/ai-usage";
import { createServerClient } from "@/lib/supabase/server";
import type { UsageKind } from "./usage";

/**
 * Записать расход пользователя. Учёт никогда не ломает саму услугу: любая ошибка только пишется в журнал сервера.
 */
export async function recordUsage(userId: string, kind: UsageKind, input: { calls?: number; costUsd?: number; db?: SupabaseClient } = {}): Promise<void> {
  try {
    await recordAiUsage(input.db ?? createServerClient(), userId, { kind, calls: input.calls ?? 1, costUsd: input.costUsd ?? 0, nowMs: Date.now() });
  } catch (error) {
    console.warn(`[usage] не записан расход ${kind}:`, error instanceof Error ? error.message : error);
  }
}
