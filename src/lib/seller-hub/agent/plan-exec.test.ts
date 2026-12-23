import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { AgentAction } from "@/lib/seller-hub/ads-agent-engine";
import { mergeCharacteristics } from "@/lib/seller-hub/card-characteristics";
import { inverseAction, type TgAction } from "@/lib/telegram/action-exec";
import { DEFAULT_AUTOPILOT, decideAutopilot } from "./autopilot";
import { changeLines, executePlanProposal, undoPlanStep } from "./plan-exec";

const chars: AgentAction = { type: "characteristics", nmId: "1", changes: [{ charcId: 7, name: "Объем (л)", value: "16", numeric: false, previous: null }, { charcId: 8, name: "Цвет", value: "чёрный", numeric: false, previous: "серый" }] };

describe("шаг плана: откат характеристик", () => {
  it("пустое до изменения поле очищается, заполненное получает прежнее значение", () => {
    const back = inverseAction(chars) as Extract<AgentAction, { type: "characteristics" }>;
    const card = mergeCharacteristics([{ id: 8, value: ["серый"] }], chars.type === "characteristics" ? chars.changes.map((c) => ({ id: c.charcId, value: c.value })) : []);
    assert.equal(card.length, 2);
    assert.deepEqual(mergeCharacteristics(card, back.changes.map((c) => ({ id: c.charcId, value: c.value, remove: c.remove }))), [{ id: 8, value: ["серый"] }]);
  });
  it("строки «что изменится»", () => {
    assert.deepEqual(changeLines([], chars), ["Объем (л): не заполнено → 16", "Цвет: серый → чёрный"]);
  });
});

describe("автопилот плана «делает сам»", () => {
  const input = { action: chars, planAutopilot: true, planRunning: true, settings: DEFAULT_AUTOPILOT, usage: { actionsToday: 0, depositToday: 0 } };
  it("выполняет шаги плана без общего автопилота, только если разрешено всё", () => {
    assert.deepEqual(decideAutopilot({ ...input, planAll: true }), { run: true });
    assert.equal(decideAutopilot(input).run, false);
    assert.equal(decideAutopilot({ ...input, planAll: true, planAutopilot: false }).run, false);
    assert.equal(decideAutopilot({ ...input, planAll: true, planRunning: false }).run, false);
  });
  it("суточный предел действует и здесь", () => {
    assert.equal(decideAutopilot({ ...input, planAll: true, usage: { actionsToday: DEFAULT_AUTOPILOT.maxActionsPerDay, depositToday: 0 } }).run, false);
  });
});

/** База в памяти: ровно те запросы, что делают выполнение и откат шага. */
function fakeDb() {
  const tables: Record<string, Array<Record<string, any>>> = {
    seller_hub_agent_proposals: [{ id: "p", user_id: "u", marketplace_id: "wildberries", status: "open", resolution_note: null, title: "Изменить характеристики", facts: [], effect: "", risk: "medium", action: chars, meta: { strategy: { findingId: "f", stepIndex: 0, price: false } } }],
    seller_hub_ai_findings: [{ id: "f", user_id: "u", strategy: {steps:[{}]}, strategy_state: { status: "running", forcedSteps: [0] } }],
    seller_hub_agent_decisions: [],
  };
  const from = (name: string) => {
    const filters: Array<(r: Record<string, any>) => boolean> = [];
    let patch: Record<string, any> | null = null;
    const rows = () => (tables[name] ??= []);
    const run = () => {
      const found = rows().filter((r) => filters.every((f) => f(r)));
      if (patch) found.forEach((r) => Object.assign(r, patch));
      return { data: found.map((r) => ({ ...r })), error: null };
    };
    const q: any = {
      select: () => q,
      eq: (k: string, v: unknown) => (filters.push((r) => r[k] === v), q),
      is: (k: string, v: unknown) => (filters.push((r) => (r[k] ?? null) === v), q),
      update: (p: Record<string, any>) => ((patch = p), q),
      insert: async (row: Record<string, any>) => (rows().push(row), { error: null }),
      upsert: async () => ({ error: null }),
      maybeSingle: async () => ({ data: run().data[0] ?? null, error: null }),
      then: (resolve: (v: unknown) => void) => resolve(run()),
    };
    return q;
  };
  return { db: { from } as unknown as SupabaseClient, tables };
}

