/**
 * Что человек видит в «Задачах». Один товар с планом — одна карточка: его задачи лежат внутри плана.
 * Одинаковые мелкие задачи по разным товарам — одна строка с раскрытием. Ничего не удаляется: всё раскрывается.
 */
import type { SellerTask, TaskSeverity, TaskType } from "@/lib/seller-hub/task-engine/types";

export type FeedAi = { key: string; nmId: string | null; severity: "critical" | "important" | "watch"; finding: { origin?: string; ownerAccepted?: boolean; strategy?: unknown } | null };

export type TaskGroupEntry = { kind: "group"; id: string; title: string; problem: string; action: string; level: TaskSeverity; products: number; tasks: SellerTask[] };

export type FeedEntry<A> = { kind: "plan"; item: A; level: TaskSeverity; inside: SellerTask[] } | { kind: "task"; task: SellerTask } | TaskGroupEntry;

/** Меньше стольких одинаковых задач объединять незачем. */
export const GROUP_FROM = 3;

const RANK: Record<TaskSeverity, number> = { critical: 0, important: 1, opportunity: 2 };
export const aiLevel = (s: FeedAi["severity"]): TaskSeverity => (s === "watch" ? "opportunity" : s);

/** Непринятые планы из чата живут в самом чате: в списке задач они повторяли бы новые планы со старыми цифрами. */
export const shownInTasks = (item: FeedAi): boolean => item.finding?.origin !== "chat" || item.finding.ownerAccepted === true;

type Kind = { id: string; types: TaskType[]; title: string; problem: string; action: string };

const KINDS: Kind[] = [
  { id: "excess", types: ["TASK_EXCESS_STOCK"], title: "Лишний запас", problem: "Товара лежит намного больше, чем продаётся.", action: "Не заказывайте новую поставку, пока остаток не разойдётся." },
  { id: "content", types: ["TASK_LOW_CONTENT_SCORE", "TASK_CONTENT_OPPORTUNITY", "TASK_LOW_PHOTO_COUNT"], title: "Карточки заполнены не полностью", problem: "Не хватает фото, видео или заполненных полей. Качество фото и текста смотрите в разделе карточек.", action: "Начните с товаров, которые уже продаются." },
  { id: "answers", types: ["TASK_UNANSWERED_QUESTION", "TASK_UNANSWERED_QUESTIONS", "TASK_UNANSWERED_REVIEWS", "TASK_UNANSWERED_NEGATIVE_REVIEW", "TASK_UNANSWERED_POSITIVE_REVIEWS"] as TaskType[], title: "Покупатели ждут ответа", problem: "Есть вопросы и отзывы без ответа.", action: "Ответьте в «Автоответах»: черновики готовит программа." },
];

const rub = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`;
const goods = (n: number) => `${n} ${n % 10 === 1 && n % 100 !== 11 ? "товар" : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? "товара" : "товаров"}`;

/** Сколько денег лежит в этих товарах по себестоимости; один товар считается один раз. */
function frozen(tasks: SellerTask[]): number {
  const byNm = new Map<string, number>();
  for (const t of tasks) {
    const v = t.evidence.frozen_rub;
    if (t.nmId && typeof v === "number" && t.evidence.frozen_basis === "cost") byNm.set(t.nmId, Math.max(byNm.get(t.nmId) ?? 0, v));
  }
  return [...byNm.values()].reduce((a, b) => a + b, 0);
}

function group(id: string, title: string, problem: string, action: string, tasks: SellerTask[]): TaskGroupEntry {
  const level = tasks.reduce<TaskSeverity>((best, t) => (RANK[t.severity] < RANK[best] ? t.severity : best), "opportunity");
  const money = frozen(tasks);
  return { kind: "group", id, title, problem: money > 0 ? `${problem} В этих товарах заморожено около ${rub(money)} по себестоимости.` : problem, action, level, products: new Set(tasks.map((t) => t.nmId ?? t.id)).size, tasks };
}

export function groupTitle(entry: TaskGroupEntry): string {
  return `${entry.title}: ${goods(entry.products)}`;
}

export function buildTaskFeed<A extends FeedAi>(tasks: SellerTask[], ai: A[], options: { grouped: boolean }): Array<FeedEntry<A>> {
  const plans = ai.map((item) => ({ kind: "plan" as const, item, level: aiLevel(item.severity), inside: [] as SellerTask[] })).sort((a, b) => RANK[a.level] - RANK[b.level]);
  if (!options.grouped) return [...plans, ...tasks.map((task) => ({ kind: "task" as const, task }))].sort((a, b) => RANK[a.kind === "task" ? a.task.severity : a.level] - RANK[b.kind === "task" ? b.task.severity : b.level]);

  const byNm = new Map<string, (typeof plans)[number]>();
  for (const p of plans) if (p.item.nmId && p.item.finding?.strategy && !byNm.has(p.item.nmId)) byNm.set(p.item.nmId, p);
  const free: SellerTask[] = [];
  for (const task of tasks) {
    const plan = task.nmId ? byNm.get(task.nmId) : undefined;
    if (plan) plan.inside.push(task);
    else free.push(task);
  }

  // Товар без продаж — одна беда со всеми его спутниками (излишек, слабая карточка): он попадает только в эту строку.
  const dead = new Set(free.filter((t) => t.type === "TASK_NO_SALES" && t.severity !== "critical").map((t) => t.nmId));
  const deadTasks = free.filter((t) => t.nmId && dead.has(t.nmId) && t.severity !== "critical");
  const groups: TaskGroupEntry[] = [];
  const taken = new Set<string>();
  if (dead.size >= GROUP_FROM) {
    groups.push(group("dead", "Не продаются", "За два месяца ни одного заказа.", "Решите по каждому: оживить карточкой и пробной рекламой или не пополнять.", deadTasks));
    deadTasks.forEach((t) => taken.add(t.id));
  }
  for (const kind of KINDS) {
    const own = free.filter((t) => !taken.has(t.id) && t.severity !== "critical" && kind.types.includes(t.type));
    if (own.length < GROUP_FROM) continue;
    groups.push(group(kind.id, kind.title, kind.problem, kind.action, own));
    own.forEach((t) => taken.add(t.id));
  }
  const singles = free.filter((t) => !taken.has(t.id)).sort((a, b) => RANK[a.severity] - RANK[b.severity]);
  // Сначала то, что требует решения: планы и отдельные задачи, затем объединённые.
  const head: Array<FeedEntry<A>> = [...plans, ...singles.map((task) => ({ kind: "task" as const, task }))].sort((a, b) => RANK[a.kind === "task" ? a.task.severity : a.level] - RANK[b.kind === "task" ? b.task.severity : b.level] || (a.kind === "plan" ? -1 : 1) - (b.kind === "plan" ? -1 : 1));
  return [...head, ...groups.sort((a, b) => RANK[a.level] - RANK[b.level] || b.products - a.products)];
}

export const entryLevel = <A,>(e: FeedEntry<A>): TaskSeverity => (e.kind === "task" ? e.task.severity : e.level);
