import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import { runPlans, type PlanTaskInput } from "./run";

/** Маленькая база в памяти: ровно те запросы, что делает пересчёт планов. */
function fakeDb() {
  const tables = new Map<string, Array<Record<string, any>>>();
  const of = (name: string) => tables.get(name) ?? tables.set(name, []).get(name)!;
  let id = 0;
  const from = (name: string) => {
    const filters: Array<(r: Record<string, any>) => boolean> = [];
    let patch: Record<string, any> | null = null;
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      neq: (k: string, v: unknown) => (filters.push((r) => r[k] !== v), q),
      in: (k: string, v: unknown[]) => (filters.push((r) => v.includes(r[k])), q),
      gte: () => q,
      like: () => q,
      lt: () => q,
      lte: () => q,
      order: () => q,
      limit: () => q,
      maybeSingle: async () => ({ data: of(name).filter((r) => filters.every((f) => f(r)))[0] ?? null, error: null }),
      insert: async (row: Record<string, any>) => (of(name).push({ id: String(++id), ...row }), { error: null }),
      update: (p: Record<string, any>) => ((patch = p), q),
      then: (resolve: (v: unknown) => void) => {
        const found = of(name).filter((r) => filters.every((f) => f(r)));
        if (patch) found.forEach((r) => Object.assign(r, patch));
        resolve({ data: found, count: found.length, error: null });
      },
    };
    return q;
  };
  return { db: { from } as unknown as SupabaseClient, rows: () => of("seller_hub_ai_findings") };
}

const funnelRow = (orderCount: number, cartToOrderPercent: number) => ({ orderCount, openCount: 1000, addToCartPercent: 10, cartToOrderPercent, avgPrice: 2000 });
const snapshot = (patch: { stock?: number | null; price?: number; funnel?: unknown } = {}): SellerCatalogSnapshot =>
  ({
    items: [{ externalId: "1", title: "Товар", price: 2000, discountedPrice: patch.price ?? 2000, costPrice: 500, totalStock: patch.stock === undefined ? 300 : patch.stock, stockFbo: 0, imageUrls: Array(8).fill("x"), videoUrl: "v", description: "d", characteristicNames: [] }],
    funnel: patch.funnel === undefined ? { byNm: { "1": { selected: funnelRow(20, 8), past: funnelRow(60, 20) } } } : patch.funnel,
    realization: { byNm: {}, periods: { "28": { byNm: { "1": { current: { N: 20, S: 40000, Pay: 28000, L: 4000, A: 0 }, prior: null } } } } },
  }) as unknown as SellerCatalogSnapshot;

const tasks: PlanTaskInput[] = [{ taskId: "t1", nmId: "1", title: "Падение заказов", severity: "important", type: "TASK_SALES_DROP", evidence: { content_score: 90 } }];
const T0 = Date.parse("2026-11-10T09:00:00Z");
const DAY = 86_400_000;

function setup(check = '{"blockers":[]}') {
  const store = fakeDb();
  let calls = 0;
  const ask = async (system: string) => {
    calls += 1;
    return { text: system.startsWith("Ты директор") ? check : JSON.stringify({ title: "Вернуть заказы", causes: ["Возможно, мешает цена"], actions: [] }), costUsd: 0.01 };
  };
  const run = (userId: string, at: number, shot = snapshot()) => runPlans({ db: store.db, userId, snapshot: shot, tasks, nowMs: at, ask });
  return { ...store, run, calls: () => calls };
}

describe("пересчёт планов целиком", () => {
  it("пишет план один раз и не платит повторно, пока ничего не изменилось", async () => {
    const s = setup();
    assert.equal((await s.run("a", T0)).written, 1);
    assert.equal(s.rows()[0]!.status, "open");
    assert.equal(s.rows()[0]!.second_opinion, "agree");
    for (let i = 1; i <= 20; i += 1) await s.run("a", T0 + i * 600_000);
    assert.equal(s.calls(), 2);
    assert.equal(s.rows().length, 1);
  });

  it("не прошедший проверку план не виден и не переписывается каждые 10 минут", async () => {
    const s = setup('{"blockers":["вредит"]}');
    assert.equal((await s.run("b", T0)).rejected.length, 1);
    assert.equal(s.rows()[0]!.status, "faded");
    const paid = s.calls();
    for (let i = 1; i <= 50; i += 1) await s.run("b", T0 + i * 600_000);
    assert.equal(s.calls(), paid);
  });

  it("данные загружены не полностью: ничего не пишем и не убираем", async () => {
    const s = setup();
    await s.run("c", T0);
    const r = await s.run("c", T0 + DAY, snapshot({ funnel: null }));
    assert.ok(r.skipped);
    assert.equal(s.rows()[0]!.status, "open");
  });

  it("смена цены переписывает план в тот же ряд", async () => {
    const s = setup();
    await s.run("d", T0);
    await s.run("d", T0 + DAY, snapshot({ price: 2200 }));
    assert.equal(s.rows().length, 1);
    assert.equal(s.calls(), 4);
  });

  it("идущий принятый план не переписывается, а когда проблема ушла, тихо закрывается", async () => {
    const s = setup();
    await s.run("e", T0);
    Object.assign(s.rows()[0]!, { owner_accepted: true, strategy_state: { status: "running", acceptedAt: new Date(T0).toISOString() } });
    await s.run("e", T0 + DAY, snapshot({ price: 2200 }));
    assert.equal(s.calls(), 2);
    assert.equal(s.rows()[0]!.status, "open");
    const r = await s.run("e", T0 + 2 * DAY, snapshot({ stock: 0 }));
    assert.equal(r.closed, 1);
    assert.equal(s.rows()[0]!.status, "faded");
    assert.equal(s.rows()[0]!.strategy_state.status, "observed");
  });

  it("остаток не загрузился: идущий план не закрывается", async () => {
    const s = setup();
    await s.run("f", T0);
    Object.assign(s.rows()[0]!, { owner_accepted: true, strategy_state: { status: "running" } });
    await s.run("f", T0 + DAY, snapshot({ stock: null }));
    assert.equal(s.rows()[0]!.status, "open");
  });

  it("прежние записи старого решателя убираются без следа на экране", async () => {
    const s = setup();
    s.rows().push({ id: "old", user_id: "g", marketplace_id: "wildberries", origin: "signal", task_id: "999", status: "open", signal_fp: "z", owner_accepted: false, strategy_state: {}, algorithm_view: {}, last_seen_at: new Date(T0).toISOString() });
    await s.run("g", T0);
    assert.equal(s.rows().find((r) => r.id === "old")!.status, "faded");
  });
});
