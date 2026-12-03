import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { withoutMuted } from "./repository";
import type { SellerTask } from "./types";

const task = (id: string, nmId: string | null, type: string, status = "active") => ({ id, nmId, type, status }) as unknown as SellerTask;

describe("скрытые задачи", () => {
  it("пропадают из списка сразу, завершённые остаются в истории", () => {
    const rows = [task("a", "1", "TASK_LOW_STOCK"), task("b", "1", "TASK_SALES_DROP"), task("c", "2", "TASK_LOW_STOCK"), task("d", "1", "TASK_LOW_STOCK", "completed"), task("e", null, "TASK_LOW_STOCK")];
    assert.deepEqual(withoutMuted(rows, [{ nm_id: "1", task_type: "TASK_LOW_STOCK" }]).map((t) => t.id), ["b", "c", "d", "e"]);
  });
});
