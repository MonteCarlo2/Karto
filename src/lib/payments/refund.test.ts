import assert from "node:assert/strict";
import { test } from "node:test";
import { agentDid, remindRenewals } from "@/lib/seller-hub/tariffs/billing-server";
import { notifyUser } from "@/lib/seller-hub/tariffs/notify";
import type { YooPayment } from "@/lib/yookassa";
import { processPayment } from "./process";
import { processRefund } from "./refund";

/** Возвраты и сообщения о деньгах без сети и без настоящей базы. */

type Row = Record<string, unknown>;

function fakeDb(seed: Record<string, Row[]>) {
  const tables: Record<string, Row[]> = { ...seed };
  const rpc: Array<{ name: string; args: Row }> = [];
  const from = (name: string) => {
    const rows = (tables[name] ??= []);
    const filters: Array<(r: Row) => boolean> = [];
    let patch: Row | null = null;
    let remove = false;
    const run = () => {
      const hit = rows.filter((r) => filters.every((f) => f(r)));
      if (patch) hit.forEach((r) => Object.assign(r, patch));
      if (remove) tables[name] = rows.filter((r) => !hit.includes(r));
      return { data: hit.map((r) => ({ ...r })), error: null };
    };
    const q = {
      select: () => q,
      eq: (c: string, v: unknown) => (filters.push((r) => r[c] === v), q),
      gte: () => q,
      gt: (c: string, v: string) => (filters.push((r) => String(r[c]) > v), q),
      lte: (c: string, v: string) => (filters.push((r) => String(r[c]) <= v), q),
      order: () => q,
      range: () => q,
      limit: () => q,
      update: (value: Row) => ((patch = value), q),
      delete: () => ((remove = true), q),
      insert: async (value: Row) => {
        if (name === "payment_processed" && rows.some((r) => r.payment_id === value.payment_id)) return { error: { code: "23505", message: "duplicate" } };
        rows.push({ ...value });
        return { error: null };
      },
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (done: (v: unknown) => unknown) => Promise.resolve(run()).then(done),
    };
    return q;
  };
  const db = {
    from,
    rpc: async (name: string, args: Row) => (rpc.push({ name, args }), { data: true, error: null }),
    auth: { admin: { getUserById: async () => ({ data: { user: { email: "seller@example.test" } } }) } },
  };
  return { db: db as never, tables, rpc };
}

const USER = "11111111-1111-1111-1111-111111111111";
const ID = "30000000-aaaa-bbbb-cccc-000000000001";

const paid = (meta: Row, amount: number, refunded: number) => async () => ({
  ok: true as const,
  data: { id: ID, status: "succeeded", amount: { value: amount.toFixed(2), currency: "RUB" }, refunded_amount: { value: refunded.toFixed(2), currency: "RUB" }, metadata: { user_id: USER, ...meta } } as YooPayment,
});

const history = (kind: string, at = "2026-12-01T10:00:00Z", id = ID): Row => ({ payment_id: id, user_id: USER, payment_kind: kind, paid_at: at });

const silent = () => {
  const mail: Array<{ to: string; subject: string; html: string }> = [];
  return { mail, notify: { emailReady: () => true, email: async (m: { to: string; subject: string; html: string }) => (mail.push(m), { ok: true }) } };
};

const tariffRow = (): Row => ({ user_id: USER, plan: "plus", period_end: "2027-01-01T10:00:00Z", auto_renew: true, next_charge_at: "2027-01-01T10:00:00Z" });
const tariffMeta = { payment_kind: "tariff", plan: "plus", interval: "month" };

test("полный возврат за тариф отключает его и сообщает письмом, повтор уведомления ничего не меняет", async () => {
  const f = fakeDb({ seller_hub_tariffs: [tariffRow()], influencer_payment_events: [history("tariff_plus")] });
  const s = silent();
  assert.equal((await processRefund(f.db, ID, { get: paid(tariffMeta, 1990, 1990), notify: s.notify })).status, "revoked");
  const row = f.tables.seller_hub_tariffs![0]!;
  assert.equal(row.plan, "start");
  assert.equal(row.auto_renew, false);
  assert.equal(row.next_charge_at, null);
  assert.equal(s.mail.length, 1);
  assert.match(s.mail[0]!.html, /Больше ничего не спишется/);
  assert.equal((await processRefund(f.db, ID, { get: paid(tariffMeta, 1990, 1990), notify: s.notify })).status, "already");
  assert.equal(s.mail.length, 1);
});

