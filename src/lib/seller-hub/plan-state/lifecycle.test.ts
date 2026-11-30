import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkPriceChange } from "@/lib/seller-hub/agent/guardrails";
import { DAY_MS, dueProgramSteps, evaluateStrategy, type Strategy, type StrategyState } from "@/lib/seller-hub/agent/strategy";
import { frame, schedule, type ComposeInput, type Plan } from "./composer";
import { decidePlan, type StoredPlan } from "./decide";
import type { PlanProduct } from "./from-snapshot";
import { toStrategy } from "./to-strategy";

const input: ComposeInput = {
  priceBuyer: 2000, cost: 500, periods: [{ days: 28, row: { N: 20, S: 40000, Pay: 28000, L: 4000, A: 0 } }], stock: 300,
  orders28: 20, ordersPrev28: 60, opens28: 1000, opensPrev28: 1000, cartPct: 10, cartPctPrev: 10, orderPct: 8, orderPctPrev: 20,
  questions: 0, contentScore: 90, photos: 8, hasVideo: true, adSpend: 0, adOrders: 0, promos: [],
};
const strategyOf = (patch: Partial<ComposeInput> = {}, extra: Partial<PlanProduct> = {}): Strategy => {
  const product: PlanProduct = { nmId: "1", title: "Товар", input: { ...input, ...patch }, basePrice: 2000, campaigns: [], facts: {}, ...extra };
  const skeleton = frame(product.input) as Plan;
  assert.equal(skeleton.kind, "plan");
  return toStrategy({ title: "План", causes: [], skeleton, schedule: schedule(skeleton, []), blockers: [], advice: [], costUsd: 0, calls: 0 }, product);
};
const T0 = Date.parse("2026-11-01T09:00:00Z");
const due = (s: Strategy, day: number, done: number[], lastDay: number | null, orders = 20) =>
  dueProgramSteps(s, { doneSteps: done, lastPriceDoneAtMs: lastDay == null ? null : T0 + lastDay * DAY_MS, acceptedAtMs: T0, nowMs: T0 + day * DAY_MS, current: { orders_28d: orders } }).map((r) => r.step.step);

describe("принятый план по дням", () => {
  const s = strategyOf();
  const price = s.steps.findIndex((x) => x.action?.type === "price" && x.action.direction === "lower");
  const back = s.steps.findIndex((x) => x.action?.type === "price" && x.action.direction === "raise");

  it("возврат цены не предлагается, пока цену не снижали", () => {
    assert.ok(price >= 0 && back > price);
    for (let day = 0; day <= 30; day += 1) assert.ok(!due(s, day, [], null).some((t) => t.includes("вернуть цену")), `день ${day}`);
  });
  it("после снижения возврат появляется не раньше паузы и только если заказы не выросли", () => {
    const wait = s.steps[back]!.after!.days;
    assert.ok(!due(s, wait - 1, [price], 0).some((t) => t.includes("вернуть цену")));
    assert.ok(due(s, s.steps[back]!.day + wait, [price], 0).some((t) => t.includes("вернуть цену")));
    assert.ok(!due(s, s.steps[back]!.day + wait, [price], 0, 40).some((t) => t.includes("вернуть цену")));
  });
  it("поздно нажали первый шаг: пауза всё равно соблюдается и план ждёт возврата", () => {
    const late = s.reviewAfterDays! - 1;
    assert.ok(!due(s, late + 1, [price], late).some((t) => t.includes("вернуть цену")));
    const state: StrategyState = { status: "running", acceptedAt: new Date(T0).toISOString(), doneSteps: [price] };
    assert.equal(evaluateStrategy(s, state, { orders_28d: 20 }, T0 + (s.reviewAfterDays! + 1) * DAY_MS).status, "running");
    assert.equal(evaluateStrategy(s, state, { orders_28d: 20 }, T0 + (s.reviewAfterDays! + 8) * DAY_MS).status, "observed");
  });
  it("кнопку не нажимали совсем: план закрывается после запаса", () => {
    const state: StrategyState = { status: "running", acceptedAt: new Date(T0).toISOString() };
    assert.equal(evaluateStrategy(s, state, {}, T0 + (s.reviewAfterDays! + 8) * DAY_MS).status, "observed");
  });
});

