/**
 * Кредиты внутри сессии Потока (visual_state в visual_data).
 */
import type { SupabaseClient } from "@supabase/supabase-js";
import { creditsPerFlowGrant, photoCreditCost } from "@/lib/credits-pricing";
import { DEMO_FLOW_VISUAL_LIMIT, DEMO_FLOW_IMAGE_RESOLUTION } from "@/lib/demo-flow";

export type FlowCreditsState = {
  credits_remaining: number;
  credits_total: number;
  credits_spent: number;
  /** legacy */
  generation_used?: number;
  generation_limit?: number;
};

function toNonNeg(n: unknown): number {
  const v = Number(n);
  return Number.isFinite(v) && v > 0 ? Math.floor(v) : 0;
}

export function parseFlowCreditsState(
  raw: Record<string, unknown> | null | undefined
): FlowCreditsState {
  const credits_total = toNonNeg(raw?.credits_total);
  const credits_remaining = Math.max(
    0,
    raw?.credits_remaining != null
      ? Math.floor(Number(raw.credits_remaining))
      : credits_total
  );
  const credits_spent = toNonNeg(raw?.credits_spent);
  return {
    credits_remaining,
    credits_total,
    credits_spent,
    generation_used: toNonNeg(raw?.generation_used),
    generation_limit: toNonNeg(raw?.generation_limit),
  };
}

export async function seedFlowSessionCredits(
  supabase: SupabaseClient,
  sessionId: string,
  opts: { isDemo: boolean; flowPlanVolume: number }
): Promise<FlowCreditsState> {
  let total: number;
  if (opts.isDemo) {
    // 5 фото 2K
    total = DEMO_FLOW_VISUAL_LIMIT * photoCreditCost(DEMO_FLOW_IMAGE_RESOLUTION);
  } else {
    total = creditsPerFlowGrant(opts.flowPlanVolume);
  }

  const state: FlowCreditsState = {
    credits_remaining: total,
    credits_total: total,
    credits_spent: 0,
    generation_used: 0,
    generation_limit: opts.isDemo ? DEMO_FLOW_VISUAL_LIMIT : Math.floor(total / 100),
  };

  const { error } = await supabase.from("visual_data").upsert(
    {
      session_id: sessionId,
      visual_state: state,
    },
    { onConflict: "session_id" }
  );
  if (error) {
    console.warn("[flow-credits] seed failed:", error.message);
  }
  return state;
}

export async function getFlowSessionCredits(
  supabase: SupabaseClient,
  sessionId: string
): Promise<FlowCreditsState | null> {
  const { data, error } = await supabase
    .from("visual_data")
    .select("visual_state")
    .eq("session_id", sessionId)
    .maybeSingle();
  if (error || !data) return null;
  return parseFlowCreditsState(
    (data as { visual_state?: Record<string, unknown> }).visual_state
  );
}

export async function consumeFlowSessionCredits(
  supabase: SupabaseClient,
  sessionId: string,
  amount: number,
  opts?: { generationUnits?: number }
): Promise<{ ok: boolean; state?: FlowCreditsState; error?: string }> {
  if (amount <= 0) {
    const cur = await getFlowSessionCredits(supabase, sessionId);
    return { ok: true, state: cur ?? undefined };
  }

  // Проверка остатка и списание — одна команда в базе: параллельные запросы не потратят лишнего.
  const { data, error } = await supabase.rpc("consume_flow_credits", {
    p_session: sessionId,
    p_amount: amount,
    p_units: Math.max(1, opts?.generationUnits ?? 1),
  });
  if (error) return { ok: false, error: error.message };
  if (!data) {
    const current = await getFlowSessionCredits(supabase, sessionId);
    if (!current) return { ok: false, error: "no_flow_credits_state" };
    return { ok: false, error: "insufficient_flow_credits", state: current };
  }
  return { ok: true, state: parseFlowCreditsState(data as Record<string, unknown>) };
}

/** Возврат кредитов при сбое генерации. */
export async function refundFlowSessionCredits(
  supabase: SupabaseClient,
  sessionId: string,
  amount: number,
  generationUnits = 1
): Promise<FlowCreditsState | null> {
  if (amount <= 0) return null;
  const { data, error } = await supabase.rpc("refund_flow_credits", {
    p_session: sessionId,
    p_amount: amount,
    p_units: generationUnits,
  });
  if (error) console.error("[flow-credits] не удалось вернуть кредиты:", sessionId, amount, error.message);
  return data ? parseFlowCreditsState(data as Record<string, unknown>) : null;
}

/** Сжигание остатка при завершении Потока. */
export async function burnFlowSessionCredits(
  supabase: SupabaseClient,
  sessionId: string
): Promise<void> {
  const current = await getFlowSessionCredits(supabase, sessionId);
  if (!current || current.credits_remaining <= 0) return;
  await consumeFlowSessionCredits(supabase, sessionId, current.credits_remaining, { generationUnits: 1 });
}

/** Состояние этапа «Визуал» сохраняется поверх имеющегося; поля кредитов извне изменить нельзя. */
export async function mergeFlowVisualState(
  supabase: SupabaseClient,
  sessionId: string,
  patch: Record<string, unknown>,
  remove: string[] = []
): Promise<{ error: { message: string } | null }> {
  const { error } = await supabase.rpc("merge_flow_visual_state", {
    p_session: sessionId,
    p_patch: patch,
    p_remove: remove,
  });
  return { error };
}
