import { firstPriceStep, FRESH_MIN_SALES, freshExpenses, expensesOf, PRICE_STEP_UP } from "../fresh-expenses";
import { chanceAtMost } from "./engine";

/**
 * Каркас плана (прототип). Всё, где нельзя ошибиться, решает программа: можно ли вообще составлять план, где ломается
 * воронка, какие действия доступны, конкретные цены, дни, проверки и запасные ходы. ИИ только объясняет возможные причины
 * и выбирает из доступного. Таблица «ситуация → действия»: docs/seller-hub/plan-playbook.md.
 */

export type MoneyRow = { N?: number; S?: number; Pay?: number; L?: number; A?: number };
export type Promo = { id: string; name: string; planPrice: number; inAction: boolean };

export type ComposeInput = {
  priceBuyer: number | null;
  cost: number | null;
  /** Отчёт о реализации по окнам: берём самое свежее окно, где продаж уже достаточно. */
  periods: Array<{ days: number; row: MoneyRow | null | undefined }>;
  /** Платное хранение на одну продажу (из отдельного отчёта WB). */
  storagePerSale?: number | null;
  /** Из задачи о запасе: сколько привезти и на сколько дней хватит остатка. */
  replenishUnits?: number | null;
  coverDays?: number | null;
  stock: number | null;
  /** Товар лежит на складе продавца, а не на складах WB. */
  sellerWarehouse?: boolean;
  orders28: number | null;
  ordersPrev28: number | null;
  opens28: number | null;
  opensPrev28?: number | null;
  /** Из открытий в корзину и из корзины в заказ, %. */
  cartPct?: number | null;
  cartPctPrev?: number | null;
  orderPct?: number | null;
  orderPctPrev?: number | null;
  /** Средняя цена заказа за 28 дней и за предыдущие. */
  avgPrice?: number | null;
  avgPricePrev?: number | null;
  /** Во сколько раз изменились заказы остальных товаров магазина. */
  storeRatio?: number | null;
  /** Свежие плохие отзывы. */
  negatives?: number;
  questions: number;
  contentScore: number | null;
  photos: number;
  hasVideo: boolean;
  /** Реклама за последние 7 дней. */
  adSpend: number;
  adOrders: number;
  promos: Promo[];
  /** Оценки фото и текста из раздела карточек; null — разбора ещё нет. */
  photoScore?: number | null;
  textScore?: number | null;
  /** Другие варианты того же товара («3 шт.», «10 шт.»): фото и тексты меняют во всех сразу. */
  siblings?: string[];
  /** Пустые поля, значения которых написаны в названии. */
  knownFields?: Array<{ charcId: number; name: string; value: string | number }>;
  /** Что владелец запретил трогать. */
  forbid?: Array<"prices" | "ads" | "cards">;
  /** Пределы цены из настроек: запас над безубыточной (доля), своя нижняя цена, наибольший шаг (%), нижняя маржа (%). */
  floorCushion?: number;
  minPrice?: number | null;
  maxStepPct?: number | null;
  minMarginPct?: number;
};

export const RULES = {
  /** Меньше стольких продаж в окне — расходы на продажу случайны, берём окно длиннее. */
  minSales: FRESH_MIN_SALES,
  /** Рост расходов на продажу против 90 дней, о котором надо сказать. */
  costRise: 0.15,
  priceStepUp: PRICE_STEP_UP,
  priceStepDown: 0.03,
  /** Ниже безубыточной с этим запасом цену не опускаем: тот же предел, что у кнопки на сайте. */
  floorCushion: 0.05,
  /** Вернуть прежнюю цену можно не дальше этой доли от нынешней. */
  maxPriceBack: 0.1,
  /** Сколько заказов должно успеть пройти, чтобы увидеть реакцию на новую цену: от этого зависит пауза между шагами. */
  ordersToSeeEffect: 5,
  maxPause: 7,
  /** Два ценовых шага в одном плане, только если пауза не длиннее этой: иначе второй шаг идёт следующим планом. */
  twoStepPause: 4,
  contentDays: 7,
  shortDays: 3,
  /** Обычный предел срока плана. */
  maxDays: 14,
  minOpens: 100,
  /** Меньше стольких корзин в периоде — долю «корзина → заказ» не сравниваем. */
  minCarts: 10,
  /** Этап воронки просел на эту долю. */
  stageDrop: 0.2,
  /** Запаса меньше: растягиваем его ценой и пополняем. */
  criticalStockDays: 14,
  /** Запаса меньше: цену не снижаем и спрос не разгоняем. */
  lowStockDays: 30,
  surplusDays: 120,
  /** Продажа забирает деньги и без себестоимости, а до безубыточной цены дальше этой доли: шаг 5% ничего не меняет. */
  hopelessGap: 0.2,
  /** Ценовой шаг вниз не должен забирать большую долю прибыли с продажи. */
  maxProfitCut: 0.15,
  /** Меньше стольких заказов за 28 дней: по заказам вывод не сделать, смотрим открытия и корзины. */
  fewOrders: 8,
  dropChance: 0.1,
  dropShare: 0.35,
  goodContentScore: 70,
  /** Ниже этого фото или текст по разбору раздела карточек считаются слабыми. */
  goodCard: 58,
  /** Ниже этой заполненности просим дозаполнить поля руками. */
  poorFill: 50,
  /** Меньший расход рекламы ещё ничего не значит. */
  adSpendMin: 100,
  /** Столько потрачено и ни одного заказа — деньги уходят впустую. */
  adSpendWaste: 300,
  /** Пробная реклама товара, который ещё не продавался: предел расхода и насколько цена должна быть выше себестоимости. */
  deadAdCap: 300,
  deadAdMarkup: 2,
  /** В акцию входим, только если цена акции выше безубыточной с этим запасом. */
  promoMargin: 1.05,
};

