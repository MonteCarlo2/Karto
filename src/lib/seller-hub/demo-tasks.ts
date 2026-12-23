import { demoSnapshot, DEMO_DATE } from "./demo-snapshot";
import { DEFAULT_TASK_SETTINGS } from "./task-engine/config";
import { reconcileTasks } from "./task-engine/engine";
import { taskFactsFromSnapshot } from "./task-engine/facts";

export function demoTasks() {
  const { products, store } = taskFactsFromSnapshot(demoSnapshot);
  return reconcileTasks({
    now: DEMO_DATE,
    storeId: "demo",
    facts: products,
    store,
    settings: DEFAULT_TASK_SETTINGS,
    baselines: {},
    tasks: [],
    events: [],
    createId: draft => "demo-" + draft.type + "-" + draft.nmId,
  }).tasks;
}
