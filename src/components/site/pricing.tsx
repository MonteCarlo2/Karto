"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight, ChevronDown, Calculator, CalendarRange, Gauge, Layers, MessageSquareReply, MousePointerClick, Palette, Plug, Repeat2, Send, Undo2, WalletCards, type LucideIcon,
} from "lucide-react";
import { EASE, Reveal, useCalm } from "./shared";
import { Accordion } from "./accordion";
import { AskButton } from "./ask";
import { PLAN_FAQ } from "./faq-data";
import { BRAND_LOGO_TRIES, PLANS as REAL, type PlanId, type TariffPlan } from "@/lib/seller-hub/tariffs/plans";
import { createBrowserClient } from "@/lib/supabase/client";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import { billingBuyPath, showPlusTrial, trialReasonText, type BuyIntent } from "@/lib/seller-hub/tariffs/buy-intent";
import { deviceId } from "@/lib/seller-hub/tariffs/billing-device";
import { TRIAL_DAYS, TRIAL_PRICE_RUB, type TrialAvailability } from "@/lib/seller-hub/tariffs/checkout";
import p from "./pricing.module.css";

/* Тарифы: в карточке главное общими словами, полные условия с цифрами по кнопке «Все условия». Источник цифр: plans.ts. */

type Plan = {
  id: PlanId; name: string; tag: string; sub: string; month: number; year: number; cta: string;
  noteMonth: string; noteYear: string; cap: [string, string]; lead: string; features: [LucideIcon, string][];
};

const rub = (n: number) => `${n.toLocaleString("ru-RU").replace(/\u00a0/g, " ")} ₽`;

const PLANS: Plan[] = [
  {
    id: "start", name: "Старт", tag: "Знакомство", sub: "Подключите магазин и увидите, где он теряет и где может заработать.", month: REAL.start.priceRub, year: REAL.start.yearMonthRub, cta: "Начать бесплатно",
    noteMonth: "Без карты и без срока", noteYear: "Без карты и без срока", cap: ["до 50", "самых продающихся товаров"], lead: "Что входит",
    features: [
      [Plug, "Подключение магазина и обзор проблем"],
      [Layers, "Ежедневные задачи по товарам"],
      [Send, "Переписка с агентом каждый день"],
      [MessageSquareReply, "Ответы на отзывы после вашего «да»"],
      [Calculator, "Юнит-экономика без ограничений"],
    ],
  },
  {
    id: "plus", name: "Плюс", tag: "Агент ведёт магазин", sub: "Находит потери и упущенную прибыль каждый день. Вам остаётся нажать «да».", month: REAL.plus.priceRub, year: REAL.plus.yearMonthRub, cta: "Подключить Плюс",
    noteMonth: "Отмена в один клик", noteYear: `Оплата ${rub(REAL.plus.yearMonthRub * 12)} за год`, cap: ["до 150", "товаров под присмотром"], lead: "Всё из тарифа «Старт», а также",
    features: [
      [Gauge, "Агент без дневного предела"],
      [CalendarRange, "Планы по дням для всех товаров"],
      [Undo2, "Правки цены и рекламы с отменой"],
      [MessageSquareReply, "Ответы на отзывы в большом объёме"],
      [Send, "Уведомления и переписка в Telegram"],
      [Palette, "Мастерская: Поток, Креатив, SEO, бренд"],
    ],
  },
  {
    id: "pro", name: "Про", tag: "Для большого каталога", sub: "Когда товаров сотни, агент тянет большой каталог так же уверенно, как маленький.", month: REAL.pro.priceRub, year: REAL.pro.yearMonthRub, cta: "Подключить Про",
    noteMonth: "Отмена в один клик", noteYear: `Оплата ${rub(REAL.pro.yearMonthRub * 12)} за год`, cap: ["до 500", "товаров под присмотром"], lead: "Всё из тарифа «Плюс», а также",
    features: [
      [Layers, "Каталог более чем втрое больше"],
      [Gauge, "Запас агента в 2,5 раза больше"],
      [MessageSquareReply, "Втрое больше ответов на отзывы"],
      [WalletCards, "Вдвое больше кредитов на фото и видео"],
      [Palette, "Больше SEO-описаний и созданий бренда"],
    ],
  },
];

const fmt = (n: number) => n.toLocaleString("ru-RU").replace(/\u00a0/g, " ");
const plural = (n: number, a: string, b: string, c: string) => { const m = n % 100, d = n % 10; return m > 10 && m < 15 ? c : d === 1 ? a : d > 1 && d < 5 ? b : c; };

