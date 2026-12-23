import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { autoReplyPackEndMs } from "@/lib/auto-replies-pricing";
import { walletBalance } from "@/lib/credits";
import { isSubscriptionExpired } from "@/lib/subscription";
import { cycleAt, effectiveTariff } from "./checkout";
import { nextReset, replyNorm } from "./limits";
import { PLANS } from "./plans";
import { buildReport } from "./usage";

const at = (iso: string) => Date.parse(iso);
const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const span = (anchor: string, now: string) => {
  const c = cycleAt(at(anchor), at(now));
  return [day(c.startMs), day(c.endMs)];
};

describe("нормы обновляются в число оплаты", () => {
  it("с 7-го по 7-е, а не с первого числа", () => {
    assert.deepEqual(span("2026-12-07T09:00:00Z", "2027-01-01T12:00:00Z"), ["2026-12-07", "2027-01-07"]);
    assert.deepEqual(span("2026-12-07T09:00:00Z", "2027-01-07T09:00:00Z"), ["2027-01-07", "2027-02-07"]);
    assert.deepEqual(span("2026-12-07T09:00:00Z", "2027-01-07T08:59:00Z"), ["2026-12-07", "2027-01-07"]);
  });
  it("31-е в коротком месяце становится последним днём и потом возвращается", () => {
    assert.deepEqual(span("2027-01-31T10:00:00Z", "2027-02-10T00:00:00Z"), ["2027-01-31", "2027-02-28"]);
    assert.deepEqual(span("2027-01-31T10:00:00Z", "2027-03-10T00:00:00Z"), ["2027-02-28", "2027-03-31"]);
  });
  it("годовая подписка тоже получает запас каждый месяц, а ключ счётчика свой на каждый", () => {
    const row = { plan: "plus", cycle_anchor: "2026-12-07T09:00:00Z", period_end: "2027-12-07T09:00:00Z" };
    const first = effectiveTariff(row, at("2026-12-20T00:00:00Z"))!.plan;
    const second = effectiveTariff(row, at("2027-01-20T00:00:00Z"))!.plan;
    assert.equal(replyNorm(first, 0).period, "c:2026-12-07T09:00");
    assert.equal(replyNorm(second, 0).period, "c:2027-01-07T09:00");
    assert.equal(nextReset(first), "7 января");
  });
  it("пока списание не прошло, новый запас не открывается", () => {
    const row = { plan: "plus", cycle_anchor: "2026-12-07T09:00:00Z", period_end: "2027-01-07T09:00:00Z", auto_renew: true };
    const grace = effectiveTariff(row, at("2027-01-08T00:00:00Z"))!;
    assert.equal(grace.state, "grace");
    assert.equal(grace.plan.cycle!.key, "c:2026-12-07T09:00");
  });
  it("экран расхода считает дни от начала своего месяца", () => {
    const now = at("2027-01-01T10:00:00Z");
    const plan = { ...PLANS.plus, cycle: cycleAt(at("2026-12-07T09:00:00Z"), now) };
    const r = buildReport({ plan, counters: new Map([["reply:c:2026-12-07T09:00", 9]]), agentRub: 0, products: 1, boughtCredits: 0, pack: null, rows: [{ day: "2026-12-08", kind: "agent-chat", calls: 1, cost_usd: 0 }], nowMs: now });
    assert.deepEqual([r.renewsOn, r.calendar.start, r.calendar.day, r.calendar.daysInMonth], ["2027-01-07", "2026-12-07", 26, 31]);
    assert.equal(r.replies.used, 9);
    assert.equal(r.days[1]!.agent, 1);
  });
});

describe("купленные пакеты", () => {
  const now = at("2027-06-01T00:00:00Z");
  it("кредиты без срока не сгорают, со сроком действуют до него", () => {
    const row = { plan_type: "credits" as const, period_start: "2026-04-01T00:00:00Z" };
    assert.equal(isSubscriptionExpired(row, new Date(now)), false);
    assert.equal(isSubscriptionExpired({ ...row, expires_at: "2027-05-31T00:00:00Z" }, new Date(now)), true);
    assert.equal(walletBalance({ plan_volume: 500, expires_at: null }, now), 500);
    assert.equal(walletBalance({ plan_volume: 500, expires_at: "2027-05-31T00:00:00Z" }, now), 0);
  });
  it("пакеты, купленные раньше, живут по прежним 30 дням; новые до своей даты", () => {
    assert.equal(isSubscriptionExpired({ plan_type: "flow", period_start: "2027-04-01T00:00:00Z" }, new Date(now)), true);
    assert.equal(isSubscriptionExpired({ plan_type: "flow", period_start: "2027-04-01T00:00:00Z", expires_at: "2028-04-01T00:00:00Z" }, new Date(now)), false);
    assert.equal(day(autoReplyPackEndMs("2027-05-01T00:00:00Z", null)), "2027-05-31");
    assert.equal(day(autoReplyPackEndMs("2027-05-01T00:00:00Z", "2028-05-01T00:00:00Z")), "2028-05-01");
  });
});
