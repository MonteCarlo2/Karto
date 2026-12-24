import assert from "node:assert/strict";
import { test } from "node:test";
import { addPeriod, carryOverMs, chargeRub, effectiveTariff, TRIAL_PLAN } from "@/lib/seller-hub/tariffs/checkout";
import { applyTariffPayment, processDueTariffRenewals, trialAvailable } from "@/lib/seller-hub/tariffs/billing-server";
import { PLANS } from "@/lib/seller-hub/tariffs/plans";
import type { YooPayment } from "@/lib/yookassa";
import { processPayment } from "./process";

/** Путь денег без сети и без настоящей базы: ЮKassa и таблицы подставные. */

type Row = Record<string, unknown>;
const UNIQUE: Record<string, string> = { payment_processed: "payment_id", seller_hub_tariffs: "user_id", seller_hub_trial_claims: "key", influencer_payment_events: "payment_id" };

function fakeDb(seed: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = { ...seed };
  const rpc: Array<{ name: string; args: Row }> = [];
  const failRpc = new Set<string>();
  const from = (name: string) => {
    const rows = (tables[name] ??= []);
    const key = UNIQUE[name];
    let filters: Array<(r: Row) => boolean> = [];
    let op: "select" | "update" | "delete" = "select";
    let patch: Row = {};
    const run = () => {
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (op === "update") hit.forEach((r) => Object.assign(r, patch));
      if (op === "delete") tables[name] = rows.filter((r) => !hit.includes(r));
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      in: (c: string, v: unknown[]) => (filters.push((r) => v.includes(r[c])), q),
      not: (c: string) => (filters.push((r) => r[c] != null), q),
      lte: (c: string, v: string) => (filters.push((r) => r[c] != null && String(r[c]) <= v), q),
      gte: () => q,
      gt: () => q,
      order: () => q,
      limit: () => q,
      range: () => q,
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (done: (v: unknown) => unknown) => Promise.resolve(run()).then(done),
      insert: async (value: Row | Row[]) => {
        const list = Array.isArray(value) ? value : [value];
        if (key && list.some((v) => rows.some((r) => r[key] === v[key]))) return { error: { code: "23505", message: "duplicate" } };
        rows.push(...list.map((v) => ({ ...v })));
        return { error: null };
      },
      upsert: async (value: Row | Row[], options?: { ignoreDuplicates?: boolean }) => {
        for (const v of Array.isArray(value) ? value : [value]) {
          const old = key ? tables[name]!.find((r) => r[key] === v[key]) : undefined;
          if (!old) tables[name]!.push({ ...v });
          else if (!options?.ignoreDuplicates) Object.assign(old, v);
        }
        return { error: null };
      },
      update: (value: Row) => ((op = "update"), (patch = value), (filters = []), q),
      delete: () => ((op = "delete"), (filters = []), q),
    };
    return q;
  };
  const db = {
    from,
    rpc: async (name: string, args: Row) => {
      rpc.push({ name, args });
      if (failRpc.has(name)) return { data: null, error: { message: "сбой" } };
      if (name === "credit_yookassa_pack") {
        const claims = (tables.payment_processed ??= []);
        if (claims.some(row => row.payment_id === args.p_payment_id)) return { data: false, error: null };
        claims.push({ payment_id: args.p_payment_id });
        (tables.influencer_payment_events ??= []).push({ payment_id: args.p_payment_id, units_granted: args.p_amount });
      }
      return { data: true, error: null };
    },
  };
  return { db: db as never, tables, rpc, failRpc };
}

const USER = "11111111-1111-1111-1111-111111111111";
const OTHER = "22222222-2222-2222-2222-222222222222";
const NOW = Date.parse("2026-12-07T09:00:00Z");

const payment = (meta: Row, amount: number, extra: Partial<YooPayment> = {}): YooPayment => ({
  id: "30000000-aaaa-bbbb-cccc-000000000001",
  status: "succeeded",
  amount: { value: amount.toFixed(2), currency: "RUB" },
  metadata: { user_id: USER, ...meta },
  payment_method: { id: "pm-1", type: "bank_card", saved: true, card: { first6: "220000", last4: "1234", expiry_month: "01", expiry_year: "2030" } },
  ...extra,
});
const returns = (p: YooPayment) => ({ get: async () => ({ ok: true as const, data: p }) });