type Row = { k: string; v: string; d?: string };

/** Полные условия: те же числа, что в окне «Планы» продукта. d: чем лучше предыдущего тарифа. */
function conditions(x: TariffPlan): Row[] {
  const free = x.id === "start";
  const plus = x.id === "plus";
  return [
    { k: "Товаров у агента", v: `до ${fmt(x.products)}${free ? ", самые продающиеся" : ""}`, d: plus ? "в 3 раза больше" : x.id === "pro" ? "более чем в 3 раза больше" : undefined },
    { k: "Сообщения агенту", v: x.agentPerDay != null ? `${x.agentPerDay} в день` : `около ${fmt(x.agentPerMonth ?? 0)} в месяц`, d: plus ? "без дневного предела" : x.id === "pro" ? "в 2,5 раза больше" : undefined },
    { k: "Планы агента", v: x.planProducts != null ? `по ${x.planProducts} самым денежным товарам` : "по всем товарам тарифа", d: plus ? "по всем, а не по трём" : undefined },
    { k: "Ответы на отзывы и вопросы", v: `${fmt(x.replies)} в месяц`, d: plus ? "в 50 раз больше" : x.id === "pro" ? "в 3 раза больше" : undefined },
    { k: "Кредиты на фото и видео", v: x.creditsPerMonth != null ? `${fmt(x.creditsPerMonth)} каждый месяц` : `${fmt(x.creditsOnce ?? 0)} один раз`, d: x.id === "pro" ? "в 2 раза больше" : plus ? "каждый месяц, а не один раз" : undefined },
    { k: "SEO-описания", v: `${fmt(x.seoPerMonth)} в месяц${x.seoPerDay ? `, до ${x.seoPerDay} в день` : ""}`, d: plus ? "в 16 раз больше" : x.id === "pro" ? "в 3 раза больше" : undefined },
    { k: "Создание бренда", v: x.brandPerMonth != null ? `${x.brandPerMonth} ${plural(x.brandPerMonth, "создание", "создания", "созданий")} в месяц, названия и логотип (${BRAND_LOGO_TRIES} попытки)` : "не входит", d: x.id === "pro" ? "в 2 раза больше" : plus ? "новое" : undefined },
    { k: "Правки цены и рекламы кнопкой", v: x.buttonChangesPerMonth != null ? `${x.buttonChangesPerMonth} в месяц` : "без ограничений, с отменой", d: plus ? "вместо 5 в месяц" : undefined },
    { k: "Юнит-экономика", v: "без ограничений" },
    ...(free ? [] : [{ k: "Если запас закончился", v: "5 кредитов за сообщение агенту или ответ на отзыв" }, { k: "Когда обновляется запас", v: "в день оплаты, каждый месяц" }]),
  ];
}

function buyHref(intent: BuyIntent | null, signedIn: boolean) {
  if (!intent) return signedIn ? "/studio/seller-hub?entry=agent" : "/login";
  const path = billingBuyPath(intent);
  return signedIn ? path : "/login?redirect=" + encodeURIComponent(path);
}

const GUARANTEES: [LucideIcon, string, string][] = [
  [WalletCards, "Сумма и дата видны заранее", "До оплаты вы видите, сколько и когда спишется."],
  [MousePointerClick, "Отмена в один клик", "В кабинете, без звонков и писем."],
  [Undo2, "Вернём деньги в первые 3 дня", "Если после первого списания агент не подошёл."],
  [Repeat2, "Тариф можно сменить в любой момент", "Остаток оплаченного пересчитается в дни нового тарифа."],
];

const swap = (calm: boolean) => ({
  initial: calm ? false as const : { opacity: 0, y: 14 },
  animate: { opacity: 1, y: 0 },
  exit: { opacity: 0, y: -14 },
  transition: { duration: 0.32, ease: EASE },
});

