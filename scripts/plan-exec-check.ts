/**
 * Только чтение, без ИИ и без записи: что на самом деле произойдёт, если принять план. Для плана по каждому товару
 * каждый шаг программы прогоняется через те же функции, что сайт использует после «Принять».
 * Запуск: npx tsx --env-file=.env.local scripts/plan-exec-check.ts <user_id>
 */
import { findingProposals } from "@/lib/seller-hub/agent/ai-finding-proposals";
import { loadScenarioProducts } from "@/lib/seller-hub/agent/scenario-inputs";
import { adsStepProposal } from "@/lib/seller-hub/agent/strategy-step-proposals";
import { programSteps, type Strategy } from "@/lib/seller-hub/agent/strategy";
import { loadCardQuality } from "@/lib/seller-hub/plan-state/card-facts";
import { frame, schedule } from "@/lib/seller-hub/plan-state/composer";
import { planProducts } from "@/lib/seller-hub/plan-state/from-snapshot";
import { ownerLimits } from "@/lib/seller-hub/plan-state/run";
import { toStrategy } from "@/lib/seller-hub/plan-state/to-strategy";
import { composeSnapshot } from "@/lib/seller-hub/sync/derive";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import { createServerClient } from "@/lib/supabase/server";

async function main() {
  const userId = process.argv[2]!;
  const db = createServerClient();
  const now = Date.now();
  const composed = await composeSnapshot(new SyncStore(db), db, { userId, marketplaceId: "wildberries" });
  if (!composed) throw new Error("нет снимка");
  const products = await loadScenarioProducts(db, userId, composed.snapshot, now);
  const byNm = new Map(products.map((p) => [p.nmId, p]));
  console.log("кампаний в снимке", composed.snapshot.ads?.campaigns?.length ?? 0, "статусы", (composed.snapshot.ads?.campaigns ?? []).map((c) => `${c.id}:${c.status}`).join(" "), "| статистика по", (composed.snapshot.adsStats?.campaigns ?? []).map((c) => `${c.advertId}[${Object.keys(c.byNm ?? {}).length}]`).join(" "));
  const tasksQuery = await db.from("seller_hub_tasks").select("nm_id, title, evidence").eq("user_id", userId).eq("status", "active").limit(1000);
  if (tasksQuery.error) throw new Error(tasksQuery.error.message);
  const tasks = (tasksQuery.data ?? []).map((t) => ({ nmId: (t.nm_id as string | null) ?? null, title: String(t.title), evidence: (t.evidence ?? {}) as Record<string, unknown> }));
  // Планы строятся заново тем же кодом, что на сервере, но без ИИ: тексты причин на выполнение не влияют.
  const data = planProducts(composed.snapshot, tasks, await ownerLimits(db, userId), await loadCardQuality(db, userId, composed.snapshot.items)).flatMap((p) => {
    if (!tasks.some((t) => t.nmId === p.nmId)) return [];
    const skeleton = frame(p.input);
    if (skeleton.kind !== "plan") return [];
    return [{ nm_id: p.nmId, title: "План", strategy: toStrategy({ title: "План", causes: [], skeleton, schedule: schedule(skeleton, skeleton.candidates.map((c) => ({ id: c.id, why: "" }))), blockers: [], advice: [], costUsd: 0, calls: 0 }, p) }];
  });
  console.log("планов", data.length);
  const tally: Record<string, number> = {};
  const bump = (k: string) => (tally[k] = (tally[k] ?? 0) + 1);
  for (const row of data) {
    const strategy = row.strategy as Strategy;
    const product = byNm.get(String(row.nm_id));
    if (!product) {
      bump("нет товара");
      continue;
    }
    for (const ref of programSteps(strategy)) {
      const a = ref.step.action;
      let result: string;
      if (a.type === "price") {
        const made = findingProposals({ findings: [{ nmId: String(row.nm_id), title: row.title, humanAdvice: "", action: { type: "price", direction: a.direction, stepPercent: a.stepPercent, reason: a.reason }, ownerAccepted: true }], scenarios: [], products, taken: new Set(), states: new Map(), lastChangeAt: new Map(), nowMs: now, existingCount: 0 });
        result = made.proposals[0]?.title.replace(/«.*»/, "") ?? `НЕ ПРЕДЛОЖИТ: ${made.skipped[0]?.reason ?? "без причины"}`;
      } else {
        const made = adsStepProposal({ ref, findingId: "x", nmId: String(row.nm_id), planTitle: row.title, goal: strategy.goal, product });
        result = made.proposal?.title ?? `НЕ ПРЕДЛОЖИТ: ${made.skip}`;
      }
      bump(`${a.type} ${result.startsWith("НЕ") ? "не сработает" : "ок"}`);
      console.log(row.nm_id, "| план:", ref.step.step.slice(0, 80), "| сайт:", result.slice(0, 120));
    }
    for (const s of strategy.steps) if (!s.action && /Поставить рекламу|Поднять цену|Снизить цену|Вернуть цену|Войти в акцию|Выйти из акции|название|характеристики|описание/.test(s.step)) bump(`руками: ${s.step.slice(0, 40)}`);
  }
  console.log(tally);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
