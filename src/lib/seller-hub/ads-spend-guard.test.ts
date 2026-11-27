import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { evaluateSpendGuard, parseSpendGuards, type SpendGuard } from "./ads-spend-guard";

const guard: SpendGuard = { campaignId: "11", capRub: 300, since: "2026-11-01", until: "2026-11-08" };
const act = (stats: { spend: number; orders: number } | null, today = "2026-11-03") => evaluateSpendGuard(guard, stats, today).action;

describe("предел расхода пробной рекламы", () => {
  it("потратила предел без заказа: стоп", () => assert.equal(act({ spend: 301, orders: 0 }), "pause"));
  it("меньше предела: ждём", () => assert.equal(act({ spend: 120, orders: 0 }), "keep"));
  it("есть заказ: по расходу не останавливаем, а в конце пробы снимаем слежку", () => {
    assert.equal(act({ spend: 900, orders: 1 }), "keep");
    assert.equal(act({ spend: 900, orders: 1 }, "2026-11-08"), "release");
  });
  it("срок вышел без заказов: стоп", () => assert.equal(act({ spend: 50, orders: 0 }, "2026-11-09"), "pause"));
  it("статистика не прочиталась: ничего не трогаем", () => assert.equal(act(null, "2026-11-20"), "keep"));
  it("испорченные записи отбрасываются", () => {
    assert.equal(parseSpendGuards({ guards: [guard, { campaignId: "x", capRub: 1 }, { ...guard, capRub: 0 }] }).length, 1);
    assert.equal(parseSpendGuards(null).length, 0);
  });
});
