import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SellerCatalogItem } from "@/lib/seller-hub/types";
import { familyKey, knownFields, siblings } from "./card-facts";
import { frame, schedule, type ComposeInput, type Plan } from "./composer";

const charcs = [{ id: 1, name: "Объем (л)", type: 4 }, { id: 2, name: "Количество предметов в упаковке", type: 1 }, { id: 3, name: "Цвет", type: 1 }, { id: 4, name: "Вес с упаковкой (кг)", type: 4 }];
const item = (externalId: string, title: string, filled: Array<{ id: number; value: string }> = []) => ({ externalId, title, categoryCharcs: charcs, characteristics: filled }) as unknown as SellerCatalogItem;

describe("что программа может заполнить сама", () => {
  it("объём и количество берутся из названия, остальное не домысливается", () => {
    assert.deepEqual(knownFields(item("1", "Основа для кашпо 16л, 5шт")).map((f) => [f.charcId, f.value]), [[1, 16], [2, "5 шт."]]);
  });
  it("заполненное не трогаем; два объёма в названии — оставляем человеку", () => {
    assert.deepEqual(knownFields(item("1", "Кашпо 16л, 5шт", [{ id: 2, value: "5 шт." }])).map((f) => f.charcId), [1]);
    assert.ok(!knownFields(item("1", "Набор вёдер 10л и 12л, 2шт")).some((f) => f.charcId === 1));
  });
  it("варианты одного товара находятся, другой объём не путается", () => {
    const items = [item("1", "Основа для кашпо 16л, 5шт"), item("2", "Основа для кашпо 16л,10шт"), item("3", "Основа для кашпо 16л ,3шт"), item("4", "Основа для кашпо 12л, 5шт")];
    assert.deepEqual(siblings(items, items[0]!), ["3 шт.", "10 шт."]);
    assert.equal(familyKey("Ведро 9л, 1шт"), familyKey("Ведро 9л,5 шт."));
  });
});

const input: ComposeInput = {
  priceBuyer: 2000, cost: 500, periods: [{ days: 28, row: { N: 20, S: 40000, Pay: 28000, L: 4000, A: 0 } }], stock: 300,
  orders28: 15, ordersPrev28: 40, opens28: 600, opensPrev28: 1400, cartPct: 10, cartPctPrev: 10, orderPct: 20, orderPctPrev: 20,
  questions: 0, contentScore: 54, photos: 3, hasVideo: false, adSpend: 0, adOrders: 0, promos: [], photoScore: 85, textScore: 77,
};
const labels = (patch: Partial<ComposeInput> = {}) => (frame({ ...input, ...patch }) as Plan).candidates.map((c) => c.id);

describe("карточку трогаем только когда раздел карточек считает её слабой", () => {
  it("фото 85 и текст 77: ни фото, ни название менять не советуем", () => {
    const list = labels();
    assert.ok(!list.some((id) => ["main_photo", "title", "description", "photos", "characteristics"].includes(id)), list.join());
    assert.ok((frame(input) as Plan).notes.some((x) => x.includes("85") && x.includes("77")));
  });
  it("слабые фото и текст: советуем, и напоминаем про остальные варианты", () => {
    const f = frame({ ...input, photoScore: 40, textScore: 38, siblings: ["3 шт.", "10 шт."] }) as Plan;
    assert.ok(f.candidates.some((c) => c.id === "main_photo" && c.detail.includes("3 шт., 10 шт.")));
    assert.ok(f.candidates.some((c) => c.id === "title"));
  });
  it("разбора ещё нет: не объявляем карточку плохой", () => {
    assert.ok(!labels({ photoScore: null, textScore: null }).some((id) => id === "main_photo" || id === "title"));
  });
  it("поля из названия заполняет программа, шаг обязателен", () => {
    const f = frame({ ...input, knownFields: [{ charcId: 1, name: "Объем (л)", value: 16 }] }) as Plan;
    const s = schedule(f, []);
    assert.ok(s.steps.some((x) => x.id === "fill_fields" && x.who === "program" && x.text.includes("Объем (л) — 16")));
  });
});
