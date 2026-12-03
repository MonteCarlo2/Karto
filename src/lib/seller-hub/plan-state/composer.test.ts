import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { checkText, frame, money, pauseDays, schedule, stages, type ActionId, type ComposeInput, type Plan } from "./composer";

// Настоящие строки отчёта о реализации по одному товару кабинета владельца.
const d28 = { N: 7, S: 6782.13, Pay: 4746.51, L: 6682.55, A: 20 };
const d90 = { N: 19, S: 18414.13, Pay: 12923.26, L: 15497.84, A: 210 };
const base: ComposeInput = {
  priceBuyer: 996, cost: 77, periods: [{ days: 7, row: null }, { days: 28, row: d28 }, { days: 90, row: d90 }],
  stock: 86, orders28: 3, ordersPrev28: 16, opens28: 380, questions: 2, contentScore: 59, photos: 3, hasVideo: false, adSpend: 0, adOrders: 0, promos: [],
};
/** Убыточный, но не безнадёжный: деньги с продажи остаются, не хватает только до себестоимости. */
const loss: ComposeInput = { ...base, cost: 400, periods: [{ days: 28, row: { ...d28, L: 2800, A: 20 } }] };
/** Прибыльный товар: расходы маленькие. */
const good: ComposeInput = { ...base, periods: [{ days: 28, row: { ...d28, L: 700, A: 0 } }] };
const plan = (input: ComposeInput): Plan => {
  const f = frame(input);
  assert.equal(f.kind, "plan");
  return f as Plan;
};
const ids = (f: Plan) => f.candidates.map((c) => c.id);

describe("расходы свежие", () => {
  it("берётся самое свежее окно с достаточными продажами и отмечается рост", () => {
    const m = money(base)!;
    assert.equal(m.days, 28);
    assert.equal(m.spent, 958);
    assert.equal(m.spentBefore, 827);
    assert.ok(plan(base).notes.some((n) => n.includes("выросли")));
  });
  it("мало продаж везде: цену не трогаем", () => {
    const f = plan({ ...base, periods: [{ days: 90, row: { ...d90, N: 3 } }] });
    assert.ok(!ids(f).some((id) => id.startsWith("price")));
  });
});

describe("срок зависит от товара", () => {
  it("чем чаще заказывают, тем короче пауза между шагами", () => {
    assert.equal(pauseDays(140), 1);
    assert.equal(pauseDays(43), 4);
    assert.equal(pauseDays(3), 7);
    assert.equal(pauseDays(0), 7);
  });
  it("только вопросы — не план, а обычная задача", () => {
    assert.equal(frame({ ...good, orders28: 20, ordersPrev28: 21, contentScore: 90, photos: 8, hasVideo: true }).kind, "observe");
  });
  it("хватит на три недели или слабая карточка без падения — тоже не план", () => {
    assert.equal(frame({ ...good, orders28: 37, ordersPrev28: 43, stock: 28 }).kind, "observe");
    assert.equal(frame({ ...good, orders28: 20, ordersPrev28: 21, contentScore: 30 }).kind, "observe");
  });
});

describe("логика действий", () => {
  it("без себестоимости плана нет", () => assert.equal(frame({ ...base, cost: null }).kind, "need_cost"));
  it("нет в наличии — не советуем ни цену, ни рекламу", () => assert.equal(frame({ ...base, stock: 0 }).kind, "observe"));
  it("обычные колебания — менять нечего", () => {
    assert.equal(frame({ ...good, orders28: 23, ordersPrev28: 27, questions: 0, contentScore: 80 }).kind, "observe");
  });
  it("остаток кончается у прибыльного: цену вверх и поставка, а не вниз", () => {
    const f = plan({ ...good, orders28: 60, ordersPrev28: 60, stock: 20 });
    assert.ok(ids(f).includes("price_up") && ids(f).includes("supply"));
    assert.ok(!ids(f).some((id) => id === "price_down" || id === "ad_test" || id === "promo_join"));
  });
  it("убыточному: реклама на паузу и убыточная акция на выход, цена после них", () => {
    const f = plan({ ...loss, adSpend: 500, adOrders: 2, promos: [{ id: "1", name: "A", planPrice: 700, inAction: true }] });
    assert.ok(ids(f).includes("ad_pause") && ids(f).includes("promo_exit"));
    const s = schedule(f, []);
    // Убыток останавливаем в первый же день всем сразу.
    assert.equal(s.steps.find((x) => x.id === "price_up")!.day, 1);
    assert.equal(s.steps.find((x) => x.id === "ad_pause")!.day, 1);
  });
  it("прибыльный со спадом: цена или акция, но не обе сразу, и запасной ход", () => {
    const f = plan({ ...good, promos: [{ id: "2", name: "B", planPrice: 900, inAction: false }] });
    assert.ok(ids(f).includes("price_down") && ids(f).includes("promo_join") && ids(f).includes("ad_test"));
    const s = schedule(f, [{ id: "price_down", why: "x" }, { id: "promo_join", why: "y" }]);
    assert.ok(!s.steps.some((x) => x.id === "promo_join"));
    assert.ok(s.steps.some((x) => x.id === "follow_up" && x.text.includes("вернуть цену")));
  });
  it("прибыльный, но его перестали открывать: план не пустой даже без выбора ИИ", () => {
    const f = plan({ ...good, orders28: 0, ordersPrev28: 10, opens28: 49, contentScore: 90, questions: 0, photos: 8, hasVideo: true });
    assert.ok(schedule(f, []).steps.some((x) => x.id === "ad_test"));
  });
  it("в объяснениях нет цифр, габаритов и «не знаем»", () => {
    assert.equal(checkText(["Покупатели смотрят, но не заказывают"]).length, 0);
    assert.equal(checkText(["Причина неизвестна", "Сверьте габариты", "Заказов стало 3"]).length, 3);
  });
});

