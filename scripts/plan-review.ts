/**
 * Планы по настоящим данным кабинета тем же кодом, что на сайте.
 * Режимы: PLAN_SWEEP=1 — все товары без ИИ (бесплатно); по умолчанию — десять разобранных случаев в файл на оценку
 * (платно); PLAN_WRITE=<число> — написать столько планов в кабинет, как это делает сайт (платно).
 * Запуск: npx tsx --env-file=.env.local scripts/plan-review.ts <user_id> <файл замечаний>
 */
import { writeFileSync } from "node:fs";
import { frame, schedule } from "@/lib/seller-hub/plan-state/composer";
import { planProducts } from "@/lib/seller-hub/plan-state/from-snapshot";
import { renderPlanText } from "@/lib/seller-hub/plan-state/render";
import { planAsk, runPlans } from "@/lib/seller-hub/plan-state/run";
import { writePlan } from "@/lib/seller-hub/plan-state/write";
import { composeSnapshot } from "@/lib/seller-hub/sync/derive";
import { SyncStore } from "@/lib/seller-hub/sync/store";
import { createServerClient } from "@/lib/supabase/server";

const CASES = ["999504771", "999504749", "999504767", "999504744", "999468964", "999468906", "999469099", "999468907", "999468961", "999504735"];

async function main() {
  const [userId, notesFile] = process.argv.slice(2);
  if (!userId || !notesFile) throw new Error("нужны user_id и файл замечаний");
  const db = createServerClient();
  const composed = await composeSnapshot(new SyncStore(db), db, { userId, marketplaceId: "wildberries" });
  if (!composed) throw new Error("нет снимка");
  const { data, error } = await db.from("seller_hub_tasks").select("id, nm_id, task_type, title, severity, evidence").eq("user_id", userId).eq("status", "active").limit(1000);
  if (error) throw new Error(error.message);
  const tasks = (data ?? []).map((t) => ({ taskId: String(t.id), nmId: (t.nm_id as string | null) ?? null, type: String(t.task_type), title: String(t.title), severity: String(t.severity), evidence: (t.evidence ?? {}) as Record<string, unknown> }));

  const write = Number(process.env.PLAN_WRITE) || 0;
  if (write > 0) {
    const r = await runPlans({ db, userId, snapshot: composed.snapshot, tasks, nowMs: Date.now(), limit: write });
    console.log(`записано ${r.written}, не прошли проверку ${r.rejected.length}, без изменений ${r.unchanged}, ждут ${r.pending}, $${r.costUsd.toFixed(3)}`);
    writeFileSync(notesFile, r.rejected.map((x) => `${x.nmId}: ${x.blockers.join("; ")}`).join("\n"));
    return;
  }

  const products = planProducts(composed.snapshot, tasks);
  const sweep = Boolean(process.env.PLAN_SWEEP);
  const list = sweep ? products : CASES.flatMap((nm) => products.filter((p) => p.nmId === nm));
  let out = `# Десять планов\n\nПо каждому напишите номер и **годится**, **частично** или **нет**, и что не так.\n`;
  const notes: string[] = [];
  let spent = 0;
  let passed = 0;
  let total = 0;
  for (const [i, product] of list.entries()) {
    out += `\n---\n\n## ${i + 1}. ${product.title}\n`;
    const skeleton = frame(product.input);
    if (skeleton.kind !== "plan") {
      out += `\nЗаказы за 28 дней: ${product.input.orders28} (было ${product.input.ordersPrev28}).\n\n${skeleton.text}\n`;
      continue;
    }
    if (sweep) {
      out += renderPlanText(product, skeleton, "без ИИ", [], schedule(skeleton, []));
      continue;
    }
    const plan = await writePlan(product, skeleton, planAsk, (title, causes, s) => renderPlanText(product, skeleton, title, causes, s));
    total += 1;
    if (!plan) {
      out += `\n*Автор не дал годного ответа: план не показывается.*\n`;
      continue;
    }
    spent += plan.costUsd;
    out += renderPlanText(product, skeleton, plan.title, plan.causes, plan.schedule);
    if (plan.blockers.length > 0) out += `\n*Проверяющий не пропустил этот план: на сайте он не появится.*\n`;
    else passed += 1;
    notes.push(`## ${i + 1}. ${product.title}\nзапреты: ${plan.blockers.join(" | ") || "нет"}\nсоветы: ${plan.advice.join(" | ")}`);
  }
  if (sweep) {
    writeFileSync(notesFile, out);
    console.log("сводный прогон записан, товаров", list.length);
    return;
  }
  writeFileSync("docs/seller-hub/plans-for-review.md", out);
  writeFileSync(notesFile, notes.join("\n\n"));
  console.log(`прошли проверку ${passed} из ${total}, потрачено $${spent.toFixed(3)}`);
}

main().catch((e) => {
  console.error(e instanceof Error ? e.message : e);
  process.exit(1);
});