export function Price({ standalone = false }: { standalone?: boolean }) {
  const Heading = standalone ? "h1" : "h2";
  const [year, setYear] = useState(false);
  const [open, setOpen] = useState(false);
  const calm = useCalm();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  const [offer, setOffer] = useState<{ userId: string; trial: TrialAvailability } | null>(null);
  const accountTrial = offer?.userId === userId ? offer?.trial : undefined;

  useEffect(() => {
    const { data } = createBrowserClient().auth.onAuthStateChange((_event, session) => {
      setUserId(session?.user.id ?? null);
      if (!session) setOffer(null);
    });
    return () => data.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!userId) return;
    let active = true;
    async function loadOffer(accountId: string) {
      try {
        const query = new URLSearchParams({ view: "offer", device: deviceId() });
        const response = await autoRepliesAuthorizedFetch("/api/seller-hub/billing?" + query, {
          expectedUserId: accountId, cache: "no-store", timeoutMs: 12_000, retries: 0,
        });
        const result = response.ok ? await response.json() as TrialAvailability : null;
        if (active) setOffer({ userId: accountId, trial: result ?? { available: false, reason: "unavailable" } });
      } catch {
        if (active) setOffer({ userId: accountId, trial: { available: false, reason: "unavailable" } });
      }
    }
    void loadOffer(userId);
    return () => { active = false; };
  }, [userId]);

  return (
    <section className={p.section} id="price" aria-labelledby="pr-h">
      <Reveal className={p.head}>
        <Heading id="pr-h">Сколько стоит агент</Heading>
        <p>Начните бесплатно. Платный тариф берите, когда увидите пользу в своём магазине.</p>
        <div className={p.headRow}>
          <div className={p.switch} role="group" aria-label="Период оплаты">
            {([["Помесячно", false], ["За год", true]] as const).map(([label, v]) => (
              <button key={label} type="button" data-on={year === v} aria-pressed={year === v} onClick={() => setYear(v)}>
                {year === v && <motion.span layoutId="sw" className={p.swBg} transition={{ duration: calm ? 0 : 0.45, ease: EASE }} />}
                <span className={p.swT}>{label}{v && <em>выгоднее до 16%</em>}</span>
              </button>
            ))}
          </div>
        </div>
      </Reveal>
      <div className={p.grid}>
        {PLANS.map((x, i) => {
          const trial = x.id === "plus" && showPlusTrial(year, userId, accountTrial?.available ? userId ?? null : null);
          const cur = trial ? TRIAL_PRICE_RUB : year ? x.year : x.month;
          const period = trial ? `за первые ${TRIAL_DAYS} дней` : x.month === 0 ? "навсегда" : "в месяц";
          const reason = !year && x.id === "plus" && accountTrial?.available === false ? trialReasonText[accountTrial.reason] : null;
          const note = trial ? `Далее ${rub(x.month)} в месяц. Магазин можно подключить позже.` : year ? x.noteYear : reason ?? x.noteMonth;
          const intent: BuyIntent | null = trial ? "trial" : x.id === "start" ? null : year ? `${x.id}-year` : x.id;
          const cta = trial ? `Попробовать за ${rub(TRIAL_PRICE_RUB)}` : year && x.id === "plus" ? "Подключить Плюс на год" : x.cta;
          const showOld = year && x.month > 0;
          return (
            <motion.article
              key={x.id} className={p.plan} data-p={x.id}
              initial={calm ? false : { opacity: 0, y: 28 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.12 }}
              transition={{ duration: 0.8, delay: i * 0.12, ease: EASE }}
            >
              <div className={p.top}>
                <header><h3>{x.name}</h3><span className={p.tag}>{x.tag}</span></header>
                <p className={p.sub}>{x.sub}</p>
              </div>
              <div className={p.priceBox}>
                <div className={p.price}>
                  <span className={p.num}>
                    <AnimatePresence mode="popLayout" initial={false}>
                      <motion.b key={cur} {...swap(calm)}>{rub(cur)}</motion.b>
                    </AnimatePresence>
                  </span>
                  <span className={p.per}>{period}</span>
                  <AnimatePresence initial={false}>
                    {showOld && <motion.s key="old" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>{rub(x.month)}</motion.s>}
                  </AnimatePresence>
                </div>
                <div className={p.note}>
                  <AnimatePresence mode="popLayout" initial={false}>
                    <motion.small key={note} {...swap(calm)}>{note}</motion.small>
                  </AnimatePresence>
                </div>
              </div>
              <Link href={buyHref(intent, Boolean(userId))} className={p.cta}>{cta}<ArrowRight size={20} strokeWidth={2.4} aria-hidden /></Link>
              <div className={p.incl}>
                <div className={p.cap}><b>{x.cap[0]}</b><span>{x.cap[1]}</span></div>
                <h5>{x.lead}</h5>
                <ul>
                  {x.features.map(([Icon, t]) => (
                    <li key={t}><Icon size={19} strokeWidth={1.8} aria-hidden /><span>{t}</span></li>
                  ))}
                </ul>
              </div>
              <div className={p.more} data-open={open}>
                <button type="button" className={p.moreBtn} aria-expanded={open} onClick={() => setOpen((v) => !v)}>
                  Все условия тарифа<ChevronDown size={14} strokeWidth={2.6} aria-hidden />
                </button>
                <div className={p.condWrap} inert={!open}>
                  <dl className={p.cond}>
                    {conditions(REAL[x.id]).map((r) => (
                      <div key={r.k}>
                        <dt>{r.k}</dt>
                        <dd>{r.v}{r.d && <em>{r.d}</em>}</dd>
                      </div>
                    ))}
                  </dl>
                </div>
              </div>
            </motion.article>
          );
        })}
      </div>
      <Reveal delay={0.05}>
        <ul className={p.guar}>
          {GUARANTEES.map(([Icon, t, d]) => (
            <li key={t}><Icon size={26} strokeWidth={1.6} aria-hidden /><div><b>{t}</b><span>{d}</span></div></li>
          ))}
        </ul>
      </Reveal>
      <Reveal delay={0.05}>
        <div className={p.qa}>
          <div className={p.qaHead}>
            <h3>Вопросы о тарифах</h3>
            <p>Коротко о пробе, возврате и лимитах. Не нашли своё? Напишите нам, ответим на почту.</p>
            <AskButton className={p.ask}>Задать вопрос<ArrowRight size={18} strokeWidth={2.4} aria-hidden /></AskButton>
          </div>
          <div>
            <Accordion items={PLAN_FAQ} variant="panel" />
            <Link href="/new/faq" className={p.qaAll}>Все вопросы и ответы<ArrowRight size={16} strokeWidth={2.4} aria-hidden /></Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}

