import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { brandNorms, hourKey, toolNorms } from "./limits";
import { PLANS } from "./plans";
import { buildReport, dayUsage, nextMonthStart, pace, type ReportInput } from "./usage";

const NOW = Date.parse("2026-12-04T10:00:00Z");
const report = (over: Partial<ReportInput> = {}, counters: Array<[string, number]> = []) => buildReport({ plan: PLANS.plus, counters: new Map(counters), agentRub: 0, products: 44, boughtCredits: 100, pack: null, nowMs: NOW, ...over });

describe("расход по тарифу", () => {
  it("запас агента считается по расходу и не уходит за предел", () => {
    assert.equal(report({ agentRub: 75 }).agent.used, 100);
    assert.equal(report({ agentRub: 5000 }).agent.used, 1000);
  });
  it("на «Старте» агент считается сообщениями за сегодня, бренда нет, есть изменения кнопкой", () => {
    const r = report({ plan: PLANS.start }, [["agent-day:2026-12-04", 2], ["agent-day:2026-12-03", 5], ["action:2026-12", 4]]);
    assert.deepEqual([r.agent.used, r.agent.limit, r.agent.period], [2, 5, "day"]);
    assert.deepEqual(r.tools.map((t) => t.id), ["seo", "actions"]);
    assert.deepEqual(r.tools[1]!.main, { used: 4, limit: 5, period: "month" });
    assert.equal(r.credits.once, true);
    assert.equal(r.credits.tariff.limit, 300);
  });
  it("у SEO месяц и сутки, у бренда только месяц", () => {
    const r = report({}, [["seo:2026-12", 12], ["seo:2026-12-04", 3], ["brand:2026-12", 2], ["reply:2026-12", 7]]);
    const seo = r.tools.find((t) => t.id === "seo")!;
    assert.deepEqual([seo.main.used, seo.today!.used, seo.today!.limit], [12, 3, 10]);
    assert.deepEqual(r.tools.find((t) => t.id === "brand")!.main, { used: 2, limit: 5, period: "month" });
    assert.equal(r.replies.used, 7);
  });
  it("кредиты: запас тарифа за месяц и купленные отдельно", () => {
    const r = report({}, [["credits:2026-12", 500], ["credits-bought:2026-12", 40]]);
    assert.deepEqual(r.credits.tariff, { used: 500, limit: 3000 });
    assert.equal(r.credits.bought, 100);
    assert.equal(r.credits.spentThisMonth, 540);
  });
  it("новый запас первого числа, дней до него считаем с сегодняшним", () => {
    assert.equal(nextMonthStart(NOW), "2027-01-01");
    assert.equal(report().daysLeft, 28);
  });
  it("по дням считаются только действия человека, фоновая работа агента нет", () => {
    const row = (day: string, kind: string, calls = 1) => ({ day, kind, calls, cost_usd: 0.01 });
    const days = dayUsage([row("2026-12-03", "agent-chat", 3), row("2026-12-03", "agent-chat"), row("2026-12-04", "reply", 5), row("2026-12-04", "brand-logo", 2), row("2026-12-04", "agent-plans", 99), row("2026-11-30", "agent-chat")], "2026-12-04");
    assert.equal(days.length, 4);
    assert.deepEqual(days[2], { day: 3, agent: 2, replies: 0, tools: 0 });
    assert.deepEqual(days[3], { day: 4, agent: 0, replies: 5, tools: 1 });
  });
  it("прогноз: рано судить, хватит или закончится к такому-то числу", () => {
    assert.deepEqual(pace({ used: 0, limit: 100 }, 10, 31), { kind: "unused" });
    assert.deepEqual(pace({ used: 100, limit: 100 }, 10, 31), { kind: "spent" });
    assert.deepEqual(pace({ used: 50, limit: 100 }, 4, 31), { kind: "early" });
    assert.deepEqual(pace({ used: 20, limit: 100 }, 10, 31), { kind: "fine" });
    assert.deepEqual(pace({ used: 50, limit: 100 }, 10, 31), { kind: "short", day: 20 });
  });
  it("нормы инструментов: на «Старте» SEO три в месяц, остальное не входит", () => {
    assert.deepEqual(toolNorms(PLANS.start, "seo", NOW), [{ metric: "seo", period: "2026-12", limit: 3 }]);
    assert.deepEqual(brandNorms(PLANS.start, "logo", "abc", false, NOW), []);
    assert.deepEqual(brandNorms(PLANS.pro, "logo", "abc", false, NOW), [{ metric: "brand-logo", period: "b:abc", limit: 3 }, { metric: "brand", period: "2026-12", limit: 10 }]);
    assert.equal(hourKey(NOW), "2026-12-04T10");
  });
});