export type Money = { days: number; sales: number; payout: number; spent: number; cost: number; profit: number; breakEven: number; spentBefore: number | null };

/** Самые свежие расходы, которым можно верить; тот же расчёт, что в задачах. Маржа считается от нынешней цены. */
export function money(input: Pick<ComposeInput, "periods" | "cost" | "priceBuyer" | "storagePerSale">): Money | null {
  if (input.cost == null) return null;
  const f = freshExpenses(input.periods);
  if (!f) return null;
  const longest = [...input.periods].sort((x, y) => x.days - y.days).at(-1)!;
  const long = expensesOf(longest.row, longest.days);
  const storage = input.storagePerSale ?? 0;
  const spent = f.logistics + f.acceptance + storage;
  const longSpent = long ? long.logistics + long.acceptance + storage : null;
  const rose = longSpent != null && f.days !== longest.days && spent > longSpent * (1 + RULES.costRise);
  const payout = input.priceBuyer != null ? input.priceBuyer * f.share : f.payout;
  return {
    days: f.days, sales: f.sales, payout: Math.round(payout), spent: Math.round(spent), cost: input.cost,
    profit: Math.round(payout - spent - input.cost), breakEven: Math.ceil((spent + input.cost) / f.share),
    spentBefore: rose ? Math.round(longSpent!) : null,
  };
}

/** Где ломается воронка. */
export type Stage = "opens" | "cart" | "order";

export function stages(input: ComposeInput): Stage[] {
  const fell = (now: number | null | undefined, was: number | null | undefined) => now != null && was != null && was > 0 && now <= was * (1 - RULES.stageDrop);
  const carts = (opens: number | null | undefined, pct: number | null | undefined) => ((opens ?? 0) * (pct ?? 0)) / 100;
  const out: Stage[] = [];
  if ((input.opensPrev28 ?? 0) >= RULES.minOpens && fell(input.opens28, input.opensPrev28)) out.push("opens");
  if ((input.opens28 ?? 0) >= RULES.minOpens && (input.opensPrev28 ?? 0) >= RULES.minOpens && fell(input.cartPct, input.cartPctPrev)) out.push("cart");
  if ((input.opens28 ?? 0) >= RULES.minOpens && carts(input.opens28, input.cartPct) >= RULES.minCarts && carts(input.opensPrev28, input.cartPctPrev) >= RULES.minCarts && fell(input.orderPct, input.orderPctPrev)) out.push("order");
  return out;
}

export type ActionId =
  | "price_up" | "price_down" | "price_back" | "promo_join" | "promo_exit" | "ad_test" | "ad_up" | "ad_pause" | "supply" | "sellout"
  | "warehouses" | "visibility" | "fill_fields" | "characteristics" | "title" | "description" | "photos" | "main_photo" | "reply_questions" | "reply_reviews";
/** required — действие входит в план независимо от выбора ИИ. */
export type Candidate = { id: ActionId; who: "program" | "user" | "draft"; label: string; days: number; detail: string; required?: boolean };

export type Plan = {
  kind: "plan"; money: Money | null; candidates: Candidate[]; prices: number[]; notes: string[]; losing: boolean;
  /** Сколько дней смотреть после изменения цены. */
  pause: number; priceNow: number | null;
  /** Заказов слишком мало, чтобы судить по ним. */
  fewOrders: boolean;
  broken: Stage[];
};
export type Frame = { kind: "need_cost"; text: string } | { kind: "observe"; text: string } | Plan;

const rub = (v: number) => `${Math.round(v).toLocaleString("ru-RU")} ₽`;
export const plural = (n: number, one: string, few: string, many: string) => {
  const d = n % 10;
  const h = n % 100;
  return d === 1 && h !== 11 ? one : d >= 2 && d <= 4 && (h < 12 || h > 14) ? few : many;
};
const daysWord = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;
const pct = (v: number) => `${v.toLocaleString("ru-RU", { maximumFractionDigits: 1 })}%`;

