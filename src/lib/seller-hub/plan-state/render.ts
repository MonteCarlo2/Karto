/** План обычным текстом: его читает проверяющий ИИ, и из него же собирается файл на оценку владельцу. */
import type { Plan, Schedule } from "./composer";
import type { PlanProduct } from "./from-snapshot";

const rub = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`;
const WHO = { program: "программа, после вашего «да»", draft: "программа готовит, вы отправляете", user: "вы" };

export function renderPlanText(product: PlanProduct, f: Plan, title: string, causes: string[], s: Schedule): string {
  const input = product.input;
  let out = `\n**${title}**\n\n`;
  out += `Заказы за 28 дней: ${input.orders28 ?? "—"} (было ${input.ordersPrev28 ?? "—"}). Открытия: ${input.opens28 ?? "—"}. Остаток: ${input.stock ?? "—"} шт. Цена: ${input.priceBuyer == null ? "—" : rub(input.priceBuyer)}.\n\n`;
  const m = f.money;
  if (m) out += `На одну продажу по нынешней цене (расходы за последние ${m.days} дней, продаж: ${m.sales}): перечислят ${rub(m.payout)}, логистика и хранение ${rub(m.spent)}, себестоимость ${rub(m.cost)}, итог **${m.profit < 0 ? "убыток " + rub(-m.profit) : "прибыль " + rub(m.profit)}**.\n\n`;
  out += `Возможные причины:\n${causes.map((x) => `- ${x}`).join("\n")}\n\n`;
  for (const note of f.notes) out += `> ${note}\n\n`;
  out += `Срок плана: ${s.durationDays} дн.\n\n| День | Кто | Что | Зачем |\n|---|---|---|---|\n`;
  const rows = [...s.checks.map((c) => ({ day: c.day, line: `| ${c.day} | программа проверяет | ${c.text} | |` })), ...s.steps.map((x) => ({ day: x.day, line: `| ${x.day} | ${WHO[x.who]} | ${x.text} | ${x.why} |` }))].sort((a, b) => a.day - b.day);
  return out + rows.map((r) => r.line).join("\n") + "\n";
}