describe("лечим то место воронки, которое сломалось", () => {
  const funnel = { ...good, orders28: 20, ordersPrev28: 60, opens28: 1000, opensPrev28: 1000, cartPct: 10, cartPctPrev: 10, orderPct: 20, orderPctPrev: 20, contentScore: 90, photos: 8, hasVideo: true, questions: 0, photoScore: 40, textScore: 40 };
  it("реже открывают: поиск, фото и реклама, а не цена", () => {
    const f = plan({ ...funnel, opens28: 400 });
    assert.deepEqual(stages({ ...funnel, opens28: 400 }), ["opens"]);
    assert.ok(ids(f).includes("title") && ids(f).includes("main_photo") && ids(f).includes("ad_test"));
    assert.ok(!ids(f).includes("price_down"));
  });
  it("заказов нет, потому что перестали открывать: цену не режем", () => {
    assert.ok(!ids(plan({ ...funnel, orders28: 0, ordersPrev28: 10, opens28: 49, opensPrev28: 217 })).includes("price_down"));
  });
  it("кладут в корзину и не заказывают: цена и склады, без рекламы и названия", () => {
    const f = plan({ ...funnel, orderPct: 8 });
    assert.ok(ids(f).includes("price_down") && ids(f).includes("warehouses"));
    assert.ok(!ids(f).includes("ad_test") && !ids(f).includes("title"));
  });
  it("после подорожания перестали заказывать: вернуть цену", () => {
    const f = plan({ ...funnel, orderPct: 8, avgPrice: 1100, avgPricePrev: 950 });
    assert.ok(ids(f).includes("price_back") && !ids(f).includes("price_down"));
    assert.ok(f.prices[0]! < f.priceNow! && f.prices[0]! >= f.priceNow! * 0.9);
  });
  it("общий спад по магазину: цену не режем", () => {
    assert.equal(frame({ ...funnel, storeRatio: 0.4 }).kind, "observe");
  });
  it("реклама дороже прибыли с продажи: пауза и честно про её заказы", () => {
    const f = plan({ ...good, adSpend: 40000, adOrders: 2 });
    assert.ok(ids(f).includes("ad_pause"));
    assert.ok(f.notes.some((n) => n.includes("уйдут и заказы")));
  });
  it("копеечный расход рекламы у убыточного не повод для шага", () => assert.ok(!ids(plan({ ...base, adSpend: 1 })).includes("ad_pause")));
  it("реклама окупается, а открывать стали реже: добавить бюджет", () => {
    const f = plan({ ...funnel, opens28: 400, adSpend: 500, adOrders: 10 });
    assert.ok(ids(f).includes("ad_up") && !ids(f).includes("ad_pause"));
  });
  it("не доходят до заказа: шаг по цене попадает в план, даже если ИИ его пропустил", () => {
    assert.ok(schedule(plan({ ...funnel, orderPct: 8 }), [{ id: "warehouses", why: "" }]).steps.some((x) => x.id === "price_down"));
  });
  it("продажа забирает деньги и безубыточная далеко: решение, а не шаг 5% и не распродажа", () => {
    const s = schedule(plan(base), []);
    assert.ok(s.steps.some((x) => x.id === "sellout" && x.day === 1 && x.text.includes("снять товар с продажи")));
    assert.ok(!s.steps.some((x) => x.id === "price_up" || x.text.includes("распродать")));
  });
  it("товар на своём складе: не советуем проверять склады WB", () => {
    const f = plan({ ...good, orders28: 20, ordersPrev28: 60, opens28: 1000, opensPrev28: 1000, cartPct: 10, cartPctPrev: 10, orderPct: 8, orderPctPrev: 20, sellerWarehouse: true });
    assert.match(f.candidates.find((c) => c.id === "warehouses")!.label, /отгружаете/);
  });
  it("ни разу не продавался: отдельного плана нет, он в общей строке «Не продаются»", () => {
    assert.equal(frame({ ...base, periods: [], orders28: 0, ordersPrev28: 0, opens28: 5, contentScore: 40 }).kind, "observe");
  });
  it("убыточный, который не берут: не дорожить, а решать с остатком", () => {
    const f = plan({ ...base, orders28: 0, ordersPrev28: 12 });
    assert.ok(ids(f).includes("sellout") && !ids(f).includes("price_up"));
  });
});

