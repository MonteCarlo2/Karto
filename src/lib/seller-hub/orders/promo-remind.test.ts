import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { composeAnswers } from "@/lib/seller-hub/agent/quick-answers";
import { duePromos, promoReminderAsk, promoReminderText, timeIn } from "./promo-remind";
import { orderSummary, validateOrderInput } from "./types";

const FIRST = "Создай поручение: при приближении акции за 2 дня до самой акции чтобы мне приходило уведомление в Telegram";

describe("напоминание перед акцией: разбор просьбы", () => {
  it("первая просьба без времени: спрашиваем только время", () => {
    assert.deepEqual(promoReminderAsk([FIRST]), { daysBefore: 2, time: null });
  });
  it("ответ владельца «в 8 00 по МСК за 2 дня до начала акции» создаёт поручение", () => {
    assert.deepEqual(promoReminderAsk([FIRST, "Любую новую акцию", "в 8 00 по МСК за 2 дня до начала акции"]), { daysBefore: 2, time: "08:00" });
    assert.deepEqual(promoReminderAsk([FIRST, "В 8:00"]), { daysBefore: 2, time: "08:00" });
  });
  it("быстрый ответ с текстом вопроса тоже понимается", () => {
    assert.deepEqual(promoReminderAsk([FIRST, "На вопрос «Во сколько по Москве присылать уведомление»: В 8:00"]), { daysBefore: 2, time: "08:00" });
  });
  it("всё одной фразой", () => {
    assert.deepEqual(promoReminderAsk(["за три дня до акции присылай уведомление в 9 утра"]), { daysBefore: 3, time: "09:00" });
    assert.deepEqual(promoReminderAsk(["напомни за неделю до любой акции, в 18.30"]), { daysBefore: 7, time: "18:30" });
  });
  it("другие просьбы про акции не перехватываются", () => {
    assert.equal(promoReminderAsk(["какие сейчас акции?"]), null);
    assert.equal(promoReminderAsk([FIRST, "а какие акции идут сейчас"]), null);
    assert.equal(promoReminderAsk(["за 2 дня до акции снизь цену и напиши мне"]), null);
    assert.equal(promoReminderAsk(["напомни за 2 дня до окончания акции"]), null);
    assert.equal(promoReminderAsk(["почему не пришло уведомление об акции за 2 дня"]), null);
    assert.equal(promoReminderAsk([FIRST, "напомни про поставку в 10:00"]), null);
  });
  it("«за 2 дня» не принимается за время", () => {
    assert.equal(timeIn("за 2 дня до акции"), null);
    assert.equal(timeIn("в 8 вечера"), "20:00");
  });
});

describe("напоминание перед акцией: когда писать", () => {
  const now = Date.parse("2026-12-03T05:00:00Z"); // 08:00 по Москве
  const promos = [
    { id: "1", name: "Уже идёт", startAt: "2026-12-01T00:00:00Z" },
    { id: "2", name: "Через два дня", startAt: "2026-12-05T09:00:00Z", endAt: "2026-12-12T20:00:00Z" },
    { id: "3", name: "Нескоро", startAt: "2026-12-20T00:00:00Z" },
    { id: "4", name: "Объявили поздно", startAt: "2026-12-04T09:00:00Z" },
  ];
  it("берёт только ближайшие, о которых ещё не писали", () => {
    assert.deepEqual(duePromos(promos, 2, new Set(), now).map((p) => [p.id, p.daysLeft]), [["4", 1], ["2", 2]]);
    assert.deepEqual(duePromos(promos, 2, new Set(["2", "4"]), now), []);
  });
  it("в тексте название и даты", () => {
    assert.equal(promoReminderText(duePromos(promos, 2, new Set(["4"]), now)), "Скоро акция Wildberries: «Через два дня» начнётся через 2 дня, 5 декабря (до 12 декабря).");
  });
  it("поручение проходит проверку и описано словами", () => {
    const r = validateOrderInput({ title: "Акции", kind: "remind", params: { promoDaysBefore: 2 }, schedule: { type: "daily", time: "08:00" }, createdFrom: "chat" });
    assert.ok(r.ok);
    assert.equal(orderSummary(r.value), "Предупредить за 2 дня до начала любой акции Wildberries");
    assert.equal(validateOrderInput({ title: "Акции", kind: "remind", params: { promoDaysBefore: 2 }, schedule: { type: "once", at: "2026-12-05T00:00:00Z" } }).ok, false);
  });
});

describe("ответы на несколько вопросов", () => {
  it("уходят одним сообщением, каждый со своим вопросом; дописанное следом", () => {
    assert.equal(composeAnswers(["Какие акции?", "Во сколько?"], { 0: "Любые", 1: "В 8:00" }, " и в Telegram "), "На вопрос «Какие акции»: Любые\nНа вопрос «Во сколько»: В 8:00\nи в Telegram");
  });
});