/* ───── преимущества: цветная полоса во всю ширину, без заголовка и анимации ───── */

/* ───── преимущества: одна общая заливка и спокойные блоки с мини-примерами, без анимации ───── */

export function Trust() {
  return (
    <section className={p.trust} aria-label="Преимущества агента">
      <div className={p.panel}>
        <h2>Уже управляем кабинетами продавцов. Рекомендуем и вам</h2>
        <div className={p.tiles}>
          <article className={p.tile}>
            <div className={p.vis}>
              <div className={p.flow}><span>Ключ</span><i /><span>Подключение</span><i /><span>Первые задачи</span></div>
            </div>
            <h3>Старт за один вечер</h3>
            <p>Нужен только ключ из кабинета Wildberries.</p>
          </article>

          <article className={p.tile}>
            <div className={p.vis}>
              <div className={p.fieldM}><small>Ключ доступа</small><b>••••••••••••4f2a</b><em>Только чтение</em></div>
            </div>
            <h3>Ключ, а не пароль</h3>
            <p>Пароль от кабинета агенту не нужен, ключ хранится зашифрованным.</p>
          </article>

          <article className={p.tile}>
            <div className={p.vis}>
              <ul className={p.logM}>
                <li><span>Цена</span><b>1 688 → 1 772 ₽</b><i>Отменить</i></li>
                <li><span>Ставка</span><b>120 → 95 ₽</b><i>Отменить</i></li>
              </ul>
            </div>
            <h3>Каждое действие записано</h3>
            <p>Цену и рекламу можно вернуть одной кнопкой.</p>
          </article>

          <article className={p.tile}>
            <div className={p.vis}>
              <div className={p.switchM}><span>Тестовый режим</span><i><u /></i></div>
            </div>
            <h3>Можно присмотреться без риска</h3>
            <p>В Wildberries ничего не отправляется, пока вы не решите.</p>
          </article>

          <article className={p.tile}>
            <div className={p.vis}>
              <div className={p.askM}><b>Почему эта задача критическая?</b><span>На каждой продаже вы теряете 164 ₽: цена ниже расходов.</span></div>
            </div>
            <h3>Подсказывает на каждом шаге</h3>
            <p>Объяснит любую цифру и любую задачу.</p>
          </article>

          <article className={p.tile}>
            <div className={p.vis}>
              <div className={p.statM}><small>Чистая прибыль</small><b>+422 ₽</b><em>маржа 22%</em></div>
            </div>
            <h3>Цифры из вашего кабинета</h3>
            <p>Считаем по данным вашего магазина, а не по средним оценкам.</p>
          </article>
        </div>
      </div>
    </section>
  );
}