describe("что кнопка действительно сделает", () => {
  it("цена из плана проходит ограничитель сайта без урезания", () => {
    for (const patch of [{}, { priceBuyer: 1357 }, { cost: 1250, orderPct: 20 }]) {
      const f = frame({ ...input, ...patch });
      if (f.kind !== "plan" || !f.money) continue;
      const price = f.priceNow!;
      for (const to of f.prices) {
        const check = checkPriceChange({ currentBase: price, currentDiscount: 0, proposedBase: to, proposedDiscount: 0, breakEvenBuyerPrice: f.money.breakEven, stock: 10, lastChangeAt: null, nowMs: T0 });
        if (to === f.prices[0]) assert.ok(check.ok && Math.abs(check.final!.buyerPrice - to) <= 1, `${price} → ${to}: ${JSON.stringify(check.issues)}`);
      }
    }
  });
  it("скидка не ниже безубыточной с запасом: ниже кнопка бы не пустила", () => {
    const f = frame({ ...input, cost: 1200 });
    if (f.kind === "plan") for (const c of f.candidates) if (c.id === "price_down") assert.ok(f.prices.every((p) => p >= f.money!.breakEven * 1.05));
  });
  it("владелец запретил цены и рекламу: их нет в плане", () => {
    const f = frame({ ...input, adSpend: 900, adOrders: 0, questions: 1, forbid: ["prices", "ads"] });
    assert.ok(f.kind !== "plan" || !f.candidates.some((c) => c.id.startsWith("price") || c.id.startsWith("ad_") || c.id.startsWith("promo")));
  });
  it("своя нижняя цена и маленький шаг владельца соблюдаются", () => {
    const low = frame({ ...input, minPrice: 1990 }) as Plan;
    assert.ok(!low.candidates.some((c) => c.id === "price_down") || low.prices.every((p) => p >= 1990));
    const small = frame({ ...input, maxStepPct: 2 }) as Plan;
    assert.ok(small.prices.every((p) => p >= 2000 * 0.96));
  });
  it("остаток не загрузился: ничего не советуем", () => assert.equal(frame({ ...input, stock: null }).kind, "observe"));
  it("карточку программа не обещает менять сама", () => {
    const s = strategyOf({ contentScore: 40, photos: 3, cartPct: 6 });
    assert.ok(!s.steps.some((x) => /покажем «было/.test(x.step)));
  });
  it("реклама в двух кампаниях: шаг на каждую идущую, остановленную не трогаем", () => {
    const campaign = (campaignId: string, active: boolean) => ({ campaignId, name: campaignId, active, onlyThis: true, spend: 500, orders: 0 });
    const s = strategyOf({ adSpend: 900 }, { campaigns: [campaign("1", true), campaign("2", true), campaign("3", false)] });
    assert.deepEqual(s.steps.flatMap((x) => (x.action?.type === "ads_pause" ? [x.action.campaignId] : [])), ["1", "2"]);
  });
  it("выход из акции с большим скачком цены кнопкой не делается", () => {
    const promos = [{ id: "7", name: "A", planPrice: 100, inAction: true }];
    assert.ok(!strategyOf({ promos }, { basePrice: 4000 }).steps.some((x) => x.action?.type === "promo_exit"));
    assert.ok(strategyOf({ promos }, { basePrice: 2100 }).steps.some((x) => x.action?.type === "promo_exit"));
  });
});

describe("когда платим за новый план", () => {
  const now = T0;
  const next = { fingerprint: "a", version: "p2", price: 100, required: ["x"] };
  const row = (patch: Partial<StoredPlan> = {}): StoredPlan => ({ status: "open", signal_fp: "a", owner_accepted: false, strategy_state: {}, last_seen_at: new Date(now - DAY_MS).toISOString(), algorithm_view: { plans: "p2", price: 100, required: ["x"] }, ...patch });

  it("ничего не изменилось: не платим", () => assert.equal(decidePlan(row(), next, now), "keep"));
  it("непрошедший проверку не переписывается каждый пересчёт", () => assert.equal(decidePlan(row({ status: "faded", algorithm_view: { plans: "p2", rejected: true, price: 100, required: ["x"] } }), next, now), "keep"));
  it("проблема мигнула и вернулась: возвращаем бесплатно", () => assert.equal(decidePlan(row({ status: "faded" }), next, now), "revive"));
  it("мелкое колебание не переписывает, смена цены переписывает", () => {
    assert.equal(decidePlan(row({ signal_fp: "b" }), next, now), "keep");
    assert.equal(decidePlan(row({ signal_fp: "b" }), { ...next, price: 110 }, now), "write");
  });
  it("скрытый владельцем не возвращается", () => assert.equal(decidePlan(row({ status: "dismissed", signal_fp: "b" }), { ...next, price: 110 }, now), "keep"));
  it("идущий принятый не трогаем", () => assert.equal(decidePlan(row({ owner_accepted: true, strategy_state: { status: "running" } }), next, now), "running"));
  it("законченный план остаётся неделю, потом новый", () => {
    const done = (days: number) => row({ owner_accepted: true, strategy_state: { status: "observed", resolvedAt: new Date(now - days * DAY_MS).toISOString() } });
    assert.equal(decidePlan(done(2), next, now), "keep");
    assert.equal(decidePlan(done(8), next, now), "write");
  });
});
