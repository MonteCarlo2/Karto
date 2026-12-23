import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { consumeAutoReplyCredits, getAutoReplyBalance } from "@/lib/auto-replies-balance";
import { consumeCredits, getCreditBalance } from "@/lib/credits";
import { actionTarget, reserveAction, reserveAgentMessage, reserveBrand, reserveTool } from "./guard";
import { PLANS, type PlanId } from "./plans";

const NOW = Date.parse("2026-12-04T10:00:00Z");

/** База в памяти, повторяющая правила функций из миграции 20261204_seller_hub_tariffs. */
function fakeDb(opts: { plan: PlanId | null; wallet?: number; pack?: number }) {
  const counters = new Map<string, number>();
  const state = { wallet: opts.wallet ?? 0, pack: opts.pack ?? 0, usage: [] as Array<Record<string, unknown>> };
  const key = (m: string, p: string) => `${m}:${p}`;
  const query = (table: string) => {
    const filters: Record<string, unknown> = {};
    let periods: string[] = [];
    const rows = () => {
      if (table === "seller_hub_tariffs") return opts.plan ? [{ plan: opts.plan }] : [];
      if (table === "user_subscriptions") return filters.plan_type === "credits" ? [{ plan_volume: state.wallet, plan_type: "credits" }] : filters.plan_type === "auto_replies" ? [{ plan_volume: state.pack, period_start: new Date().toISOString(), auto_reply_welcome_remaining: 0 }] : [];
      if (table === "seller_hub_tariff_counters") return [...counters].map(([k, used]) => ({ metric: k.split(":")[0]!, period: k.slice(k.indexOf(":") + 1), used })).filter((r) => periods.includes(r.period));
      if (table === "seller_hub_ai_usage") return state.usage;
      return [];
    };
    const api: Record<string, unknown> = {
      select: () => api,
      eq: (c: string, v: unknown) => ((filters[c] = v), api),
      in: (_c: string, v: string[]) => ((periods = v), api),
      gte: () => api,
      order: () => api,
      range: () => api,
      insert: async (row: Record<string, unknown>) => (state.usage.push(row), { error: null }),
      upsert: async () => ({ error: null }),
      maybeSingle: async () => ({ data: rows()[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => unknown) => resolve({ data: rows(), error: null }),
    };
    return api;
  };
  const rpc = async (name: string, a: Record<string, never>) => {
    if (name === "tariff_take") {
      const items = a.p_items as unknown as Array<{ metric: string; period: string; limit: number }>;
      const amount = Number(a.p_amount);
      const bad = items.find((i) => (counters.get(key(i.metric, i.period)) ?? 0) + amount > i.limit);
      if (bad) return { data: key(bad.metric, bad.period), error: null };
      for (const i of items) counters.set(key(i.metric, i.period), (counters.get(key(i.metric, i.period)) ?? 0) + amount);
      return { data: null, error: null };
    }
    if (name === "tariff_give") {
      for (const i of a.p_items as unknown as Array<{ metric: string; period: string }>) counters.set(key(i.metric, i.period), Math.max(0, (counters.get(key(i.metric, i.period)) ?? 0) - Number(a.p_amount)));
      return { data: null, error: null };
    }
    if (name === "tariff_lock" || name === "tariff_unlock") {
      const k = key(String(a.p_key), "lock");
      const held = (counters.get(k) ?? 0) > 0;
      if (name === "tariff_lock") return held ? { data: false, error: null } : (counters.set(k, 1), { data: true, error: null });
      counters.set(k, 0);
      return { data: held, error: null };
    }
    if (name === "consume_tariff_credits") {
      const k = key("credits", String(a.p_period));
      const used = counters.get(k) ?? 0;
      const fromTariff = Math.min(Math.max(Number(a.p_grant) - used, 0), Number(a.p_amount));
      const fromWallet = Number(a.p_amount) - fromTariff;
      if (fromWallet > state.wallet) return { data: { ok: false }, error: null };
      state.wallet -= fromWallet;
      counters.set(k, used + fromTariff);
      return { data: { ok: true, from_tariff: fromTariff, from_wallet: fromWallet }, error: null };
    }
    if (name === "refund_tariff_credits") {
      const k = key("credits", String(a.p_period));
      counters.set(k, (counters.get(k) ?? 0) - Number(a.p_from_tariff));
      state.wallet += Number(a.p_from_wallet);
      return { data: null, error: null };
    }
    if (name === "consume_auto_reply_credits") return state.pack >= Number(a.p_amount) ? ((state.pack -= Number(a.p_amount)), { data: true, error: null }) : { data: false, error: null };
    if (name === "consume_user_video_tokens") return state.wallet >= Number(a.p_amount) ? ((state.wallet -= Number(a.p_amount)), { data: true, error: null }) : { data: false, error: null };
    throw new Error(`неизвестная функция ${name}`);
  };
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { db: { from: query, rpc } as any, counters, state };
}

describe("нормы тарифа действуют", () => {
  it("SEO на «Плюсе»: десять в день, одиннадцатое не запускается, неудача норму не тратит", async () => {
    const { db } = fakeDb({ plan: "plus" });
    const failed = await reserveTool(db, "u", "seo", NOW);
    assert.ok(failed.ok);
    await failed.done(false);
    for (let i = 0; i < 10; i += 1) {
      const r = await reserveTool(db, "u", "seo", NOW);
      assert.ok(r.ok, `запуск ${i + 1}`);
      await r.done(true);
    }
    const over = await reserveTool(db, "u", "seo", NOW);
    assert.equal(over.ok, false);
    assert.match(!over.ok ? over.message : "", /на сегодня/);
  });
  it("бренд: второй запуск не начать, три логотипа на бренд, само создание берётся один раз; на «Старте» не входит", async () => {
    const { db, counters } = fakeDb({ plan: "plus" });
    const first = await reserveBrand(db, "u", "logo", "creation-1", NOW);
    assert.ok(first.ok);
    const second = await reserveBrand(db, "u", "logo", "creation-1", NOW);
    assert.deepEqual([second.ok, !second.ok && second.status], [false, 409]);
    await first.done(true);
    for (let i = 0; i < 2; i += 1) {
      const r = await reserveBrand(db, "u", "logo", "creation-1", NOW);
      assert.ok(r.ok);
      await r.done(true);
    }
    const fourth = await reserveBrand(db, "u", "logo", "creation-1", NOW);
    assert.match(!fourth.ok ? fourth.message : "", /3 попытки логотипа/);
    assert.equal(counters.get("brand:2026-12"), 1);
    const start = await reserveBrand(fakeDb({ plan: "start" }).db, "u", "logo", "creation-1", NOW);
    assert.deepEqual([start.ok, !start.ok && start.status], [false, 403]);
  });
  it("бренд: неудачный первый запуск не тратит ни попытку, ни создание; сверх пяти в месяц отказ", async () => {
    const { db, counters } = fakeDb({ plan: "plus" });
    const failed = await reserveBrand(db, "u", "names", "creation-x", NOW);
    assert.ok(failed.ok);
    await failed.done(false);
    assert.equal(counters.get("brand:2026-12") ?? 0, 0);
    for (let i = 0; i < 5; i += 1) {
      const r = await reserveBrand(db, "u", "names", `creation-${i}`, NOW);
      assert.ok(r.ok, `бренд ${i + 1}`);
      await r.done(true);
    }
    const sixth = await reserveBrand(db, "u", "names", "creation-6", NOW);
    assert.match(!sixth.ok ? sixth.message : "", /в этом месяце/);
  });
  it("агент на «Старте»: пять сообщений, дальше по 5 кредитов, без кредитов отказ", async () => {
    const { db, counters } = fakeDb({ plan: "start" });
    counters.set("credits:once", 295);
    for (let i = 0; i < 5; i += 1) {
      const r = await reserveAgentMessage(db, "u", PLANS.start, NOW);
      assert.ok(r.ok && r.overCredits === 0);
    }
    const paid = await reserveAgentMessage(db, "u", PLANS.start, NOW);
    assert.ok(paid.ok && paid.overCredits === 5);
    const refused = await reserveAgentMessage(db, "u", PLANS.start, NOW);
    assert.equal(refused.ok, false);
  });
  it("агент: запас «Плюса» кончился, неудачный платный ответ возвращает кредиты; не больше 60 в час", async () => {
    const { db, state, counters } = fakeDb({ plan: "plus" });
    state.usage.push({ day: "2026-12-02", kind: "agent-chat", calls: 1, cost_usd: 100 });
    const paid = await reserveAgentMessage(db, "u", PLANS.plus, NOW);
    assert.ok(paid.ok && paid.overCredits === 5);
    assert.equal(counters.get("credits:2026-12"), 5);
    await paid.done(false);
    assert.equal(counters.get("credits:2026-12"), 0);
    counters.set("agent-hour:2026-12-04T10", 60);
    assert.equal((await reserveAgentMessage(db, "u", PLANS.plus, NOW)).ok, false);
  });
  it("ответы: сначала норма тарифа, потом пакет, потом кредиты, потом отказ", async () => {
    const { db, state, counters } = fakeDb({ plan: "start", pack: 1, wallet: 5 });
    const month = new Date().toISOString().slice(0, 7);
    counters.set(`reply:${month}`, 19);
    counters.set("credits:once", 300);
    assert.ok((await consumeAutoReplyCredits(db, "u")).ok);
    assert.deepEqual([counters.get(`reply:${month}`), state.pack, state.wallet], [20, 1, 5]);
    assert.ok((await consumeAutoReplyCredits(db, "u")).ok);
    assert.deepEqual([state.pack, state.wallet], [0, 5]);
    assert.ok((await consumeAutoReplyCredits(db, "u")).ok);
    assert.equal(state.wallet, 0);
    assert.equal(await getAutoReplyBalance(db, "u"), 0);
    assert.equal((await consumeAutoReplyCredits(db, "u")).ok, false);
  });
  it("кредиты: месячный запас тратится первым, возврат кладёт туда, откуда взято", async () => {
    const { db, state } = fakeDb({ plan: "plus", wallet: 1000 });
    assert.equal(await getCreditBalance(db, "u"), 4000);
    const spent = await consumeCredits(db, "u", 3100);
    assert.ok(spent.ok);
    assert.equal(state.wallet, 900);
    await spent.refund!();
    assert.equal(await getCreditBalance(db, "u"), 4000);
  });
  it("без тарифа всё по-старому", async () => {
    const { db, state } = fakeDb({ plan: null, wallet: 100 });
    assert.equal(await getCreditBalance(db, "u"), 100);
    assert.ok((await consumeCredits(db, "u", 40)).ok);
    assert.equal(state.wallet, 60);
  });
  it("изменения кнопкой на «Старте»: пять в месяц, отмена того же не считается", async () => {
    const { db } = fakeDb({ plan: "start" });
    const change = async (nm: number) => {
      const r = await reserveAction(db, "u", actionTarget("price", { updates: [{ nmId: nm }] }).target, 1, NOW);
      if (r.ok) await r.done(true);
      return r.ok;
    };
    assert.equal(await change(1), true);
    assert.equal(await change(1), true, "отмена бесплатна");
    for (const nm of [2, 3, 4, 5]) assert.equal(await change(nm), true);
    assert.equal(await change(6), false);
    assert.equal(await change(5), true, "отмена возможна и после исчерпания");
  });
});
