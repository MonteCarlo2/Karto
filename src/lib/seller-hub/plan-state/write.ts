/**
 * Текст плана: автор-ИИ называет возможные причины и выбирает действия, второй ИИ ищет только то, из-за чего план нельзя
 * показывать. План с неснятым запретом клиенту не показывается. Деньги, цены, дни и шаги считает программа (composer).
 */
import { extractJson } from "@/lib/seller-hub/llm";
import { checkText, frame, schedule, type ActionId, type Choice, type Plan, type Schedule } from "./composer";
import type { PlanProduct } from "./from-snapshot";

export const PLAN_VERSION = "p2";
export const PLAN_AUTHOR_MODEL = process.env.SELLER_HUB_PLAN_AUTHOR || "openai/gpt-6.1-terra";
export const PLAN_CHECKER_MODEL = process.env.SELLER_HUB_PLAN_CHECKER || "anthropic/claude-sonnet-5.5";

const PLAYBOOK = `Как рассуждает сильный менеджер:
- broken показывает, где ломается воронка: opens (реже открывают: поиск, главное фото, реклама), cart (реже кладут в корзину: цена, фото, описание, плохие отзывы), order (не доходят до заказа: цена, срок доставки). Причины должны соответствовать этому месту.
- Сначала то, что мешает купить, потом приводим людей.
- За убыточный товар не борются: убирают убыток.
- Заказ из рекламы дороже прибыли с продажи не нужен.
- Качество фото и текста определяют photo_quality_score и text_quality_score: от 58 они хорошие, тогда не называй фото, название или описание причиной. card_fill_score — это только заполненность полей, а не качество карточки.
- Про общий спад по магазину говори, только если о нём сказано в notes.`;

export const AUTHOR_SYSTEM = `Ты опытный менеджер по продажам на Wildberries. Программа уже посчитала деньги и список возможных действий с конкретными ценами. Тебе нужно:
1. Назвать 1–3 самые вероятные причины проблемы простыми словами, как предположения («возможно…», «похоже…»), строго по фактам.
Не называй причиной падения вопросы без ответа или отсутствие видео, если broken этого не показывает. Не придумывай, что покупателям что-то непонятно: причина должна следовать из фактов. Если broken пуст и проблема только в деньгах или остатке, назови именно это.
Если в broken есть order, одна из причин обязана быть про то, что из корзины реже доходят до заказа (предположение о цене или сроке доставки). Это нужно и тогда, когда товар убыточный. Но если в этом плане цена растёт, не называй цену причиной: говори о сроке доставки, фото или отзывах.
2. Выбрать из candidates действия, которые вместе решают проблему. Каждое действие должно отвечать на названную причину. Не называй причину, на которую в плане нет действия. Не меняй всё сразу без нужды.
Правила:
- Пиши коротко и обычными словами. Никаких цифр: их покажет программа.
- Не пиши «неизвестно» и «не знаем», не обсуждай габариты, упаковку и свойства товара, не пересказывай вопросы покупателей.
- Не обещай роста продаж.
${PLAYBOOK}
Ответ только JSON: {"title":"до 60 знаков","causes":["…"],"actions":[{"id":"из candidates"}]}`;

export const CHECKER_SYSTEM = `Ты директор по продажам на Wildberries и проверяешь готовый план перед показом продавцу. Деньги настоящие.
Раздели находки на две части.
blockers — только то, из-за чего план показывать НЕЛЬЗЯ:
1) названная причина прямо противоречит фактам или выдумана;
2) действие навредит деньгам продавца (например, скидка на убыточный товар, реклама туда, где не покупают);
3) два шага плана противоречат друг другу;
4) в тексте обещано то, чего в плане нет.
advice — всё остальное: что можно было бы добавить или сделать иначе.
Строки с «>» в начале — пояснения программы, а не обещанные шаги.
Не считай блокером: пробную рекламу с пределом расхода для товара без продаж (это правило программы), то, что задано программой (шаг цены 5% и суммарно 10%, срок не длиннее 14 дней, дни шагов, формулировки действий и пометок), малое число заказов, отсутствие действия, которого нет в available_actions, предположения со словами «возможно» и «похоже», если они не противоречат фактам, и шаги «проверить».
${PLAYBOOK}
Не считай блокером и то, что убыточному товару поднимают цену при падающих заказах: это правило программы, риск оговорён в пометке.
Не больше трёх пунктов в каждом списке, каждый одним коротким предложением.
Ответ только JSON: {"blockers":["…"],"advice":["…"]}`;

