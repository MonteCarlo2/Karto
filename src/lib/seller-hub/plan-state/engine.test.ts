import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { NEW_TRACKER, chanceAtMost, judge, step, storeFactor, type DayFact, type Tracker, type Verdict } from "./engine";

const day = (i: number, orders: number, extra: Partial<DayFact> = {}): DayFact => ({
  date: `d${i}`, opens: orders * 20 + 20, carts: orders * 3 + 1, orders, stock: 100, discount: 20, ...extra,
});
/** 42 обычных дня, затем хвост. */
const history = (usual: number, tail: number[], extra: Partial<DayFact> = {}) => [
  ...Array.from({ length: 42 }, (_, i) => day(i, usual)),
  ...tail.map((n, i) => day(42 + i, n, extra)),
];

describe("состояние товара", () => {
  it("обычные колебания не проблема", () => {
    assert.equal(judge(history(1, [1, 1, 0, 1, 1, 1, 1])).kind, "normal");
  });
  it("резкое падение — проблема", () => {
    const v = judge(history(2, [0, 0, 1, 0, 0, 0, 0]));
    assert.equal(v.kind, "drop");
  });
  it("мало заказов: окно удлиняется, а не гадаем по неделе", () => {
    const usual = Array.from({ length: 42 }, (_, i) => day(i, i % 3 === 0 ? 1 : 0));
    const v = judge([...usual, ...Array.from({ length: 14 }, (_, i) => day(42 + i, i % 3 === 0 ? 1 : 0))]);
    assert.ok(v.kind === "normal" && v.window > 7);
  });
  it("нет остатка — не падение спроса", () => {
    assert.equal(judge(history(2, [0, 0, 0, 0, 0, 0, 0], { stock: 0 })).kind, "out_of_stock");
  });
  it("весь магазин просел (сезон): товар не виноват", () => {
    const h = history(2, [1, 1, 1, 1, 1, 1, 1]);
    assert.equal(judge(h).kind === "normal", false);
    assert.equal(judge(h, () => 0.6).kind, "normal");
  });
  it("сменилась скидка — причина названа", () => {
    const v = judge(history(3, [0, 0, 0, 0, 0, 0, 0], { discount: 0 }));
    assert.ok(v.kind === "drop" && v.cause === "price_changed");
  });
  it("28 дней без заказов при остатке", () => {
    assert.equal(judge(history(0, Array(7).fill(0))).kind, "no_sales");
  });
});

describe("память против мигания", () => {
  const drop: Verdict = { kind: "drop", window: 7, actual: 1, expected: 10, chance: 0.001, cause: "traffic" };
  const ok: Verdict = { kind: "normal", window: 7, actual: 9, expected: 10 };
  const run = (list: Verdict[]) => list.reduce<Tracker>(step, NEW_TRACKER);

  it("один плохой день ничего не открывает", () => assert.equal(run([drop]).open, null));
  it("три подряд открывают", () => assert.equal(run([drop, drop, drop]).open, "drop"));
  it("один хороший день не закрывает", () => assert.equal(run([drop, drop, drop, ok]).open, "drop"));
  it("три хороших закрывают", () => assert.equal(run([drop, drop, drop, ok, ok, ok]).open, null));
  it("причина открытой проблемы не прыгает", () => {
    assert.equal(run([drop, drop, drop, { ...drop, cause: "card" }]).cause, "traffic");
  });
  it("нет остатка закрывает сразу", () => assert.equal(run([drop, drop, drop, { kind: "out_of_stock" }]).open, null));
});

describe("вспомогательное", () => {
  it("2 заказа при обычных 8 — редкость, 6 — обычное дело", () => {
    assert.ok(chanceAtMost(2, 8, 8) < 0.02);
    assert.ok(chanceAtMost(6, 8, 8) > 0.25);
  });
  it("большой разброс делает вывод осторожнее", () => assert.ok(chanceAtMost(2, 8, 24) > chanceAtMost(2, 8, 8)));
  it("поправка на магазин ограничена и не применяется при малых числах", () => {
    assert.equal(storeFactor(0, 600, 7, 42), 0.6);
    assert.equal(storeFactor(1, 6, 7, 42), 1);
  });
});