export function pauseDays(orders28: number): number {
  const perDay = orders28 / 28;
  if (!(perDay > 0)) return RULES.maxPause;
  return Math.min(RULES.maxPause, Math.max(1, Math.ceil(RULES.ordersToSeeEffect / perDay)));
}

export function frame(input: ComposeInput): Frame {
  if (input.cost == null) {
    return { kind: "need_cost", text: "Впишите себестоимость этого товара. Без неё мы не знаем, зарабатываете вы на нём или теряете, поэтому не советуем ни цену, ни рекламу." };
  }
  const m = money(input);
  const price = input.priceBuyer;
  const candidates: Candidate[] = [];
  const add = (id: ActionId, who: Candidate["who"], label: string, days: number, detail: string, required = false) => candidates.push({ id, who, label, days, detail, required });
  const notes: string[] = [];
  let prices: number[] = [];
  const orders = input.orders28 ?? 0;
  const before = input.ordersPrev28 ?? 0;
  const stock = input.stock ?? 0;
  const stockDays = input.coverDays != null ? Math.round(input.coverDays) : orders > 0 ? Math.round(stock / (orders / 28)) : null;
  const low = stock > 0 && stockDays != null && stockDays <= RULES.lowStockDays;
  const critical = stock > 0 && stockDays != null && stockDays <= RULES.criticalStockDays;
  const losing = m != null && m.profit < 0;
  const profitable = m != null && m.profit > 0;
  const noSales = orders === 0 && stock > 0;
  const surplus = noSales || (stockDays != null && stockDays > RULES.surplusDays);
  const broken = stages(input);
  // Колебания в несколько заказов не повод что-то менять.
  const dropped = before > 0 && orders <= before * (1 - RULES.dropShare) && chanceAtMost(orders, before, before) <= RULES.dropChance;
  // Кладут в корзину и перестали заказывать: это видно раньше, чем по числу заказов.
  const stuckInCart = broken.includes("order") && ((input.opens28 ?? 0) * (input.cartPct ?? 0)) / 100 >= 3 * RULES.minCarts;
  const season = dropped && input.storeRatio != null && input.storeRatio <= 1 - RULES.stageDrop && orders / before >= input.storeRatio * 0.8;
  const unseen = (input.opens28 ?? 0) < RULES.minOpens;
  const weak = input.contentScore != null && input.contentScore < RULES.goodContentScore;
  const cpo = input.adOrders > 0 ? input.adSpend / input.adOrders : null;
  const adMatters = input.adSpend >= RULES.adSpendMin;
  const adWaste = input.adSpend >= RULES.adSpendWaste && input.adOrders === 0;
  const adTooDear = adMatters && profitable && cpo != null && cpo > m!.profit;
  const adBad = adWaste || (adMatters && losing) || adTooDear;
  const lossPromo = m ? input.promos.find((p) => p.inAction && p.planPrice < m.breakEven) : undefined;
  const pause = pauseDays(orders);
  const problem = (dropped || noSales || stuckInCart) && !season;

  if (input.stock == null) return { kind: "observe", text: "Остаток не загрузился: не советуем ничего, пока не увидим его." };
  if (stock === 0) return { kind: "observe", text: "Товара нет в наличии: сначала поставка. Планы по цене и рекламе вернутся, когда он появится." };
  // План нужен там, где под угрозой деньги или продажи и одного действия мало. Мелочи остаются обычными задачами.
  const ateProfit = m?.spentBefore != null && m.profit < m.spent - m.spentBefore;
  const serious = losing || adBad || Boolean(lossPromo) || ateProfit || (critical && profitable) || ((dropped || stuckInCart) && !season);
  if (!serious) {
    return {
      kind: "observe",
      text: season
        ? "Заказы упали примерно так же, как по всему магазину: похоже на общий спад. Цену не режем, наблюдаем."
        : "Менять сейчас нечего: заказы в пределах обычных колебаний. Наблюдаем и вернёмся, если что-то изменится.",
    };
  }

  if (problem && broken.includes("opens")) notes.push(`Карточку стали открывать реже: ${input.opensPrev28} → ${input.opens28}.`);
  if (problem && broken.includes("cart")) notes.push(`Из открывших реже кладут в корзину: ${pct(input.cartPctPrev!)} → ${pct(input.cartPct!)}.`);
  if (problem && broken.includes("order")) notes.push(`Из корзины реже доходят до заказа: ${pct(input.orderPctPrev!)} → ${pct(input.orderPct!)}.`);
  if (season) notes.push("Заказы упали примерно так же, как по всему магазину: похоже на общий спад, поэтому цену ради заказов не снижаем.");
  if (!m) notes.push(`Продаж пока меньше ${RULES.minSales} за всё время отчёта: расходы на продажу посчитать не на чем, поэтому цену не трогаем.`);
  if (m?.spentBefore != null) notes.push(`Расходы на продажу выросли: было в среднем ${rub(m.spentBefore)}, сейчас ${rub(m.spent)}.`);
  if (stock > 0 && surplus) {
    notes.push(`Новые поставки пока не делайте: ${noSales ? `при нынешних продажах остаток ${stock} шт. не расходится` : `остатка ${stock} шт. хватит ${stockDays! > 365 ? "больше чем на год" : `примерно на ${daysWord(stockDays!)}`}`}.`);
  }
  if (low) {
    const need = input.replenishUnits != null && input.replenishUnits > 0 ? Math.round(input.replenishUnits) : null;
    add("supply", "user", need != null ? `Заказать поставку, около ${need} шт.` : "Заказать поставку", 2, `остатка ${stock} шт. хватит примерно на ${daysWord(stockDays!)}`, true);
    notes.push("Пока остаток мал, цену не снижаем и спрос не разгоняем: товар кончится раньше, чем придёт поставка.");
  }

  /** Можно ли звать больше покупателей: товар зарабатывает, его хватает, и причина не в самой покупке. */
  const mayPush = profitable && !low && !season && !broken.includes("cart") && !broken.includes("order");
  /** Можно ли удешевлять товар ради заказов. */
  const maySell = profitable && !low && !season;
  // Цену снижаем, когда мешает она: не кладут в корзину, не доходят до заказа или остаток лежит. Если просто реже открывают, дело не в ней.
  const priceIsSuspect = broken.includes("cart") || broken.includes("order") || ((noSales || dropped) && broken.length === 0 && !unseen);

  const mayPrice = !input.forbid?.includes("prices");
  const allowed = (percent: number) => [5, 3, 2, 1].find((x) => x <= Math.min(percent, input.maxStepPct ?? percent)) ?? 1;
  const stepUp = allowed(RULES.priceStepUp * 100) / 100;
  const stepDown = allowed(RULES.priceStepDown * 100) / 100;
  // Самая низкая цена, которую программа вправе предложить.
  let floor = m ? Math.ceil(m.breakEven * (1 + (input.floorCushion ?? RULES.floorCushion))) : 0;
  if (input.minPrice != null) floor = Math.max(floor, Math.ceil(input.minPrice));
  if (m && price != null && (input.minMarginPct ?? 0) > 0) {
    const share = m.payout / price - input.minMarginPct! / 100;
    floor = Math.max(floor, share > 0 ? Math.ceil((m.spent + m.cost) / share) : Number.MAX_SAFE_INTEGER);
  }
  // Цена вверх: либо каждая продажа в убыток, либо остаток надо растянуть до поставки. Тому, что не берут, цену не поднимаем.
  const hopeless = m != null && price != null && losing && m.payout < m.spent && m.breakEven > price * (1 + RULES.hopelessGap);
  if (hopeless && !noSales && mayPrice) {
    add("sellout", "user", `Решить: поставить цену не ниже ${rub(m!.breakEven)} или снять товар с продажи`, 2, `сейчас ${rub(price!)}, и каждая продажа забирает деньги даже без учёта себестоимости`, true);
  }
  if (mayPrice && m && price != null && !noSales && !hopeless && (losing || (critical && profitable))) {
    // Тот же первый шаг, что советует задача.
    const first = stepUp === RULES.priceStepUp ? firstPriceStep(price) : Math.round(price * (1 + stepUp));
    // Второй шаг нужен, только если после первого товар всё ещё в убытке.
    const second = Math.round(price * (1 + 2 * stepUp));
    prices = losing && pause <= RULES.twoStepPause && first < m.breakEven ? [first, second] : [first];
    add("price_up", "program",
      prices.length > 1 ? `Поднять цену: ${rub(price)} → ${rub(first)}, затем → ${rub(second)}` : `Поднять цену: ${rub(price)} → ${rub(first)}`,
      pause * prices.length, losing ? "уменьшает убыток на каждой продаже" : "растягивает остаток до поставки", true);
    if (losing) notes.push(m.breakEven > prices.at(-1)! ? `Каждая продажа сейчас в убыток. Этим планом убыток уменьшится, но не закроется: в ноль выходит цена около ${rub(m.breakEven)}.` : `Каждая продажа сейчас в убыток. В ноль выходит цена около ${rub(m.breakEven)}.`);
  }
  const cashLoss = losing && m!.payout < m!.spent;
  if (cashLoss) notes.push(`WB перечисляет за продажу ${rub(m!.payout)}, а логистика и хранение стоят ${rub(m!.spent)}: каждая продажа по этой цене забирает деньги ещё до себестоимости.`);
  if (losing && !noSales && !hopeless && (dropped || stuckInCart)) notes.push("Подорожание может ещё уменьшить число заказов, но на убыточном товаре это сокращает потери.");
  if (losing && noSales) {
    add("sellout", "user", "Решить судьбу остатка: вывезти со склада или распродать и не пополнять", 2, `по нынешней цене каждая продажа в убыток, в ноль выходит цена около ${rub(m!.breakEven)}, а товар и так не берут`, true);
  }

  if (mayPrice && m && price != null && maySell && problem) {
    const was = input.avgPricePrev ?? 0;
    const now = input.avgPrice ?? 0;
    const rose = was > 0 && now >= was * 1.05;
    const back = rose ? Math.max(floor, Math.ceil(price * Math.max(1 - RULES.maxPriceBack, was / now))) : null;
    if (back != null && back < price && (broken.includes("order") || broken.includes("cart"))) {
      prices = [back];
      add("price_back", "program", `Вернуть цену ближе к прежней: ${rub(price)} → ${rub(back)}`, Math.max(pause, RULES.shortDays), `заказы шли по более низкой цене; безубыточная ${rub(m.breakEven)}`);
    } else if (priceIsSuspect) {
      const first = Math.round(price * (1 - stepDown));
      const costs = (value: number) => (price - value) * (m.payout / price) <= m.profit * RULES.maxProfitCut;
      if (first >= floor && first < price && costs(first)) {
        const second = Math.max(floor, Math.round(price * (1 - 2 * stepDown)));
        prices = second < first && costs(second) && pause <= RULES.twoStepPause ? [first, second] : [first];
        add("price_down", "program", prices.length > 1 ? `Снизить цену: ${rub(price)} → ${rub(first)}, затем → ${rub(second)}` : `Снизить цену: ${rub(price)} → ${rub(first)}`, pause * prices.length, `безубыточная ${rub(m.breakEven)}`);
      }
    }
  }
  if (m && maySell && (problem || (weak && surplus))) {
    const promo = input.promos.find((p) => !p.inAction && p.planPrice >= m.breakEven * RULES.promoMargin && (price == null || p.planPrice < price));
    if (promo) add("promo_join", "program", `Войти в акцию «${promo.name}»: цена ${rub(promo.planPrice)}`, Math.max(pause, RULES.shortDays), `выше безубыточной ${rub(m.breakEven)}`);
  }
  if (problem && broken.includes("order")) for (const c of candidates) if (c.id === "price_back" || c.id === "price_down" || c.id === "promo_join") c.required = true;
  if (lossPromo) add("promo_exit", "program", `Выйти из акции «${lossPromo.name}»: по её цене ${rub(lossPromo.planPrice)} продажа в убыток`, RULES.shortDays, "скидка по акции снимется", true);

  if (adBad) {
    const spent = `за 7 дней потрачено ${rub(input.adSpend)}, заказов из рекламы ${input.adOrders}${cpo != null ? ` (по ${rub(cpo)} за заказ)` : ""}`;
    const why = losing ? "Каждая продажа и без рекламы в убыток" : adTooDear ? `Это дороже прибыли с продажи (${rub(m!.profit)})` : "Деньги уходят впустую";
    add("ad_pause", "program", "Поставить рекламу этого товара на паузу", RULES.shortDays, `${spent}. ${why}`, true);
    if (input.adOrders > 0) notes.push(`Вместе с рекламой уйдут и заказы, которые она давала (${input.adOrders} за 7 дней): они обходились дороже, чем приносили.`);
  } else if (mayPush && problem) {
    if (input.adSpend === 0 && m!.profit >= RULES.deadAdCap) {
      add("ad_test", "program", "Запустить тестовую рекламу", RULES.contentDays, `остановим, если потратит ${rub(m!.profit)} (прибыль с одной продажи) без единого заказа`, unseen);
    } else if (adMatters && cpo != null && cpo <= m!.profit) {
      add("ad_up", "user", "Поднять дневной бюджет рекламы", RULES.contentDays, `реклама окупается: заказ из неё стоит ${rub(cpo)} при прибыли ${rub(m!.profit)} с продажи`, broken.includes("opens"));
    }
  }

  // Товар ни разу не продавался и его почти не видят: одной карточки мало, нужны покупатели. Прибыль посчитать не на чем,
  // поэтому предел расхода небольшой и только там, где цена заметно выше себестоимости.
  if (!m && noSales && unseen && input.adSpend === 0 && price != null && price >= input.cost * RULES.deadAdMarkup) {
    add("ad_test", "program", "Запустить пробную рекламу", RULES.contentDays, `остановим, если потратит ${rub(RULES.deadAdCap)} без единого заказа`, true);
  }

  if (input.questions > 0) add("reply_questions", "draft", `Ответить на ${input.questions} ${plural(input.questions, "вопрос", "вопроса", "вопросов")} покупателей`, 2, "черновики готовит программа", true);
  const negatives = input.negatives ?? 0;
  if (negatives > 0 && problem) add("reply_reviews", "draft", `Ответить на свежие плохие отзывы (${negatives})`, 2, "их читают перед заказом");
  const own = input.sellerWarehouse === true;
  if (losing ? m!.spentBefore != null : ateProfit) {
    add("warehouses", "user", own ? "Проверить тариф доставки этого товара и склад, с которого вы отгружаете" : "Проверить склады и тариф доставки этого товара", 2, "доставка подорожала", true);
  } else if (problem && broken.includes("order")) {
    add("warehouses", "user", own ? "Проверить, за сколько дней вы отгружаете заказы" : "Проверить, на каких складах лежит товар", 2, own ? "товар лежит у вас, и долгая отгрузка удлиняет доставку" : "долгая доставка в крупные регионы мешает дойти до заказа", losing);
  }
  if (noSales && input.opens28 === 0) add("visibility", "user", "Проверить, находится ли товар на сайте по артикулу и не скрыт ли он", 1, "за 28 дней карточку не открыли ни разу", true);

  const missing = [input.photos < 6 ? `фото сейчас ${input.photos}` : "", input.hasVideo ? "" : "видео нет"].filter(Boolean).join(", ");
  // Убыток закрывается небольшим подорожанием, а в корзину кладут всё реже: фото стоят дёшево и помогают удержать спрос.
  if (losing && missing && broken.includes("cart") && price != null && m!.breakEven <= price * 1.15 && input.photoScore != null && input.photoScore < RULES.goodCard) add("photos", "user", "Добавить фото и видео (фото можно подготовить в «Потоке»)", RULES.contentDays, missing, true);
  // Фото и тексты трогаем только там, где раздел карточек сам считает их слабыми: иначе два раздела спорили бы друг с другом.
  const photoWeak = input.photoScore != null && input.photoScore < RULES.goodCard;
  const textWeak = input.textScore != null && input.textScore < RULES.goodCard;
  const family = input.siblings?.length ? `; сделайте то же в вариантах ${input.siblings.join(", ")}` : "";
  // Заполнить то, что прямо написано в названии, программа может сама: дёшево и без выдумок.
  if (input.knownFields?.length) {
    add("fill_fields", "program", `Заполнить пустые поля: ${input.knownFields.map((f) => `${f.name} — ${f.value}`).join(", ")}`, RULES.contentDays, "значения взяты из названия товара", true);
  }
  // В остальном вкладываться в карточку убыточного товара незачем: сначала убыток.
  if (!losing) {
    const seenLess = problem && (broken.includes("opens") || unseen);
    if (seenLess && textWeak) add("title", "user", "Обновить название в карточке", RULES.contentDays, `разбор названия и описания: ${input.textScore} из 100${family}`, unseen);
    if (seenLess && !input.knownFields?.length && input.contentScore != null && input.contentScore < RULES.poorFill) {
      add("characteristics", "user", "Дозаполнить поля карточки", RULES.contentDays, `карточка заполнена на ${input.contentScore} из 100`);
    }
    if (problem && broken.includes("cart") && textWeak) add("description", "user", "Обновить описание (черновик можно подготовить в «Мастерской»)", RULES.contentDays, `разбор названия и описания: ${input.textScore} из 100${family}`);
    if (problem && photoWeak && (broken.includes("opens") || broken.includes("cart"))) add("main_photo", "user", "Заменить главное фото (варианты можно подготовить в «Потоке»)", RULES.contentDays, `разбор фото: ${input.photoScore} из 100${family}`, broken.includes("opens"));
    const need = [input.photos < 6 ? `фото сейчас ${input.photos}` : "", input.hasVideo ? "" : "видео нет"].filter(Boolean).join(", ");
    if (need && problem && (photoWeak || (input.photoScore == null && input.photos < 3))) add("photos", "user", "Добавить фото и видео (фото можно подготовить в «Потоке»)", RULES.contentDays, need + family);
    if (problem && input.photoScore != null && !photoWeak && input.textScore != null && !textWeak) {
      notes.push(`Фото и тексты карточки по разбору в порядке (фото ${input.photoScore}, тексты ${input.textScore} из 100): их менять не нужно.`);
    }
  }
  const area = (id: ActionId) => (PRICE_LIKE.includes(id) || id === "promo_exit" ? "prices" : id.startsWith("ad_") ? "ads" : CARD.includes(id) ? "cards" : null);
  for (let i = candidates.length - 1; i >= 0; i -= 1) {
    const a = area(candidates[i]!.id);
    if (a && input.forbid?.includes(a)) candidates.splice(i, 1);
  }
  if (candidates.length === 0) {
    return { kind: "observe", text: losing ? "Каждая продажа в убыток, и менять цену не на чем: решите, пополнять ли этот товар." : "Подходящего действия сейчас нет. Наблюдаем и вернёмся, если что-то изменится." };
  }
  return { kind: "plan", money: m, candidates, prices, notes, losing, pause, priceNow: price, fewOrders: orders < RULES.fewOrders, broken };
}