test("поддельное уведомление ничего не начисляет: ЮKassa такого платежа не знает или он не оплачен", async () => {
  const store = fakeDb();
  const missing = await processPayment(store.db, "30000000-aaaa-bbbb-cccc-00000000ffff", {}, { get: async () => ({ ok: false, error: '{"code":"not_found"}' }) });
  const unpaid = await processPayment(store.db, "30000000-aaaa-bbbb-cccc-000000000001", {}, returns(payment({ payment_kind: "credits", tariffIndex: "0" }, 590, { status: "pending" })));
  assert.deepEqual([missing.status, unpaid.status], ["unknown", "pending"]);
  assert.equal(store.rpc.length, 0);
});

test("кредиты начисляются один раз, при сбое платёж освобождается и повтор начисляет", async () => {
  const store = fakeDb();
  const p = payment({ payment_kind: "credits", tariffIndex: "0" }, 590);
  store.failRpc.add("credit_yookassa_pack");
  assert.equal((await processPayment(store.db, p.id, {}, returns(p))).status, "retry");
  assert.equal(store.tables.payment_processed?.length ?? 0, 0);
  store.failRpc.clear();
  assert.equal((await processPayment(store.db, p.id, {}, returns(p))).status, "done");
  assert.equal((await processPayment(store.db, p.id, {}, returns(p))).status, "already");
  assert.equal(store.tables.payment_processed!.length, 1);
  assert.deepEqual(store.tables.influencer_payment_events, [{ payment_id: p.id, units_granted: 800 }]);
});

test("чужой платёж подтвердить нельзя", async () => {
  const p = payment({ payment_kind: "credits", tariffIndex: "0" }, 590);
  assert.equal((await processPayment(fakeDb().db, p.id, { expectedUserId: OTHER }, returns(p))).status, "foreign");
});

test("несовпадение суммы заказа отклоняется до списания и начисления", async () => {
  const store = fakeDb();
  const p = payment({ payment_kind: "credits", tariffIndex: "0", checkout_rub: "249.00" }, 10, { status: "waiting_for_capture" });
  const result = await processPayment(store.db, p.id, {}, {
    ...returns(p),
    capture: async () => assert.fail("Не следует списывать платёж с неверной суммой"),
  });
  assert.equal(result.status, "unknown");
  assert.equal(store.rpc.length, 0);
});

test("тариф выдаётся только за полную сумму", async () => {
  const store = fakeDb();
  const cheap = await applyTariffPayment(store.db, payment({ payment_kind: "tariff", plan: "pro", interval: "month" }, 10), NOW);
  assert.deepEqual(cheap, { ok: false, reason: "bad_payment" });
  const full = await applyTariffPayment(store.db, payment({ payment_kind: "tariff", plan: "pro", interval: "month" }, PLANS.pro.priceRub), NOW);
  assert.deepEqual(full, { ok: true });
  const row = store.tables.seller_hub_tariffs![0]!;
  assert.equal(row.period_end, "2027-01-07T09:00:00.000Z");
  assert.equal(row.auto_renew, true);
});

test("оплата без автопродления не сохраняет способ оплаты и дату списания", async () => {
  for (const kind of ["tariff", "trial"]) {
    const store = fakeDb();
    const amount = kind === "trial" ? 1 : PLANS.plus.priceRub;
    const paid = payment({ payment_kind: kind, plan: "plus", interval: "month", auto_renew: "0" }, amount);
    assert.equal(paid.payment_method?.saved, true);
    assert.deepEqual(await applyTariffPayment(store.db, paid, NOW), { ok: true });
    const row = store.tables.seller_hub_tariffs![0]!;
    assert.equal(row.auto_renew, false);
    assert.equal(row.payment_method_id, null);
    assert.equal(row.next_charge_at, null);
    assert.ok(row.period_end);
  }
});

test("новый аккаунт может начать семидневную пробу до подключения Wildberries", async () => {
  const store = fakeDb();
  const device = "browser-example";
  assert.deepEqual(await trialAvailable(store.db, USER, null, device), { ok: true });

  const paid = payment({ payment_kind: "trial", plan: "plus", interval: "month", device }, 1);
  assert.deepEqual(await applyTariffPayment(store.db, paid, NOW), { ok: true });
  const row = store.tables.seller_hub_tariffs![0]!;
  assert.equal(row.trial_ends_at, "2026-12-14T09:00:00.000Z");
  assert.deepEqual(await trialAvailable(store.db, USER, row as never, device), { ok: false, reason: "used" });
  assert.deepEqual(await trialAvailable(store.db, OTHER, null, device), { ok: false, reason: "device_used" });
  assert.deepEqual(await trialAvailable(store.db, OTHER, { plan: "plus" } as never, null), { ok: false, reason: "paying" });
});

