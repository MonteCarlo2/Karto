import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SellerTask } from "@/lib/seller-hub/task-engine/types";
import { buildTaskFeed, groupTitle, shownInTasks, type FeedAi, type FeedEntry } from "./task-feed";

let n = 0;
const task = (type: string, nmId: string, severity = "important", evidence: Record<string, unknown> = {}): SellerTask => ({ id: String(++n), type, nmId, severity, evidence } as unknown as SellerTask);
const plan = (nmId: string, patch: Partial<NonNullable<FeedAi["finding"]>> = {}): FeedAi => ({ key: nmId, nmId, severity: "important", finding: { origin: "signal", strategy: {}, ...patch } });
const ids = (feed: Array<FeedEntry<FeedAi>>) => feed.flatMap((e) => (e.kind === "task" ? [e.task.id] : e.kind === "group" ? e.tasks.map((t) => t.id) : e.inside.map((t) => t.id)));

describe("список задач", () => {
  const tasks = [
    task("TASK_SALES_DROP", "1", "critical"),
    task("TASK_EXCESS_STOCK", "1"),
    ...["2", "3", "4"].flatMap((nm) => [task("TASK_NO_SALES", nm, "important", { frozen_rub: 1000, frozen_basis: "cost" }), task("TASK_EXCESS_STOCK", nm, "important", { frozen_rub: 900, frozen_basis: "cost" })]),
    ...["5", "6", "7"].map((nm) => task("TASK_LOW_CONTENT_SCORE", nm, "opportunity")),
    task("TASK_LOW_STOCK", "8"),
    task("TASK_NEGATIVE_MARGIN", "9", "critical"),
  ];

  it("ни одна задача не теряется и не показывается дважды", () => {
    const feed = buildTaskFeed(tasks, [plan("1")], { grouped: true });
    assert.deepEqual(ids(feed).sort(), tasks.map((t) => t.id).sort());
  });
  it("задачи товара с планом лежат внутри плана", () => {
    const first = buildTaskFeed(tasks, [plan("1")], { grouped: true }).find((e) => e.kind === "plan")!;
    assert.equal(first.kind === "plan" && first.inside.length, 2);
  });
  it("непродающиеся и слабые карточки объединены; деньги считаются по товару один раз", () => {
    const feed = buildTaskFeed(tasks, [plan("1")], { grouped: true });
    const groups = feed.flatMap((e) => (e.kind === "group" ? [e] : []));
    assert.deepEqual(groups.map(groupTitle), ["Не продаются: 3 товара", "Карточки заполнены не полностью: 3 товара"]);
    assert.match(groups[0]!.problem, /3\s?000/);
    assert.equal(feed.length, 5);
  });
  it("срочное не прячется в группу", () => {
    assert.ok(buildTaskFeed(tasks, [], { grouped: true }).some((e) => e.kind === "task" && e.task.nmId === "9"));
  });
  it("при поиске или выборе товара всё показано по отдельности", () => {
    assert.equal(buildTaskFeed(tasks, [plan("1")], { grouped: false }).length, tasks.length + 1);
  });
  it("непринятый план из чата в список задач не попадает", () => {
    assert.equal(shownInTasks(plan("1", { origin: "chat" })), false);
    assert.equal(shownInTasks(plan("1", { origin: "chat", ownerAccepted: true })), true);
    assert.equal(shownInTasks(plan("1")), true);
  });
});
