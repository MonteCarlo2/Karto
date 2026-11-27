import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { buildDossier, economicsFrom, type DossierInput } from "./dossier";

// Настоящие числа отчёта о реализации по одному товару кабинета владельца.
const money = { N: 7, S: 6782.13, Pay: 4746.51, L: 6682.55, A: 0 };
const base: DossierInput = { item: { price: 996, discountedPrice: 996, totalStock: 86 }, priceDays: [], cost: 77, estimatedMarginPct: -1.6, suspectedDiscountFrom: null, money: { current: money, delivery: { D: 13, R: 6 } } };

describe("деньги из отчёта о реализации", () => {
  it("логистика больше перечисления: убыток на продажу", () => {
    const e = economicsFrom(money, { D: 13 }, 77)!;
    assert.equal(e.logisticsPerSale, 955);
    assert.equal(e.payoutPerSale, 678);
    assert.equal(e.profitPerSale, -354);
    assert.equal(e.buyoutPct, 54);
    assert.ok(e.breakEvenPrice! > 1400);
  });
  it("без себестоимости прибыль неизвестна, а не ноль", () => {
    const e = economicsFrom(money, null, null)!;
    assert.equal(e.profitPerSale, null);
    assert.equal(e.breakEvenPrice, null);
  });
  it("без продаж экономики нет", () => assert.equal(economicsFrom({ N: 0, L: 500 }, null, 77), null));
});

describe("расхождения не прячутся", () => {
  it("оценка маржи спорит с отчётом", () => {
    assert.ok(buildDossier(base).conflicts.some((c) => c.includes("Расчётная маржа")));
  });
  it("прежняя скидка, которой не было в истории, не становится причиной", () => {
    const d = buildDossier({ ...base, suspectedDiscountFrom: 21, priceDays: [{ date: "2026-11-01", price: 996, discount: 6 }, { date: "2026-11-21", price: 996, discount: 0 }] });
    assert.ok(d.conflicts.some((c) => c.includes("прежнюю скидку")));
    assert.deepEqual(d.priceHistory.map((p) => p.buyerPrice), [936, 996]);
  });
});