export type PlanAsk = (system: string, user: string, model: string) => Promise<{ text: string; costUsd: number }>;

export type WrittenPlan = {
  title: string;
  causes: string[];
  skeleton: Plan;
  schedule: Schedule;
  /** Неснятые запреты проверяющего: такой план не показывается. */
  blockers: string[];
  advice: string[];
  costUsd: number;
  calls: number;
};

type Answer = { title?: unknown; causes?: unknown; actions?: Array<{ id?: unknown }> };

export async function writePlan(product: PlanProduct, skeleton: Plan, ask: PlanAsk, render: (title: string, causes: string[], s: Schedule) => string): Promise<WrittenPlan> {
  const payload = JSON.stringify({
    facts: { ...product.facts, broken: skeleton.broken, money_per_sale: skeleton.money },
    candidates: skeleton.candidates.map((x) => ({ id: x.id, what: x.label, detail: x.detail, always_in_plan: Boolean(x.required) })),
    notes: skeleton.notes,
  });
  const ids = new Set<string>(skeleton.candidates.map((x) => x.id));
  let feedback = "";
  let costUsd = 0;
  let calls = 0;
  let last: WrittenPlan | null = null;
  let checked = 0;
  for (let attempt = 1; attempt <= 3 && checked < 2; attempt += 1) {
    const first = await ask(AUTHOR_SYSTEM, payload + feedback, PLAN_AUTHOR_MODEL);
    costUsd += first.costUsd;
    calls += 1;
    const answer = extractJson(first.text) as Answer | null;
    const causes = Array.isArray(answer?.causes) ? answer.causes.filter((x): x is string => typeof x === "string" && x.trim() !== "") : [];
    const title = typeof answer?.title === "string" ? answer.title.trim().slice(0, 60) : "";
    const actions = Array.isArray(answer?.actions) ? answer.actions : [];
    const errors = !title || causes.length === 0 ? ["нужен JSON с title, causes и actions"] : checkText([title, ...causes]);
    for (const a of actions) if (!ids.has(String(a.id))) errors.push(`действия «${String(a.id)}» нет в списке`);
    if (errors.length > 0) {
      feedback = `\n\nОтвет не прошёл проверку: ${errors.slice(0, 5).join("; ")}. Верни исправленный JSON.`;
      continue;
    }
    const chosen: Choice[] = actions.map((a) => ({ id: String(a.id) as ActionId, why: "" }));
    const plan = schedule(skeleton, chosen);
    const question = JSON.stringify({ facts: { ...product.facts, broken: skeleton.broken, money_per_sale: skeleton.money }, available_actions: skeleton.candidates.map((x) => x.label), plan: render(title, causes, plan) });
    let verdict: { blockers?: unknown; advice?: unknown } | null = null;
    // Нечитаемый ответ проверяющего спрашиваем ещё раз: из-за сбоя формата план не должен пропадать.
    for (let tries = 0; tries < 2 && !Array.isArray(verdict?.blockers); tries += 1) {
      const second = await ask(CHECKER_SYSTEM, question, PLAN_CHECKER_MODEL);
      costUsd += second.costUsd;
      calls += 1;
      verdict = extractJson(second.text) as { blockers?: unknown; advice?: unknown } | null;
    }
    checked += 1;
    const strings = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : []);
    // Нечитаемый ответ проверяющего — это не «всё хорошо».
    const blockers = verdict && Array.isArray(verdict.blockers) ? strings(verdict.blockers) : ["проверяющий не ответил"];
    last = { title, causes, skeleton, schedule: plan, blockers, advice: strings(verdict?.advice), costUsd, calls };
    if (blockers.length === 0) break;
    feedback = `\n\nПроверяющий запретил этот план: ${blockers.join("; ")}. Исправь причины и выбор действий и верни полный JSON.`;
  }
  if (last) return { ...last, costUsd, calls };
  return { title: "План не составлен", causes: [], skeleton, schedule: schedule(skeleton, []), blockers: ["автор не дал годного ответа"], advice: [], costUsd, calls };
}

export { frame };
