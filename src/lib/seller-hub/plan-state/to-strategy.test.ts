import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { frame, schedule, type ComposeInput, type Plan } from "./composer";
import type { PlanProduct } from "./from-snapshot";
import { toStrategy } from "./to-strategy";
import { writePlan, type WrittenPlan } from "./write";

const input: ComposeInput = {
  priceBuyer: 2000, cost: 500, periods: [{ days: 28, row: { N: 20, S: 40000, Pay: 28000, L: 4000, A: 0 } }], stock: 300,
  orders28: 20, ordersPrev28: 60, opens28: 1000, opensPrev28: 1000, cartPct: 10, cartPctPrev: 10, orderPct: 8, orderPctPrev: 20,
  questions: 2, contentScore: 90, photos: 8, hasVideo: true, adSpend: 900, adOrders: 0, promos: [],
};
const product = (patch: Partial<ComposeInput> = {}): PlanProduct => ({ nmId: "1", title: "Товар", input: { ...input, ...patch }, facts: {}, campaigns: [{ campaignId: "55", name: "Кампания", active: true, onlyThis: true, spend: 900, orders: 0 }] });
const written = (p: PlanProduct): WrittenPlan => {
  const skeleton = frame(p.input) as Plan;
  return { title: "Вернуть заказы", causes: ["Возможно, мешает цена"], skeleton, schedule: schedule(skeleton, []), blockers: [], advice: [], costUsd: 0, calls: 0 };
};

describe("план для сайта", () => {
  it("реклама, цена и возврат цены становятся действиями программы с теми же числами", () => {
    const p = product();
    const s = toStrategy(written(p), p);
    assert.ok(s.steps.some((x) => x.action?.type === "ads_pause" && x.action.campaignId === "55"));
    const price = s.steps.find((x) => x.action?.type === "price" && x.action.direction === "lower")!;
    assert.equal(price.action!.type === "price" && price.action.stepPercent, 3);
    assert.match(price.step, /2\s?000 ₽ → 1\s?940 ₽/);
    const back = s.steps.find((x) => x.action?.type === "price" && x.action.direction === "raise")!;
    assert.deepEqual(back.onlyIf, { metric: "orders_28d", op: "<=", value: 20 });
    assert.ok(s.steps.some((x) => x.flow === "auto_replies" && x.by === "human"));
    assert.ok(s.reviewAfterDays! <= 14);
  });
  it("кампания с несколькими товарами: убираем только этот товар", () => {
    const p = product();
    p.campaigns[0]!.onlyThis = false;
    assert.ok(toStrategy(written(p), p).steps.some((x) => x.action?.type === "ads_remove_nm"));
  });
  it("программой делается только то, что она умеет: ни одного шага «программа» без действия", () => {
    const p = product({ orders28: 0, ordersPrev28: 10, opens28: 49, opensPrev28: 217, adSpend: 0, contentScore: 40, photos: 3 });
    p.campaigns = [];
    const s = toStrategy(written(p), p);
    assert.ok(s.steps.every((x) => x.by === "human" || x.action));
    const test = s.steps.find((x) => x.action?.type === "ads_create_test")!;
    assert.ok(test.action!.type === "ads_create_test" && test.action.capRub! > 0);
  });
});

describe("проверяющий как фильтр", () => {
  const p = product();
  const skeleton = frame(p.input) as Plan;
  const author = JSON.stringify({ title: "Вернуть заказы", causes: ["Возможно, мешает цена"], actions: [] });
  const run = (checks: string[]) => {
    let n = 0;
    return writePlan(p, skeleton, async (system) => ({ text: system.startsWith("Ты директор") ? checks[Math.min(n++, checks.length - 1)]! : author, costUsd: 0.01 }), () => "план");
  };
  it("советы не запрещают план", async () => assert.equal((await run(['{"blockers":[],"advice":["добавить фото"]}']))!.blockers.length, 0));
  it("запрет возвращает план автору один раз; исправленный проходит", async () => {
    const r = (await run(['{"blockers":["причина выдумана"]}', '{"blockers":[]}']))!;
    assert.equal(r.blockers.length, 0);
    assert.equal(r.calls, 4);
  });
  it("запрет не снят или ответ нечитаем: план не показывается", async () => {
    assert.ok((await run(['{"blockers":["вредит"]}']))!.blockers.length > 0);
    assert.ok((await run(["что-то не то"]))!.blockers.length > 0);
  });
});
