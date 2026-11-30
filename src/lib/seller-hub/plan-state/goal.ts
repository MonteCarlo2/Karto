/** Цель плана: что именно должно измениться, с настоящими цифрами. Не повторяет заголовок. */
import type { Plan } from "./composer";
import type { PlanProduct } from "./from-snapshot";

const rub = (v: number) => `${Math.round(Math.abs(v)).toLocaleString("ru-RU")} ₽`;
const pcs = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} шт.`;

export function planGoal(plan: Plan, product: PlanProduct): string {
  const input = product.input;
  const m = plan.money;
  const orders = input.orders28 ?? 0;
  const before = input.ordersPrev28 ?? 0;
  const supply = plan.candidates.find((c) => c.id === "supply");
  if (plan.losing && m) return `Уменьшить убыток: сейчас ${rub(m.profit)} на каждой продаже, без убытка выходит цена около ${rub(m.breakEven)}`;
  if (supply) return `Не остаться без товара: на остатке ${pcs(input.stock ?? 0)}, поставку пора заказывать`;
  if (plan.candidates.some((c) => c.id === "ad_pause")) return `Перестать тратить впустую: реклама взяла ${rub(input.adSpend)} за 7 дней`;
  if (orders === 0) return `Получить первые заказы: за 28 дней ни одного, на остатке ${pcs(input.stock ?? 0)}`;
  if (orders < before) return `Вернуть заказы: за 28 дней было ${before}, стало ${orders}`;
  if (input.contentScore != null) return `Усилить карточку: сейчас ${input.contentScore} из 100`;
  return `Сохранить продажи: за 28 дней заказов ${orders}`;
}
