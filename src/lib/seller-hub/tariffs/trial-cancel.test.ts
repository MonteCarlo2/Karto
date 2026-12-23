import { test } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { handleTrialCancel } from "./billing-server";

const NOW = Date.parse("2026-12-07T10:00:00Z");

/** Подмена базы: одна привязка Telegram и одна строка тарифа, запоминаем обновления. */
function fake(row: Record<string, unknown> | null) {
  const updates: Array<Record<string, unknown>> = [];
  const said: string[] = [];
  const db = {
    from: (table: string) => {
      const data = table === "auto_reply_telegram_links" ? { user_id: "u1", chat_id: 5, telegram_user_id: 7 } : row;
      const chain = {
        select: () => chain,
        eq: () => chain,
        maybeSingle: async () => ({ data, error: null }),
        update: (patch: Record<string, unknown>) => {
          updates.push(patch);
          return { eq: async () => ({ error: null }) };
        },
      };
      return chain;
    },
  } as unknown as SupabaseClient;
  const tg = { answer: async (_id: string, text: string) => said.push(text), send: async (_chat: number, html: string) => said.push(html) };
  const press = () => handleTrialCancel(db, { id: "c", from: { id: 7 } }, tg, NOW);
  return { updates, said, press };
}

test("кнопка под напоминанием отключает списание после пробы", async () => {
  const s = fake({ plan: "plus", auto_renew: true, trial_ends_at: "2026-12-09T10:00:00Z", period_end: "2026-12-09T10:00:00Z", payment_method_id: "pm" });
  await s.press();
  assert.equal(s.updates.length, 1);
  assert.equal(s.updates[0]!.auto_renew, false);
  assert.equal(s.updates[0]!.next_charge_at, null);
  assert.match(s.said.join(" "), /списания не будет/);
});

test("старая кнопка не отменяет уже платную подписку", async () => {
  const s = fake({ plan: "plus", auto_renew: true, trial_ends_at: null, period_end: "2027-01-07T10:00:00Z", payment_method_id: "pm" });
  await s.press();
  assert.equal(s.updates.length, 0);
  assert.match(s.said.join(" "), /Пробы сейчас нет/);
});