test("проба даётся один раз на карту; повтор своего же платежа пробу не отнимает", async () => {
  const store = fakeDb();
  const p = payment({ payment_kind: "trial", plan: "plus", interval: "month" }, 1);
  assert.deepEqual(await applyTariffPayment(store.db, p, NOW), { ok: true });
  assert.equal(effectiveTariff(store.tables.seller_hub_tariffs![0] as never, NOW + 86_400_000)?.plan.agentPerMonth, TRIAL_PLAN.agentPerMonth);
  // Тариф не успел записаться, а отметки о пробе остались: повтор доводит дело до конца.
  store.tables.seller_hub_tariffs!.length = 0;
  assert.deepEqual(await applyTariffPayment(store.db, p, NOW), { ok: true });
  const stranger = await applyTariffPayment(store.db, { ...p, metadata: { ...p.metadata, user_id: OTHER } }, NOW);
  assert.deepEqual(stranger, { ok: false, reason: "trial_used" });
});

test("действующий тариф: проба, льготные дни при автопродлении, потом «Старт»", () => {
  const row = { plan: "plus", billing_interval: "month", period_end: "2026-12-10T00:00:00Z", auto_renew: true };
  assert.equal(effectiveTariff(row, NOW)?.state, "paid");
  assert.equal(effectiveTariff(row, Date.parse("2026-12-12T00:00:00Z"))?.state, "grace");
  assert.equal(effectiveTariff(row, Date.parse("2026-12-14T00:00:00Z"))?.plan, PLANS.start);
  assert.equal(effectiveTariff({ ...row, auto_renew: false }, Date.parse("2026-12-11T00:00:00Z"))?.state, "ended");
  assert.equal(effectiveTariff({ plan: "plus" }, NOW)?.state, "manual");
});

test("сроки и перенос остатка", () => {
  assert.equal(new Date(addPeriod(Date.parse("2027-01-31T00:00:00Z"), "month")).toISOString().slice(0, 10), "2027-02-28");
  const left = 10 * 86_400_000;
  const carried = carryOverMs({ plan: "plus", interval: "month" }, { plan: "pro", interval: "month" }, left);
  assert.equal(Math.floor(carried / 86_400_000), Math.floor((10 * 1990) / 4990));
});

const dueRow = (extra: Row = {}): Row => ({ user_id: USER, plan: "plus", billing_interval: "month", period_end: "2026-12-07T00:00:00.000Z", auto_renew: true, payment_method_id: "pm-1", next_charge_at: "2026-12-07T00:00:00.000Z", charge_attempts: 0, ...extra });

test("продление: успешное списание двигает срок, отказ банка после трёх попыток выключает автопродление", async () => {
  const ok = fakeDb({ seller_hub_tariffs: [dueRow()] });
  const paid = payment({ payment_kind: "tariff_renewal", plan: "plus", interval: "month" }, chargeRub("plus", "month"));
  assert.deepEqual(await processDueTariffRenewals(ok.db, NOW, { create: async () => ({ ok: true, data: paid }) }), { processed: 1, failed: 0 });
  assert.equal(ok.tables.seller_hub_tariffs![0]!.period_end, "2027-01-07T00:00:00.000Z");

  const bad = fakeDb({ seller_hub_tariffs: [dueRow({ charge_attempts: 2 })] });
  await processDueTariffRenewals(bad.db, NOW, { create: async () => ({ ok: true, data: { ...paid, status: "canceled" } }) });
  assert.equal(bad.tables.seller_hub_tariffs![0]!.auto_renew, false);
});

test("незавершённое списание не повторяется вторым платежом", async () => {
  const store = fakeDb({ seller_hub_tariffs: [dueRow({ pending_charge_id: "30000000-aaaa-bbbb-cccc-000000000001" })] });
  let created = 0;
  await processDueTariffRenewals(store.db, NOW, {
    create: async () => ((created += 1), { ok: false, error: "x" }),
    get: async () => ({ ok: true, data: payment({ payment_kind: "tariff_renewal", plan: "plus", interval: "month" }, 1990, { status: "pending" }) }),
  });
  assert.equal(created, 0);
});
