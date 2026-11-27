import { test } from "node:test";
import assert from "node:assert/strict";
import { applyReviewScopeEligibility, consumeReviewScopeLimit, filterInboxItemsByReviewScope } from "./inbox-review-scope";
import type { InboxReviewItem } from "./inbox-demo-data";

const item = (id: string, day: string, status: "pending" | "sent" = "pending") =>
  ({ id, status, reviewPublishedAt: `${day}T10:00:00Z` }) as unknown as InboxReviewItem;
const list = [item("old", "2026-01-01"), item("mid", "2026-11-01"), item("new", "2026-11-20"), item("done", "2025-01-01", "sent")];
const scope = (mode: "all" | "new_only" | "limited", extra = {}) => ({ mode, limit: 2, limitConsumed: 0, newSince: "2026-11-10", ...extra });
const ids = (xs: InboxReviewItem[]) => xs.map((x) => x.id).sort();

test("«Все» берёт всё", () => {
  assert.equal(filterInboxItemsByReviewScope(list, scope("all")).length, 4);
});

test("«Новые» берёт неотвеченные с выбранной даты, отправленные остаются", () => {
  assert.deepEqual(ids(filterInboxItemsByReviewScope(list, scope("new_only"))), ["done", "new"]);
});

test("«Лимит» берёт самые свежие и уменьшается по мере отправки", () => {
  assert.deepEqual(ids(filterInboxItemsByReviewScope(list, scope("limited"))), ["done", "mid", "new"]);
  const used = consumeReviewScopeLimit(scope("limited"), 1);
  assert.deepEqual(ids(filterInboxItemsByReviewScope(list, used)), ["done", "new"]);
  const spent = consumeReviewScopeLimit(used, 5);
  assert.equal(spent.limitConsumed, 2);
  assert.deepEqual(ids(filterInboxItemsByReviewScope(list, spent)), ["done"]);
});

test("отзывы вне объёма нельзя отправить", () => {
  const out = applyReviewScopeEligibility(list, scope("new_only"));
  assert.equal(out.find((x) => x.id === "old")?.canSend, false);
  assert.equal(out.find((x) => x.id === "new")?.canSend, true);
});