export type Choice = { id: ActionId; why: string };
export type Step = { day: number; id: ActionId | "follow_up"; who: Candidate["who"]; text: string; why: string };
export type Schedule = { steps: Step[]; durationDays: number; checks: Array<{ day: number; text: string }> };

/** Объяснение по умолчанию: у каждого шага должно быть «зачем», даже если действие добавила программа. */
const WHY: Record<ActionId, string> = {
  price_up: "чтобы меньше терять и не распродать остаток раньше времени",
  price_down: "проверяем, мешает ли цена заказам",
  price_back: "проверяем, вернутся ли заказы по прежней цене",
  promo_join: "акция даёт показы без расходов на рекламу",
  promo_exit: "в этой акции каждая продажа в убыток",
  ad_test: "узнать, берут ли товар, когда его видят",
  ad_up: "вернуть покупателей там, где это окупается",
  ad_pause: "эти расходы сейчас не окупаются",
  supply: "чтобы товар не закончился",
  sellout: "чтобы не платить за хранение того, что не берут",
  warehouses: "срок доставки влияет на решение о заказе",
  reply_questions: "покупатели ждут ответа",
  reply_reviews: "ответ снимает часть сомнений у следующих покупателей",
  fill_fields: "по этим полям товар находят в фильтрах",
  characteristics: "по характеристикам товар находят в поиске и фильтрах",
  title: "по названию товар находят в поиске",
  description: "описание помогает решиться на заказ",
  photos: "покупатель выбирает по фото",
  main_photo: "с него начинается выбор",
  visibility: "если товар не виден, остальное не поможет",
};

