import { it } from "node:test";
import assert from "node:assert/strict";
import type { SupabaseClient } from "@supabase/supabase-js";
import { runChatTurn } from "../seller-hub/agent/chat-run";
import { inChatOrder } from "./turn-queue";
import { renderChatReply } from "./assistant-render";

it("следующий вопрос ждёт предыдущий ответ, другой чат свободен, ошибка не блокирует очередь", async () => {
  let release!: () => void;
  const gate = new Promise<void>(resolve => { release = resolve; });
  const seen: number[] = [];
  const first = inChatOrder(1, async () => { await gate; seen.push(1); throw Error("offline"); });
  const second = inChatOrder(1, async () => { seen.push(2); });
  await inChatOrder(2, async () => { seen.push(3); });
  assert.deepEqual(seen, [3]);
  release();
  await assert.rejects(first, /offline/);
  await second;
  assert.deepEqual(seen, [3, 1, 2]);
});

it("Telegram сохраняет уточнение и готовит поручение только после ответа о времени", async () => {
  let row: Record<string, unknown> = {};
  let fail = false;
  const db = { from(table: string) {
    assert.equal(table, "seller_hub_ai_chats");
    return {
      insert(data: object) { row = { id: "t1", ...data }; return this; },
      update(data: object) { if (!fail) Object.assign(row, data); return this; },
      select() { return this; },
      eq(key: string, value: string) { assert.equal(row[key], value); return this; },
      single() { return { data: row }; },
      maybeSingle() { return { data: row }; },
      get error() { return fail ? { code: "offline" } : null; },
    };
  } } as unknown as SupabaseClient;
  const turn = (message: string, chatId: string | null) => runChatTurn({
    db, channel: "telegram", userId: "tester", chatId, message,
    products: [], tasksByNm: new Map(), nowMs: Date.now(), ask: async () => assert.fail(),
  });
  const first = await turn("Напомни за два дня до акции", null);
  assert.equal(row.channel, "telegram");
  const answer = renderChatReply(first.chat.messages[1]!, { snapshot: null, events: [], tasks: [], nowMs: Date.now(), url: "" });
  assert.deepEqual(answer.keyboard, [["В 8:00", "В 12:00", "В 18:00"]]);
  assert.match(JSON.stringify(row.messages), /Во сколько по Москве/);
  assert.doesNotMatch(JSON.stringify(row.messages), /"type":"order"/);
  const next = await turn("В 8:00", first.chat.id);
  assert.equal(next.chat.messages.length, 4);
  assert.match(JSON.stringify(row.messages), /"type":"order"/);
  assert.match(JSON.stringify(row.messages), /"time":"08:00"/);
  fail = true;
  await assert.rejects(turn("Напомни за два дня до акции в 9 утра", first.chat.id), /сохранить диалог/);
});
