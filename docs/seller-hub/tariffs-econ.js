// Одна модель расчёта: те же числа идут в таблицы страницы и в калькулятор.
const USD = 95;
const FEE = (0.028 + 0.01) * 1.22; // ЮKassa: 2,8% + 1% за чек, плюс НДС 22% на комиссию
const TAX = 0.06;
const COST = { msg: 1.0, plan: 1.4, reply: 0.2, card: 0.5 };
const CREDIT_MAX = 19 / 100; // самый дорогой расход кредита после правки цены видео
const CREDIT_TYP = 0.13;
const TIERS = [
  { id: "agent", price: 1490, sku: 100, msg: 300, plan: 60, reply: 500, cr: 1500, infra: 40 },
  { id: "plus", price: 2990, sku: 300, msg: 600, plan: 150, reply: 1500, cr: 3000, infra: 80 },
  { id: "pro", price: 4990, sku: 1000, msg: 1000, plan: 300, reply: 3000, cr: 5000, infra: 150 },
];
const cost = (t, share, crCost) => t.msg * share * COST.msg + t.plan * share * COST.plan + t.reply * share * COST.reply + t.cr * share * crCost + t.sku * (share === 1 ? 1 : 0.5) * COST.card + t.infra + t.price * (FEE + TAX);
for (const t of TIERS) {
  const max = cost(t, 1, CREDIT_MAX);
  const typ = cost(t, 0.35, CREDIT_TYP);
  console.log(t.id, "max", Math.round(max), Math.round((1 - max / t.price) * 100) + "%", "typ", Math.round(typ), Math.round((1 - typ / t.price) * 100) + "%");
  const year = Math.round((t.price * 0.8) / 10) * 10;
  console.log("  year/mo", year, "max%", Math.round((1 - (max - t.price * (FEE + TAX) + year * (FEE + TAX)) / year) * 100), "typ%", Math.round((1 - (typ - t.price * (FEE + TAX) + year * (FEE + TAX)) / year) * 100));
}
console.log("fee", (FEE * 100).toFixed(2));
const fixed = 810 + 20 * USD + 25 * USD;
console.log("fixed", fixed);
const free = 20;
for (const n of [20, 50, 100, 300]) {
  const mix = [0.6, 0.3, 0.1];
  const rev = TIERS.reduce((s, t, i) => s + n * mix[i] * t.price, 0);
  const server = n > 30 ? Math.ceil(n / 100) * 2500 : 0;
  for (const [label, share, cr] of [["typ", 0.35, CREDIT_TYP], ["max", 1, CREDIT_MAX]]) {
    const v = TIERS.reduce((s, t, i) => s + n * mix[i] * cost(t, share, cr), 0);
    console.log(n, label, "rev", Math.round(rev), "var", Math.round(v), "net", Math.round(rev - v - n * 3 * free - fixed - server), "server", server);
  }
}