test("частичный возврат и возврат за старый срок доступ не трогают", async () => {
  const f = fakeDb({ seller_hub_tariffs: [tariffRow()], influencer_payment_events: [history("tariff_plus"), history("tariff_plus", "2026-12-20T10:00:00Z", "30000000-aaaa-bbbb-cccc-000000000002")] });
  const s = silent();
  assert.equal((await processRefund(f.db, ID, { get: paid(tariffMeta, 1990, 500), notify: s.notify })).status, "partial");
  assert.equal((await processRefund(f.db, ID, { get: paid(tariffMeta, 1990, 1990), notify: s.notify })).status, "nothing");
  assert.equal(f.tables.seller_hub_tariffs![0]!.plan, "plus");
});

test("возврат за кредиты забирает только неизрасходованные", async () => {
  const f = fakeDb({ influencer_payment_events: [history("credits")], user_subscriptions: [{ user_id: USER, plan_type: "credits", plan_volume: 300 }] });
  await processRefund(f.db, ID, { get: paid({ payment_kind: "credits", tariffIndex: "0" }, 249, 249), notify: silent().notify });
  assert.deepEqual(f.rpc, [
    { name: "record_yookassa_refund", args: { p_payment_id: ID, p_refunded_rub: 249 } },
    { name: "consume_user_video_tokens", args: { p_user_id: USER, p_amount: 300 } },
  ]);
});

test("возвращённый платёж задним числом не начисляется", async () => {
  const f = fakeDb({});
  assert.equal((await processPayment(f.db, ID, {}, { get: paid(tariffMeta, 1990, 1990) })).status, "canceled");
});

test("письмо о деньгах уходит и без Telegram", async () => {
  const f = fakeDb({});
  const s = silent();
  const sent = await notifyUser(f.db, USER, { subject: "Проба заканчивается", lines: ["9 декабря спишется <1990> ₽."] }, s.notify);
  assert.deepEqual(sent, { telegram: false, email: true });
  assert.equal(s.mail[0]!.to, "seller@example.test");
  assert.match(s.mail[0]!.html, /&lt;1990&gt;/);
  assert.match(s.mail[0]!.html, /account=billing/);
});

test("строка о работе агента считает только то, что было", async () => {
  const f = fakeDb({ seller_hub_ai_usage: [{ user_id: USER, kind: "reply", calls: 12 }, { user_id: USER, kind: "agent-chat", calls: 1 }, { user_id: USER, kind: "agent-chat", calls: 1 }] });
  assert.equal(await agentDid(f.db, USER, "2026-12-01T00:00:00Z"), "За пробу агент подготовил 12 ответов на отзывы, ответил на 2 ваших вопроса.");
  assert.equal(await agentDid(fakeDb({}).db, USER, "2026-12-01T00:00:00Z"), null);
});

test("о годовом списании напоминаем за неделю один раз, о месячном не пишем", async () => {
  const now = Date.parse("2026-12-07T10:00:00Z");
  const year: Row = { user_id: USER, plan: "plus", billing_interval: "year", auto_renew: true, period_end: "2026-12-12T10:00:00.000Z" };
  const month: Row = { ...year, user_id: "22222222-2222-2222-2222-222222222222", billing_interval: "month" };
  const f = fakeDb({ seller_hub_tariffs: [year, month] });
  const s = silent();
  assert.equal(await remindRenewals(f.db, now, s.notify), 1);
  assert.equal(await remindRenewals(f.db, now, s.notify), 0);
  assert.equal(s.mail.length, 1);
  assert.match(s.mail[0]!.html, /20\s280 ₽/);
  assert.match(s.mail[0]!.html, /3\s600 ₽ меньше/);
});
