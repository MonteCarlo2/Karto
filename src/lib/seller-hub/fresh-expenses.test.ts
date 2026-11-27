import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { firstPriceStep, freshExpenses, raisePriceAdvice } from "./fresh-expenses";
import { money } from "./plan-state/composer";
import { productUnitSaleEconomics } from "./product-unit-sale";
import type { SellerRealizationSnapshot } from "./types";

// Настоящие цифры отчёта по товару кабинета владельца: расходы за 28 дней заметно выше, чем за 90.
const d28 = { N: 7, S: 6782.13, Pay: 4746.51, L: 6682.55, A: 20 };
const d90 = { N: 19, S: 18414.13, Pay: 12923.26, L: 15497.84, A: 210 };
const periods = [{ days: 14, row: { N: 0, S: 0, Pay: 0, L: 0, A: 0 } }, { days: 28, row: d28 }, { days: 90, row: d90 }];
const realization = {
  byNm: {},
  delivery90: { x: { D: 33, R: 11, deliveryCost: 12908.77, returnCost: 2565.75, otherL: 23.32, S: d90.S, Pay: d90.Pay, RA: 13423.99, A: 210, StRealization: 0 } },
  shopDelivery90: { D: 455, R: 81, returnCost: 18110.45, bShop: 0.822, rShop: 223.6 },
  periods: Object.fromEntries(periods.map((p) => [String(p.days), { byNm: { x: { current: p.row, prior: null } } }])),
} as unknown as SellerRealizationSnapshot;
const args = { realization, paidStorage: null, nmId: "x", costPerUnit: 77, taxRatePercent: null, currentPrice: 996, stockFbo: 0 };

describe("свежие расходы", () => {
  it("берётся самое короткое окно с пятью продажами", () => assert.equal(freshExpenses(periods)!.days, 28));

  it("задача, карточка товара и план показывают одну и ту же прибыль и безубыточную цену", () => {
    const task = productUnitSaleEconomics(args)!;
    const plan = money({ periods, cost: 77, priceBuyer: 996 })!;
    assert.equal(Math.round(task.u!), plan.profit);
    assert.equal(task.breakEvenPrice, plan.breakEven);
    assert.equal(Math.round(task.l + task.a), plan.spent);
    assert.deepEqual(task.fresh, { days: 28, sales: 7 });
  });

  it("расчёт «только по доставкам» остаётся для вопроса про возвраты", () => {
    assert.equal(productUnitSaleEconomics({ ...args, modelOnly: true })!.fresh, undefined);
  });

  it("совет по цене: шаг 5%, далёкий безубыток идём шагами", () => {
    assert.equal(firstPriceStep(1000), 1050);
    assert.match(raisePriceAdvice(1000, 1030), /1\s?050.*1\s?030/);
    assert.equal(firstPriceStep(1706), 1791);
    assert.match(raisePriceAdvice(1706, 1949), /шагами по 5%.*1\s?791.*1\s?949/);
  });
});
