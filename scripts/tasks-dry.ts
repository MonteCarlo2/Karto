/**
 * Только чтение: пересчёт задач по настоящим данным кабинета в памяти (в базу ничего не пишется)
 * и сверка денежных цифр задач с расчётом планов.
 * Запуск: npx tsx --env-file=.env.local scripts/tasks-dry.ts <user_id> <файл>
 */
import { writeFileSync } from "node:fs";
import { productUnitSaleEconomics } from "@/lib/seller-hub/product-unit-sale";
import { money } from "@/lib/seller-hub/plan-state/composer";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import { composeSnapshot } from "@/lib/seller-hub/sync/derive";
import { DEFAULT_TASK_THRESHOLDS } from "@/lib/seller-hub/task-engine/config";
import { reconcileTasks } from "@/lib/seller-hub/task-engine/engine";
import { taskFactsFromSnapshot } from "@/lib/seller-hub/task-engine/facts";
import { parseTaskReconcileBody } from "@/lib/seller-hub/task-engine/parse";
import { createServerClient } from "@/lib/supabase/server";

async function main() {
  const [userId, out] = process.argv.slice(2);
  if (!userId || !out) throw new Error("нужны user_id и файл");
  const db = createServerClient();
  const composed = await composeSnapshot(new SyncStore(db), db, { userId, marketplaceId: "wildberries" });
  if (!composed) throw new Error("нет снимка");
  const { snapshot } = composed;
  const facts = taskFactsFromSnapshot(snapshot, { taxRatePercent: null });
  const body = parseTaskReconcileBody(JSON.parse(JSON.stringify({ marketplaceId: "wildberries", products: facts.products, store: facts.store })));
  if (!body) throw new Error("разбор не прошёл");
  const result = reconcileTasks({ now: new Date().toISOString(), storeId: "wildberries", facts: body.products, baselines: {}, store: body.store, settings: { thresholds: DEFAULT_TASK_THRESHOLDS, disabledTypes: [], skuOverrides: [], taxRatePercent: null }, tasks: [], events: [] });

  let text = "";
  for (const t of result.tasks) text += `\n### ${t.type} ${t.nmId} [${t.severity}]\n${t.description}\n→ ${t.recommendation}\n`;
  writeFileSync(out, text);
  const count: Record<string, number> = {};
  for (const t of result.tasks) count[t.type.slice(5)] = (count[t.type.slice(5)] ?? 0) + 1;
  console.log("задач", result.tasks.length, JSON.stringify(count));

  // Сверка: задача и план должны давать одну прибыль и одну безубыточную цену.
  let checked = 0;
  const differ: string[] = [];
  const losing: string[] = [];
  for (const item of snapshot.items) {
    const nmId = item.externalId;
    const price = item.discountedPrice ?? null;
    const unit = productUnitSaleEconomics({ realization: snapshot.realization, paidStorage: snapshot.paidStorage, nmId, costPerUnit: item.costPrice ?? null, taxRatePercent: null, currentPrice: price, stockFbo: item.stockFbo ?? null });
    const periods = Object.entries(snapshot.realization?.periods ?? {}).map(([days, p]) => ({ days: Number(days), row: p.byNm[nmId]?.current }));
    const plan = money({ periods, cost: item.costPrice ?? null, priceBuyer: price, storagePerSale: unit?.s ?? 0 });
    if (!unit?.fresh || unit.u == null || !plan) continue;
    checked += 1;
    if (Math.abs(unit.u - plan.profit) > 1 || unit.breakEvenPrice !== plan.breakEven) differ.push(`${nmId}: задача ${Math.round(unit.u)}/${unit.breakEvenPrice}, план ${plan.profit}/${plan.breakEven}`);
    if (unit.u < 0) losing.push(`${nmId} ${Math.round(unit.u)} ₽`);
  }
  console.log("сверено товаров", checked, "расхождений", differ.length, differ.slice(0, 5).join("; "));
  console.log("убыточные по свежим расходам:", losing.join(", "));
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
