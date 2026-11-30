import { recordAction } from "@/lib/seller-hub/action-log";
import { evaluateAutopay, validateAutopayParams, type AutopayParams } from "@/lib/seller-hub/ads-agent";
import { parseAdDepositRequest } from "@/lib/seller-hub/ads-deposit";
import { evaluateSpendGuard, parseSpendGuards, type SpendGuard } from "@/lib/seller-hub/ads-spend-guard";
import { moscowDateKey } from "@/lib/seller-hub/complete-days";
import { openSellerHubWbToken } from "@/lib/seller-hub/wb-token";
import { isSandboxOn } from "@/lib/seller-hub/sandbox";
import { supabaseSellerHubSecretDb } from "@/lib/seller-hub/wb-token-store";
import { fetchWbAdsSnapshot, fetchWbAdsStats } from "@/lib/services/wildberries/advert-client";
import { depositWbAdBudget, toggleWbAdCampaign } from "@/lib/services/wildberries/ads-write-client";
import { createServerClient } from "@/lib/supabase/server";

/**
 * Автопилот автопополнения: серверный проход по пользователям, у которых правило «Автопополнение» включено в режиме «автопилот».
 * Деньги двигаются только в рамках правила: порог остатка, разовая сумма, суточный лимит на кампанию, не больше, чем на счёте продвижения.
 * Каждое пополнение проходит те же проверки, что у ручной кнопки, и записывается в журнал от имени агента.
 * При первой ошибке WB проход пользователя останавливается: повторять запись про деньги вслепую нельзя.
 */

export type AutopilotUserResult = {
  userId: string;
  decisions: Array<{ campaignId: string; sumRub: number; reason: string }>;
  executed: Array<{ campaignId: string; sumRub: number }>;
  skipped: string[];
  error?: string;
};

const running = new Set<string>();

export async function runAutopayForUser(userId: string, dry: boolean): Promise<AutopilotUserResult> {
  const out: AutopilotUserResult = { userId, decisions: [], executed: [], skipped: [] };
  if (running.has(userId)) {
    out.skipped.push("Проход для пользователя уже идёт");
    return out;
  }
  running.add(userId);
  try {
    const supabase = createServerClient();
    const { data: rules } = await supabase.from("seller_hub_agent_rules").select("params, enabled, mode").eq("user_id", userId).eq("agent", "ads").eq("kind", "autopay").limit(1);
    const rule = rules?.[0];
    if (!rule || rule.enabled !== true || rule.mode !== "auto") {
      out.skipped.push("Автопополнение не включено в режиме автопилота");
      return out;
    }
    const p = (rule.params ?? {}) as Record<string, unknown>;
    const params: AutopayParams = { minBudgetRub: Number(p.minBudgetRub), topUpRub: Number(p.topUpRub), dailyCapRub: Number(p.dailyCapRub) };
    const invalid = validateAutopayParams(params);
    if (invalid) {
      out.skipped.push(`Параметры правила неверны: ${invalid}`);
      return out;
    }

    const opened = await openSellerHubWbToken(userId, supabaseSellerHubSecretDb(supabase));
    if (!opened.ok) {
      out.skipped.push("Кабинет Wildberries не подключён или токен недоступен");
      return out;
    }
    const snapshot = await fetchWbAdsSnapshot(opened.token);

    const dayStart = new Date(`${moscowDateKey(Date.now())}T00:00:00+03:00`).toISOString();
    const { data: actions } = await supabase.from("seller_hub_agent_actions").select("target_id, request").eq("user_id", userId).eq("agent", "ads").eq("action", "ad_deposit").eq("result", "ok").gte("created_at", dayStart);
    const depositedToday: Record<string, number> = {};
    for (const a of actions ?? []) {
      const sum = (a.request as { sum?: unknown } | null)?.sum;
      if (a.target_id != null && typeof sum === "number") depositedToday[String(a.target_id)] = (depositedToday[String(a.target_id)] ?? 0) + sum;
    }

    const { deposits, skipped } = evaluateAutopay({ params, campaigns: snapshot.campaigns, depositedTodayRub: depositedToday, accountRub: snapshot.accountNet ?? null });
    out.decisions = deposits.map((d) => ({ campaignId: d.campaignId, sumRub: d.sumRub, reason: d.reason }));
    out.skipped.push(...skipped.map((s) => `${s.campaignName}: ${s.reason}`));
    if (dry) return out;

    for (const d of deposits) {
      const parsed = parseAdDepositRequest({ campaignId: Number(d.campaignId), sum: d.sumRub, confirmSum: d.sumRub });
      if (!parsed.ok) {
        out.error = parsed.error;
        break;
      }
      try {
        const result = await depositWbAdBudget(opened.token, parsed.request);
        await recordAction({ userId, agent: "ads", action: "ad_deposit", targetId: Number(d.campaignId), request: { campaignId: Number(d.campaignId), sum: d.sumRub, rule: "autopay" }, result: result.ok ? "ok" : "error", message: result.ok ? d.reason : (result.error ?? null), initiator: "agent" });
        if (!result.ok) {
          out.error = result.error ?? "WB не принял пополнение";
          break;
        }
        out.executed.push({ campaignId: d.campaignId, sumRub: d.sumRub });
      } catch (e) {
        out.error = e instanceof Error ? e.message : "Ошибка пополнения";
        await recordAction({ userId, agent: "ads", action: "ad_deposit", targetId: Number(d.campaignId), request: { campaignId: Number(d.campaignId), sum: d.sumRub, rule: "autopay" }, result: "error", message: out.error, initiator: "agent" });
        break;
      }
    }
    return out;
  } catch (e) {
    out.error = e instanceof Error ? e.message : "Ошибка прохода";
    return out;
  } finally {
    running.delete(userId);
  }
}