/** Действия, меняющие цену для покупателя: в одном плане только одно из них. */
const PRICE_LIKE: ActionId[] = ["price_up", "price_down", "price_back", "promo_join"];
const CARD: ActionId[] = ["fill_fields", "characteristics", "title", "description", "photos", "main_photo"];
/** Чем лечится каждое место поломки, по убыванию предпочтения. */
const STAGE_ACTIONS: Record<Stage, ActionId[]> = {
  opens: ["fill_fields", "title", "main_photo", "characteristics", "ad_up", "ad_test"],
  cart: ["fill_fields", "photos", "main_photo", "price_back", "price_down", "promo_join", "description"],
  order: ["price_back", "price_down", "promo_join", "warehouses"],
};

export function schedule(f: Plan, chosen: Choice[]): Schedule {
  const known = (c: Choice) => f.candidates.some((x) => x.id === c.id);
  const pricedByChoice = chosen.some((x) => PRICE_LIKE.includes(x.id) && f.candidates.some((c) => c.id === x.id));
  const required = f.candidates.filter((c) => c.required && !chosen.some((x) => x.id === c.id) && !(pricedByChoice && PRICE_LIKE.includes(c.id))).map((c) => ({ id: c.id, why: "" }));
  const all: Choice[] = [];
  for (const c of [...required, ...chosen].filter(known)) {
    if (all.some((x) => x.id === c.id)) continue;
    if (PRICE_LIKE.includes(c.id) && all.some((x) => PRICE_LIKE.includes(x.id))) continue;
    all.push(c);
  }
  for (const stage of f.broken) {
    if (all.some((c) => STAGE_ACTIONS[stage].includes(c.id))) continue;
    const fix = STAGE_ACTIONS[stage].find((id) => f.candidates.some((c) => c.id === id) && !(PRICE_LIKE.includes(id) && all.some((x) => PRICE_LIKE.includes(x.id))));
    if (fix) all.push({ id: fix, why: "" });
  }
  if (all.length === 0 && f.candidates[0]) all.push({ id: f.candidates[0].id, why: "" });
  const has = (id: ActionId) => all.some((c) => c.id === id);
  // Паузу рекламы или выход из акции и новую цену в один день не делаем: иначе не понять, что подействовало.
  // Убыток останавливаем сразу. У прибыльного сначала то, что не стоит денег, и только потом цена: иначе не понять, что помогло.
  const before = has("ad_pause") || has("promo_exit") || all.some((c) => CARD.includes(c.id));
  const priceStart = !f.losing && before ? 1 + Math.min(f.pause, RULES.shortDays) : 1;
  // Сначала то, что мешает купить, потом приводим людей.
  const pushStart = all.some((c) => PRICE_LIKE.includes(c.id) || CARD.includes(c.id)) ? 1 + RULES.shortDays : 1;
  const steps: Step[] = [];
  const checks: Schedule["checks"] = [];
  const followUps: Step[] = [];
  let end = 0;
  const metric = f.fewOrders ? "открытия и добавления в корзину (заказов слишком мало для вывода)" : "заказы";

  for (const c of all) {
    const cand = f.candidates.find((x) => x.id === c.id)!;
    const why = c.why
      || (c.id === "price_up" ? (f.losing ? "чтобы меньше терять на каждой продаже" : "растянуть остаток до поставки") : "")
      || (c.id === "warehouses" && f.losing ? "найти, на чём сэкономить" : "")
      || (c.id === "sellout" && f.money && f.money.payout < f.money.spent ? "чтобы перестать терять деньги на каждой продаже" : "")
      || WHY[c.id];
    if ((c.id === "price_up" || c.id === "price_down" || c.id === "price_back") && f.priceNow != null) {
      const verb = c.id === "price_up" ? "Поднять цену" : c.id === "price_down" ? "Снизить цену" : "Вернуть цену ближе к прежней";
      let from = f.priceNow;
      f.prices.forEach((to, i) => {
        const day = priceStart + i * f.pause;
        const condition = i > 0 && c.id === "price_down" ? ", если заказы не выросли" : "";
        steps.push({ day, id: c.id, who: "program", text: `${verb}: ${rub(from)} → ${rub(to)}${condition}`, why: i === 0 ? why : "следующий шаг после того, как увидим реакцию" });
        checks.push({ day: day + f.pause, text: `${metric} за ${daysWord(f.pause)} после шага против ${daysWord(f.pause)} до него` });
        from = to;
      });
      const after = priceStart + f.prices.length * f.pause;
      end = Math.max(end, after);
      if (c.id !== "price_up") {
        followUps.push({ day: after, id: "follow_up", who: f.prices.length === 1 ? "program" : "user", text: `Если заказы не выросли: вернуть цену ${rub(f.priceNow)}`, why: "не терять деньги на каждой продаже без эффекта" });
      } else if (f.losing && f.money && f.money.breakEven > f.prices.at(-1)! && !has("sellout")) {
        followUps.push({ day: after, id: "follow_up", who: "user", text: `Решить по остатку: поднимать цену дальше (в ноль около ${rub(f.money.breakEven)}) или ${f.money.payout < f.money.spent ? "вывезти товар со склада" : "распродать"} и не пополнять`, why: "убыток стал меньше, но решение о товаре за вами" });
      }
      continue;
    }
    // Вход в акцию тоже меняет цену: он идёт по тем же правилам, что и ценовой шаг.
    const day = c.id === "promo_join" ? priceStart : c.id === "ad_test" || c.id === "ad_up" ? pushStart : 1;
    steps.push({ day, id: c.id, who: cand.who, text: `${cand.label}: ${cand.detail}`, why });
    end = Math.max(end, day + cand.days);
    if (c.id === "ad_test") followUps.push({ day: day + cand.days, id: "follow_up", who: "program", text: "Если реклама не дала ни одного заказа: остановить её", why: "не платить за показы, которые не покупают" });
    if (c.id === "ad_up") followUps.push({ day: day + cand.days, id: "follow_up", who: "user", text: "Если заказ из рекламы стал дороже прибыли с продажи: вернуть прежний бюджет", why: "реклама должна окупаться" });
  }
  steps.push(...followUps);
  steps.sort((a, b) => a.day - b.day);
  // Последний день плана — день итога: срок и таблица всегда сходятся.
  const durationDays = steps.length ? Math.max(end, ...steps.map((s) => s.day)) : 0;
  const salesMatter = all.some((c) => !["supply", "sellout", "warehouses", "visibility", "reply_questions", "reply_reviews"].includes(c.id));
  if (steps.length && !checks.some((c) => c.day === durationDays)) {
    const total = f.fewOrders ? metric : "заказы, открытия и добавления в корзину";
    checks.push({ day: durationDays, text: salesMatter ? `итог: ${total} против такого же срока до плана` : "итог: проверим, что шаги выполнены (продажи за такой срок ещё не покажут разницы)" });
  }
  checks.sort((a, b) => a.day - b.day);
  return { steps, durationDays, checks };
}

/** Слова и обороты, которых в тексте для клиента быть не должно. */
export const BANNED = /неизвестн|не знаем|габарит|объ[её]м упаков|размер упаков|дренаж/i;

/** Излишек на складе — следствие слабых продаж, а не их причина. */
const EXCESS_AS_CAUSE = /(избыточ|излишк|затовар)[^.]*(запас|остат)|(запас|остат)[^.]*(избыточ|излиш)|затоварен/iu;

export function checkText(texts: string[]): string[] {
  const errors: string[] = [];
  for (const t of texts) {
    if (/\d/.test(t.replace(/\d+\s?(л|шт)(?![а-я])/gi, ""))) errors.push(`цифры в объяснении писать нельзя: «${t.slice(0, 60)}»`);
    if (BANNED.test(t)) errors.push(`запрещённый оборот: «${t.slice(0, 60)}»`);
    if (EXCESS_AS_CAUSE.test(t)) errors.push(`лишний запас не объясняет, почему стали меньше заказывать: «${t.slice(0, 60)}»`);
  }
  return errors;
}