const deps = (sent: TgAction[], ok = true) => ({ exec: { sandbox: async () => false, token: async () => ({ ok: true as const, token: "t" }), run: async (_t: string, a: TgAction) => (sent.push(a), ok ? { ok: true } : { ok: false, error: "нет связи" }), log: async () => undefined as never, invalidate: async () => undefined }, now: () => Date.parse("2026-12-03T09:00:00Z") });

describe("выполнение шага плана", () => {
  it("устаревшая кнопка и автопилот не отправляют исключённый шаг в WB", async () => {
    const s = fakeDb();
    s.tables.seller_hub_ai_findings![0]!.strategy.steps[0].excluded = true;
    const sent: TgAction[] = [];
    for (const by of ["you", "auto"] as const) assert.equal((await executePlanProposal(s.db,"u","p",by,deps(sent))).ok,false);
    assert.equal(sent.length,0);
  });
  it("выполняется один раз, записывается в план и возвращается одной кнопкой", async () => {
    const s = fakeDb();
    const sent: TgAction[] = [];
    const first = await executePlanProposal(s.db, "u", "p", "you", deps(sent));
    assert.equal(first.ok, true);
    assert.equal(first.canUndo, true);
    assert.equal((await executePlanProposal(s.db, "u", "p", "you", deps(sent))).ok, false);
    assert.equal(sent.length, 1);
    const state = s.tables.seller_hub_ai_findings![0]!.strategy_state;
    assert.deepEqual(state.doneSteps, [0]);
    assert.deepEqual(state.forcedSteps, []);
    assert.equal(state.stepLog["0"].by, "you");

    assert.equal((await undoPlanStep(s.db, "u", "f", 0, "you", deps(sent))).ok, true);
    assert.equal(sent.length, 2);
    const after = s.tables.seller_hub_ai_findings![0]!.strategy_state;
    assert.ok(after.pausedAt);
    assert.ok(after.stepLog["0"].undoneAt);
    assert.equal((await undoPlanStep(s.db, "u", "f", 0, "you", deps(sent))).ok, false);
  });
  it("неудача по кнопке оставляет шаг, чтобы повторить", async () => {
    const s = fakeDb();
    assert.equal((await executePlanProposal(s.db, "u", "p", "you", deps([], false))).ok, false);
    assert.equal(s.tables.seller_hub_agent_proposals![0]!.status, "open");
    assert.equal(s.tables.seller_hub_agent_proposals![0]!.resolution_note, null);
  });
  it("неудача в режиме «сам» записывается в план и не повторяется по кругу", async () => {
    const s = fakeDb();
    await executePlanProposal(s.db, "u", "p", "auto", deps([], false));
    assert.equal(s.tables.seller_hub_agent_proposals![0]!.status, "failed");
    assert.ok(s.tables.seller_hub_ai_findings![0]!.strategy_state.stepErrors["0"].message);
  });
});

describe("карточка без документов в режиме «сам»", () => {
  const risky = () => {
    const s = fakeDb();
    s.tables.seller_hub_agent_proposals![0]!.meta.docsRisk = true;
    return s;
  };
  it("без увиденного предупреждения агент сам не правит", async () => {
    const s = risky();
    const sent: TgAction[] = [];
    assert.equal((await executePlanProposal(s.db, "u", "p", "auto", deps(sent))).ok, false);
    assert.equal(sent.length, 0);
    assert.equal(s.tables.seller_hub_agent_proposals![0]!.status, "open");
  });
  it("после включения «сам» под предупреждением правит", async () => {
    const s = risky();
    s.tables.seller_hub_ai_findings![0]!.strategy_state.docsRiskOk = true;
    const sent: TgAction[] = [];
    assert.equal((await executePlanProposal(s.db, "u", "p", "auto", deps(sent))).ok, true);
    assert.equal(sent.length, 1);
  });
});