/** Пользователи, у которых включён автопилот автопополнения. */
export async function usersWithAutopay(): Promise<string[]> {
  const { data } = await createServerClient().from("seller_hub_agent_rules").select("user_id").eq("agent", "ads").eq("kind", "autopay").eq("enabled", true).eq("mode", "auto");
  return [...new Set((data ?? []).map((r) => String(r.user_id)))];
}

/**
 * Предел расхода пробной рекламы. Правило одно на пользователя (agent «ads», kind «spend_guard»), в params список проб.
 * Пауза денег не тратит, поэтому при ошибке WB проба просто остаётся в списке до следующего прохода.
 */
export async function addSpendGuard(userId: string, guard: SpendGuard): Promise<boolean> {
  if (parseSpendGuards({ guards: [guard] }).length === 0) return false;
  const supabase = createServerClient();
  const { data, error } = await supabase.from("seller_hub_agent_rules").select("id, params").eq("user_id", userId).eq("agent", "ads").eq("kind", "spend_guard").limit(1);
  if (error) return false;
  const row = data?.[0];
  const guards = [...parseSpendGuards(row?.params).filter((g) => g.campaignId !== guard.campaignId), guard];
  const write = row
    ? await supabase.from("seller_hub_agent_rules").update({ params: { guards }, enabled: true, mode: "auto", updated_at: new Date().toISOString() }).eq("id", row.id).eq("user_id", userId)
    : await supabase.from("seller_hub_agent_rules").insert({ user_id: userId, agent: "ads", kind: "spend_guard", mode: "auto", enabled: true, params: { guards } });
  return !write.error;
}

export async function runSpendGuardForUser(userId: string, dry: boolean): Promise<{ userId: string; paused: string[]; skipped: string[]; error?: string }> {
  const out: { userId: string; paused: string[]; skipped: string[]; error?: string } = { userId, paused: [], skipped: [] };
  const key = `guard:${userId}`;
  if (running.has(key)) {
    out.skipped.push("Проход для пользователя уже идёт");
    return out;
  }
  running.add(key);
  try {
    const supabase = createServerClient();
    const { data: rules } = await supabase.from("seller_hub_agent_rules").select("id, params, enabled").eq("user_id", userId).eq("agent", "ads").eq("kind", "spend_guard").limit(1);
    const rule = rules?.[0];
    const guards = rule?.enabled === true ? parseSpendGuards(rule.params) : [];
    if (guards.length === 0) return out;
    // В песочнице ничего в WB не меняем.
    if (await isSandboxOn(supabase, userId)) {
      out.skipped.push("Включена песочница");
      return out;
    }
    const opened = await openSellerHubWbToken(userId, supabaseSellerHubSecretDb(supabase));
    if (!opened.ok) {
      out.skipped.push("Кабинет Wildberries не подключён или токен недоступен");
      return out;
    }
    const today = moscowDateKey(Date.now());
    const since = guards.map((g) => g.since).sort()[0]!;
    // WB отдаёт статистику не дальше 31 дня назад.
    const floor = moscowDateKey(Date.now() - 30 * 86_400_000);
    const stats = await fetchWbAdsStats(opened.token, guards.map((g) => Number(g.campaignId)), since > floor ? since : floor, today);
    const left: SpendGuard[] = [];
    for (const guard of guards) {
      const own = stats.campaigns.find((c) => c.advertId === guard.campaignId);
      const days = own?.days.filter((d) => d.date >= guard.since) ?? [];
      const sum = own ? days.reduce((a, d) => ({ spend: a.spend + d.spend, orders: a.orders + d.orders }), { spend: 0, orders: 0 }) : null;
      const decision = evaluateSpendGuard(guard, sum, today);
      if (decision.action === "keep") {
        left.push(guard);
        continue;
      }
      if (decision.action === "release") continue;
      if (dry) {
        out.paused.push(guard.campaignId);
        left.push(guard);
        continue;
      }
      const result = await toggleWbAdCampaign(opened.token, Number(guard.campaignId), "pause");
      await recordAction({ userId, agent: "ads", action: "ad_pause", targetId: Number(guard.campaignId), request: { campaignId: Number(guard.campaignId), rule: "spend_guard", capRub: guard.capRub }, result: result.ok ? "ok" : "error", message: result.ok ? decision.reason : (result.error ?? null), initiator: "agent" });
      if (result.ok) out.paused.push(guard.campaignId);
      else {
        out.error = result.error ?? "WB не поставил кампанию на паузу";
        left.push(guard);
      }
    }
    if (!dry && left.length !== guards.length) {
      await supabase.from("seller_hub_agent_rules").update({ params: { guards: left }, enabled: left.length > 0, updated_at: new Date().toISOString() }).eq("id", rule!.id).eq("user_id", userId);
    }
    return out;
  } catch (e) {
    out.error = e instanceof Error ? e.message : "Ошибка прохода";
    return out;
  } finally {
    running.delete(key);
  }
}

export async function usersWithSpendGuard(): Promise<string[]> {
  const { data } = await createServerClient().from("seller_hub_agent_rules").select("user_id").eq("agent", "ads").eq("kind", "spend_guard").eq("enabled", true);
  return [...new Set((data ?? []).map((r) => String(r.user_id)))];
}