describe("запреты держатся на тысячах случайных ситуаций", () => {
  let seed = 7;
  const rnd = () => (seed = (seed * 48271) % 2147483647) / 2147483647;
  const int = (max: number) => Math.floor(rnd() * (max + 1));
  const pick = <T,>(list: T[]) => list[Math.min(list.length - 1, int(list.length - 1))]!;
  const row = () => {
    const N = int(60);
    const S = N * (100 + int(5000));
    return { N, S, Pay: S * (0.5 + rnd() * 0.3), L: N * int(1500), A: int(500) };
  };
  const random = (): ComposeInput => {
    const price = 100 + int(6000);
    return {
      opensPrev28: pick([int(99), int(5000)]), cartPct: int(30), cartPctPrev: int(30), orderPct: int(60), orderPctPrev: int(60),
      avgPrice: price, avgPricePrev: Math.round(price * (0.7 + rnd() * 0.5)), storeRatio: pick([null, rnd() * 1.5]), negatives: pick([0, int(5)]),
      priceBuyer: price, cost: pick([null, int(4000), int(800)]), periods: [{ days: 7, row: row() }, { days: 28, row: row() }, { days: 90, row: row() }],
      stock: pick([0, int(20), int(500)]), orders28: pick([0, int(10), int(400)]), ordersPrev28: int(400), opens28: pick([int(99), int(5000)]),
      questions: pick([0, 0, int(5)]), contentScore: pick([null, int(100)]), photos: int(10), hasVideo: rnd() < 0.3,
      adSpend: pick([0, int(90), int(5000)]), adOrders: int(20), promos: rnd() < 0.5 ? [{ id: "p", name: "P", planPrice: Math.round(price * (0.5 + rnd())), inAction: rnd() < 0.5 }] : [],
    };
  };

  it("20 000 ситуаций без единого нарушения", () => {
    let plans = 0;
    for (let n = 0; n < 20_000; n += 1) {
      const input = random();
      const f = frame(input);
      if (input.cost == null) assert.equal(f.kind, "need_cost");
      if (f.kind !== "plan") continue;
      plans += 1;
      const where = JSON.stringify(input);
      const list = ids(f);
      const stockDays = (input.orders28 ?? 0) > 0 ? Math.round((input.stock ?? 0) / (input.orders28! / 28)) : null;
      const low = stockDays != null && stockDays <= 30;
      if (f.losing || low) assert.ok(!list.some((id) => ["price_down", "price_back", "ad_test", "ad_up", "promo_join"].includes(id)), where);
      assert.ok(!(list.includes("ad_pause") && (list.includes("ad_test") || list.includes("ad_up"))), where);
      if (f.broken.includes("cart") || f.broken.includes("order")) assert.ok(!list.includes("ad_test") && !list.includes("ad_up"), where);
      if ((input.orders28 ?? 0) === 0) assert.ok(!list.includes("price_up"), where);
      if (!f.money) assert.ok(!list.some((id) => id.startsWith("price") || id.startsWith("promo")), where);
      if (!f.money && list.includes("ad_test")) assert.ok((input.orders28 ?? 0) === 0 && input.priceBuyer! >= input.cost! * 2, where);
      const chosen = [...list].sort(() => rnd() - 0.5).map((id: ActionId) => ({ id, why: "" }));
      const s = schedule(f, chosen);
      const price = f.priceNow!;
      if (list.includes("price_down")) assert.ok(f.prices.every((p) => p >= f.money!.breakEven && p <= price), where);
      if (list.includes("price_back")) assert.ok(f.prices.every((p) => p >= f.money!.breakEven && p < price && p >= Math.floor(price * 0.9)), where);
      if (list.includes("price_up")) assert.ok(f.prices.every((p) => p >= price && p <= Math.round(price * 1.1)), where);
      const priceSteps = s.steps.filter((x) => x.id === "price_up" || x.id === "price_down" || x.id === "price_back" || x.id === "promo_join");
      assert.ok(new Set(priceSteps.map((x) => x.id)).size <= 1, where);
      assert.equal(new Set(priceSteps.map((x) => x.day)).size, priceSteps.length, where);
      const stops = s.steps.filter((x) => x.id === "ad_pause" || x.id === "promo_exit").map((x) => x.day);
      if (!f.losing) assert.ok(priceSteps.every((x) => !stops.includes(x.day)), where);
      assert.ok(s.steps.length > 0, where);
      assert.ok(s.steps.every((x) => x.why.length > 0 && x.day >= 1 && x.day <= s.durationDays), where);
      assert.equal(s.checks.at(-1)!.day, s.durationDays, where);
      assert.ok(s.durationDays <= 14, where);
      assert.ok(s.checks.every((c, i) => i === 0 || c.day >= s.checks[i - 1]!.day), where);
    }
    assert.ok(plans > 5_000, `планов ${plans}`);
  });
});
