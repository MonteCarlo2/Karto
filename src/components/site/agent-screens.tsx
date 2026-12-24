"use client";
/* eslint-disable @next/next/no-img-element */

import { useInView } from "framer-motion";
import { Activity, ArrowUp, BarChart3, BookOpen, Boxes, Bot, CalendarClock, Check, Eye, Flag, GitBranch, Inbox, LayoutDashboard, LifeBuoy, ListTodo, Lightbulb, Megaphone, MessageSquare, OctagonAlert, Package, Percent, Plug, ScrollText, Search, ShieldAlert, SlidersHorizontal, SquarePen, Star, Target, TrendingUp, TriangleAlert, Truck, Undo2, User, Users, X, Zap } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { Photo, type ProductKey } from "./ui";
import { useCalm } from "./shared";
import t from "./agent-screens.module.css";

/* Экраны кабинета для страницы «Агент». Разделы и подписи взяты из настоящего меню кабинета.
   Каждый экран сам разыгрывает сцену, когда попадает в окно: цифры считаются, пишется ответ, курсор нажимает кнопку.
   Товары и цифры выдуманы для примера. */

export type ScreenId = "chat" | "tasks" | "strategy" | "ads" | "reviews" | "stock" | "money";

/* ───── помощники сцены ───── */

/** Шаги сцены по таймеру. Когда экран уходит из окна, сцена сбрасывается и играет заново при возвращении. */
function useScene(times: number[]): { ref: RefObject<HTMLDivElement | null>; step: number } {
  const ref = useRef<HTMLDivElement>(null);
  const calm = useCalm();
  const inView = useInView(ref, { amount: 0.5 });
  const [step, setStep] = useState(0);
  useEffect(() => {
    if (calm) return;
    const timers: number[] = [];
    if (inView) times.forEach((ms, i) => timers.push(window.setTimeout(() => setStep(i + 1), ms)));
    else timers.push(window.setTimeout(() => setStep(0), 700));
    return () => timers.forEach((x) => window.clearTimeout(x));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, calm]);
  return { ref, step: calm ? times.length : step };
}

/** Число плавно считается до нужного, когда on становится истиной. */
function useTween(on: boolean, from: number, to: number, ms = 1100): number {
  const calm = useCalm();
  const [v, setV] = useState(from);
  useEffect(() => {
    if (calm || !on) return;
    let raf = 0;
    let t0 = 0;
    const tick = (now: number) => {
      if (!t0) { t0 = now; setV(from); }
      const k = Math.min(1, (now - t0) / ms);
      setV(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [on, from, to, ms, calm]);
  return calm ? to : on ? v : from;
}

/** Текст печатается по буквам, пока on. */
function useTyped(text: string, on: boolean, cps = 60): string {
  const calm = useCalm();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (calm || !on) return;
    const id = window.setInterval(() => setN((v) => (v >= text.length ? v : v + 1)), 1000 / cps);
    return () => { window.clearInterval(id); setN(0); };
  }, [on, text, cps, calm]);
  return calm ? text : on ? text.slice(0, n) : "";
}

const fmt = (n: number) => String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, " ");

function Cursor({ press }: { press?: boolean }) {
  return (
    <svg className={`${t.cursor} ${press ? t.cursorPress : ""}`} width="26" height="26" viewBox="0 0 24 24" aria-hidden>
      <path d="M5 3l14 7.2-6.2 1.9L9.6 18.5 5 3z" fill="#fff" stroke="#011408" strokeWidth="1.6" strokeLinejoin="round" />
    </svg>
  );
}

/* ───── окно кабинета ───── */

const NAV: { group?: string; items: { id: string; label: string; Icon: typeof Bot }[] }[] = [
  { items: [{ id: "overview", label: "Обзор", Icon: LayoutDashboard }, { id: "events", label: "События", Icon: Activity }, { id: "tasks", label: "Задачи", Icon: ListTodo }, { id: "agents", label: "Агенты", Icon: Bot }] },
  { group: "Управление", items: [{ id: "catalog", label: "Товары", Icon: Boxes }] },
  { group: "Данные", items: [{ id: "analytics", label: "Аналитика", Icon: BarChart3 }, { id: "orders", label: "Заказы и логистика", Icon: Truck }, { id: "ads", label: "Продвижение", Icon: Megaphone }] },
  { group: "Обучение", items: [{ id: "kb", label: "База знаний", Icon: BookOpen }] },
  { group: "Подключение", items: [{ id: "api", label: "Кабинет и API", Icon: Plug }] },
];

function Win({ on, active, children, shell }: { on: RefObject<HTMLDivElement | null>; active: string; children: ReactNode; shell?: string }) {
  return (
    <div ref={on} className={t.win}>
      <aside className={t.rail}>
        <img src="/karto-assets/karto-logo-primary.svg" alt="KARTO" width={118} height={35} />
        {NAV.map((g, i) => (
          <div key={i} className={t.grp}>
            {g.group && <small>{g.group}</small>}
            {g.items.map(({ id, label, Icon }) => (
              <span key={id} className={t.nav} data-on={id === active}><Icon size={17} strokeWidth={1.75} aria-hidden />{label}</span>
            ))}
          </div>
        ))}
        <span className={t.contact}><MessageSquare size={15} strokeWidth={1.75} aria-hidden />Написать нам</span>
      </aside>
      <div className={`${t.main} ${shell ?? ""}`}>{children}</div>
    </div>
  );
}

function Sev({ s }: { s: "Критично" | "Важно" | "Можно улучшить" }) {
  const Icon = s === "Критично" ? OctagonAlert : s === "Важно" ? TriangleAlert : TrendingUp;
  return <span className={t.sev} data-s={s}><Icon size={13} strokeWidth={2} aria-hidden />{s}</span>;
}

function Stars({ n, size = 14 }: { n: number; size?: number }) {
  return <span className={t.stars}>{[0, 1, 2, 3, 4].map((i) => <Star key={i} size={size} strokeWidth={1.5} fill={i < n ? "#E0A100" : "none"} color={i < n ? "#E0A100" : "#BDBFB7"} aria-hidden />)}</span>;
}

/** Внутреннее меню раздела «Агенты»: новая задача, поручения, журнал, отзывы и история чатов. */
function AgentSide({ active, badge, sub }: { active: "chat" | "comms"; badge?: number; sub?: number }) {
  const item = (Icon: typeof Bot, label: string, on = false, b?: number) => (
    <li data-on={on}><Icon size={17} strokeWidth={1.75} aria-hidden /><span>{label}</span>{b ? <em>{b}</em> : null}</li>
  );
  return (
    <aside className={t.side}>
      <span className={t.newBtn}><SquarePen size={16} strokeWidth={1.8} aria-hidden />Новая задача</span>
      <ul className={t.sideNav}>
        {item(Inbox, "Ждёт решения", false, 1)}
        {item(CalendarClock, "Поручения")}
        {item(ScrollText, "Журнал")}
        {item(MessageSquare, "Отзывы и автоответы", active === "comms")}
      </ul>
      {active === "comms" && (
        <ul className={t.subNav}>
          <li><SlidersHorizontal size={15} strokeWidth={1.75} aria-hidden />Основное</li>
          <li data-on><Inbox size={15} strokeWidth={1.75} aria-hidden />Ответы{badge ? <em>{badge}</em> : null}</li>
        </ul>
      )}
      <div className={t.hist}>
        <p>История чатов<span>{sub ?? 6}</span></p>
        <h6>Сегодня</h6>
        <ul><li data-on={active === "chat"}>Подними цену на городской рюкзак</li><li>Что с остатками «Инжира»?</li></ul>
        <h6>Вчера</h6>
        <ul><li>Ответь на отзывы с оценкой 4–5</li><li>Почему упали заказы на кашпо?</li></ul>
      </div>
    </aside>
  );
}

/* ───── 1. «Агенты»: переписка ───── */

export function ChatScreen() {
  const { ref, step } = useScene([500, 1300, 2100, 2900, 3800, 5300, 5900]);
  const price = useTween(step >= 7, 1688, 1942, 700);
  return (
    <Win on={ref} active="agents" shell={t.row}>
      <AgentSide active="chat" />
      <div className={t.chatCol}>
        <div className={t.msgs}>
          <p className={t.me} data-in={step >= 1}>Подними цену на городской рюкзак, чтобы не работать в минус</p>
          <div className={t.bot} data-in={step >= 2}>
            <span className={t.avatar} aria-label="Агент"><i /><i /></span>
            <div>
              <ul className={t.steps}>
                {["Открыл кабинет Wildberries", "Проверил цены, расходы и акции", "Нашёл: с каждой продажи рюкзака −164 ₽"].map((x, i) => (
                  <li key={x} data-in={step >= i + 2}><i><Check size={11} strokeWidth={3.4} aria-hidden /></i>{x}</li>
                ))}
              </ul>
              <div className={t.fix} data-in={step >= 5} data-done={step >= 7}>
                <div className={t.fixHead}><Photo id="backpack" size={56} radius={10} /><div><b>Рюкзак городской женский</b><small>{step >= 7 ? "Цена отправлена в Wildberries" : "Предлагаю поднять цену. Ничего не изменится без вашего «да»"}</small></div></div>
                <div className={t.compare}>
                  <div><span>Цена</span><s>1 688 ₽</s><b>{step >= 6 ? `${fmt(price)} ₽` : "1 942 ₽"}</b></div>
                  <div><span>Прибыль с продажи</span><s>−164 ₽</s><b>+212 ₽</b></div>
                </div>
                {step < 7 ? (
                  <div className={t.btns}>
                    <span className={`${t.dark} ${step === 6 ? t.pressed : ""}`}>Подтвердить{step >= 5 && <Cursor press={step === 6} />}</span>
                    <span className={t.sec}>Отмена</span>
                  </div>
                ) : (
                  <div className={t.okLine}><i><Check size={13} strokeWidth={3} aria-hidden /></i><b>Готово. Записано в журнал</b><span className={t.sec}><Undo2 size={14} strokeWidth={1.75} aria-hidden />Отменить</span></div>
                )}
              </div>
            </div>
          </div>
        </div>
        <div className={t.composer}><span>Напишите агенту, что сделать</span><i><ArrowUp size={17} strokeWidth={2.5} aria-hidden /></i></div>
      </div>
    </Win>
  );
}

/* ───── 2. «Задачи» ───── */

type Task = { s: "Критично" | "Важно" | "Можно улучшить"; title: string; fact: string; cause: string; p: ProductKey; name: string; art: string; nm: string; a: [string, string]; b: [string, string]; btn: string; done: string };
const TASKS: Task[] = [
  { s: "Критично", title: "Продажа в минус", fact: "Акция снизила цену ниже себестоимости,", cause: "каждый заказ приносит убыток.", p: "backpack", name: "Рюкзак городской женский", art: "RY-014", nm: "184 502 913", a: ["Цена", "1 688 ₽"], b: ["Прибыль с продажи", "−164 ₽"], btn: "Исправить цену", done: "Цена 1 942 ₽ отправлена в Wildberries" },
  { s: "Критично", title: "Товар скоро закончится", fact: "Остатка хватит на 9 дней,", cause: "а поставка идёт 21 день. Продажи остановятся.", p: "inzhir", name: "Свеча соевая «Инжир»", art: "SI-031", nm: "190 662 740", a: ["Хватит на", "9 дней"], b: ["Срок поставки", "21 день"], btn: "В план поставок", done: "240 шт. добавлены в план поставок" },
  { s: "Важно", title: "Отзыв на 2 звезды без ответа", fact: "Негатив лежит без ответа 26 часов,", cause: "его читают новые покупатели.", p: "planter", name: "Кашпо керамическое", art: "KR-207", nm: "201 336 458", a: ["Оценка", "2 ★"], b: ["Без ответа", "26 часов"], btn: "Ответить", done: "Ответ отправлен покупателю" },
];

function TaskRows({ step, doneAt }: { step: number; doneAt?: number }) {
  return (
    <div className={t.tasks}>
      {TASKS.map((k, i) => {
        const done = i === 0 && doneAt !== undefined && step >= doneAt;
        return (
          <article key={k.title} className={t.task} data-in={step >= 1 + i * 0.4} style={{ ["--d" as string]: `${i * 120}ms` }} data-done={done}>
            <div className={t.tm}>
              <div className={t.tmTop}><Sev s={k.s} /></div>
              <h4>{k.title}</h4>
              <p><b>{k.fact}</b> {k.cause}</p>
              <div className={t.prodBig}><Photo id={k.p} size={58} radius={9} /><span><b>{k.name}</b><em><i>{k.art}</i>nm {k.nm}</em></span></div>
            </div>
            <dl><div><dt>{k.a[0]}</dt><dd>{k.a[1]}</dd></div><div><dt>{k.b[0]}</dt><dd>{k.b[1]}</dd></div></dl>
            <div className={t.ta}>
              {done ? (
                <div className={t.tdone}><i><Check size={13} strokeWidth={3} aria-hidden /></i><span><b>{k.done}</b><small>Записано в журнал</small></span><span className={t.sec}><Undo2 size={14} strokeWidth={1.75} aria-hidden />Отменить</span></div>
              ) : (
                <>
                  <span className={`${t.dark} ${i === 0 && step === 3 ? t.pressed : ""}`}>{k.btn}{i === 0 && step >= 2 && step < 4 && <Cursor press={step === 3} />}</span>
                  <div className={t.pair}><span className={t.sec}>Выполнено</span><span className={t.sec}>Скрыть</span></div>
                </>
              )}
            </div>
          </article>
        );
      })}
    </div>
  );
}

export function TasksScreen() {
  const { ref, step } = useScene([400, 1800, 2900, 3900]);
  const left = step >= 4 ? 11 : 12;
  return (
    <Win on={ref} active="tasks">
      <div className={t.page}>
        <header className={t.ph}><h3>Задачи</h3><span className={t.hint}>Что сейчас стоит сделать, чтобы защитить деньги и продажи</span></header>
        <div className={t.seg}><span data-on>Активные <em>{left}</em></span><span>Отложенные <em>3</em></span><span>Выполненные <em>{step >= 4 ? 29 : 28}</em></span></div>
        <TaskRows step={step} doneAt={4} />
      </div>
    </Win>
  );
}

/* ───── 3. стратегия поверх «Задач» ───── */

const STEPS: { when: string; who: "Агент" | "Вы"; text: string; sub: string; cond?: string; Icon: typeof Zap }[] = [
  { when: "Сегодня", who: "Агент", text: "Поднять цену до 1 942 ₽ после вашего «да»", sub: "В Wildberries уйдёт только после подтверждения", Icon: Zap },
  { when: "Через 3 дня", who: "Агент", text: "Проверить, как изменились заказы и выкуп", sub: "Сравню с тем, что было до новой цены", Icon: CalendarClock },
  { when: "Через 7 дней", who: "Агент", text: "Предложить цену 1 880 ₽", sub: "Если заказы просели, вернём часть цены", cond: "заказы упали больше чем на 20%", Icon: CalendarClock },
  { when: "Через 10 дней", who: "Вы", text: "Решить: оставить цену или вернуться к акции", sub: "Покажу итог и цифры по всем шагам", Icon: Eye },
];

export function StrategyScreen() {
  const { ref, step } = useScene([500, 1200, 1900, 2600, 3600, 4300]);
  return (
    <Win on={ref} active="tasks">
      <div className={`${t.page} ${t.dim}`}>
        <header className={t.ph}><h3>Задачи</h3></header>
        <div className={t.seg}><span data-on>Активные <em>12</em></span><span>Отложенные <em>3</em></span><span>Выполненные <em>28</em></span></div>
        <TaskRows step={3} />
      </div>
      <div className={t.veil}>
        <div className={t.sheet}>
          <header className={t.sh}>
            <span className={t.planTag}>Стратегия · 4 шага, 10 дней</span>
            <span className={t.cat}>Цены</span>
            <span className={t.sx}><X size={18} strokeWidth={1.75} aria-hidden /></span>
          </header>
          <h4>Вернуть прибыль рюкзаку</h4>
          <div className={t.cols}>
            <div className={t.sl}>
              <div className={t.prodBig}><Photo id="backpack" size={58} radius={9} /><span><b>Рюкзак городской женский</b><em><i>RY-014</i>nm 184 502 913</em></span></div>
              <div className={t.goal}><p><Flag size={15} strokeWidth={1.75} aria-hidden />Цель стратегии</p><b>Выйти из минуса и не потерять заказы</b></div>
              <section className={t.c1}><h5><span><Target size={14} strokeWidth={2} aria-hidden /></span>Как поймём, что помогло</h5><p>Прибыль с продажи выше 0 ₽, заказы не ниже 80% от прежних</p></section>
              <section className={t.c2}><h5><span><ShieldAlert size={14} strokeWidth={2} aria-hidden /></span>Не должно ухудшиться</h5><p>Заказы не упадут больше чем на 20%. Иначе стратегия остановится.</p></section>
              <section className={t.c3}><h5><span><LifeBuoy size={14} strokeWidth={2} aria-hidden /></span>Если не поможет</h5><p>Прежняя цена возвращается одной кнопкой</p></section>
            </div>
            <div className={t.sr}>
              <p className={t.ph2}>План по срокам<small>4 шага</small></p>
              <ol className={t.tl}>
                {STEPS.map((s, i) => (
                  <li key={s.text} data-on={step >= i + 1} data-done={step >= 6 && i === 0}>
                    <span className={t.n}>{step >= 6 && i === 0 ? <Check size={14} strokeWidth={3} aria-hidden /> : i + 1}</span>
                    <div className={t.st}>
                      <div><span className={t.when}><i data-n={i === 0}><s.Icon size={13} strokeWidth={2} aria-hidden /></i>{s.when}</span><span className={t.who} data-me={s.who === "Вы"}>{s.who === "Вы" ? <User size={12} strokeWidth={2} aria-hidden /> : <Bot size={12} strokeWidth={2} aria-hidden />}{s.who}</span></div>
                      {s.cond && <div className={t.cond}><GitBranch size={14} strokeWidth={2} aria-hidden /><span><b>Только если: </b>{s.cond}</span></div>}
                      <p>{s.text}</p>
                      <small>{s.sub}</small>
                    </div>
                  </li>
                ))}
              </ol>
            </div>
          </div>
          <footer className={t.sf}>
            <span className={`${t.dark} ${step === 5 ? t.pressed : ""}`} data-ok={step >= 6}>{step >= 6 ? "Стратегия принята, агент начал" : "Принять стратегию"}{step >= 4 && step < 6 && <Cursor press={step === 5} />}</span>
            <span className={t.auto}><i data-on />Агент делает свои шаги сам</span>
          </footer>
        </div>
      </div>
    </Win>
  );
}

/* ───── 4. «Продвижение» ───── */

export function AdsScreen() {
  const { ref, step } = useScene([650, 1550, 2550, 3100]);
  const paused = step >= 4;
  return (
    <Win on={ref} active="ads">
      <div className={t.page}>
        <header className={t.ph}><h3>Продвижение</h3><div className={t.period}><span>7 дн.</span><span>14 дн.</span><span data-on>30 дн.</span></div></header>
        <div className={t.subTabs}>
          <span><LayoutDashboard size={16} aria-hidden />Обзор</span>
          <span data-on><Megaphone size={16} aria-hidden />Кампании</span>
          <span><Users size={16} aria-hidden />Карточки и покупатели</span>
          <span><Search size={16} aria-hidden />Поиск и SEO</span>
          <span><Percent size={16} aria-hidden />Акции</span>
        </div>
        <section className={t.productPanel}>
          <header className={t.panelHead}>
            <div><h4>Рекламные кампании</h4><p>Цифры за выбранный период, подсказки и управление в одном месте.</p></div>
            <span className={t.searchBox}><Search size={15} aria-hidden />Название или номер кампании</span>
          </header>
          <article className={t.campaign}>
            <div className={t.campaignHead}>
              <div><h5>Свеча «Кедр» · Поиск</h5><p>№ 328041 · CPM · Ручная ставка</p></div>
              <span className={t.chip} data-t={paused ? "warn" : "ok"}>{paused ? "На паузе" : "Активна"}</span>
            </div>
            <span className={t.productTag}><Photo id="cedar" size={26} radius={5} />Свеча в стекле «Кедр»</span>
            <dl className={t.campaignMetrics}>
              <div><dt>Бюджет</dt><dd>2 800 ₽</dd></div>
              <div><dt>Расход</dt><dd>12 400 ₽</dd></div>
              <div><dt>Заказы</dt><dd>40</dd></div>
              <div><dt>ДРР</dt><dd>31%</dd></div>
              <div><dt>CTR</dt><dd>3,8%</dd></div>
            </dl>
            <p className={t.campaignHint} data-spotlight={step >= 1 && !paused}><Lightbulb size={18} aria-hidden />ДРР 31% при марже 24%. Эта кампания тратит больше, чем приносит.</p>
            <div className={t.btns}>
              <span className={`${t.cabButton} ${step === 3 ? t.pressed : ""}`} data-on={paused || undefined}>
                {paused ? "Запустить" : "Поставить на паузу"}
                {step >= 2 && !paused && <Cursor press={step === 3} />}
              </span>
              <span className={t.cabButton}>Пополнить бюджет</span>
            </div>
          </article>
        </section>
      </div>
    </Win>
  );
}

/* ───── 5. «Агенты»: отзывы и автоответы ───── */

const DRAFT = "Здравствуйте, Марина! Нам жаль, что так вышло: поддон должен быть в комплекте. Оформите, пожалуйста, обращение о неполной комплектации, мы всё исправим.";

export function ReviewsScreen() {
  const { ref, step } = useScene([500, 1200, 4600, 5400]);
  const text = useTyped(DRAFT, step >= 2, 85);
  const sent = step >= 4;
  return (
    <Win on={ref} active="agents" shell={t.row}>
      <AgentSide active="comms" badge={sent ? 2 : 3} />
      <div className={t.page}>
        <header className={t.ph}><h3>Ответы на отзывы</h3><span className={t.hint}>Агент готовит ответ, вы проверяете и отправляете</span></header>
        <div className={t.inbox}>
          <article className={t.rev} data-in={step >= 1} data-sent={sent}>
            <div className={t.revTop}><Stars n={2} /><b>Марина</b><span>вчера в 14:20</span><span className={t.late}>26 часов без ответа</span></div>
            <div className={t.prod}><Photo id="planter" size={40} radius={8} /><span>Кашпо керамическое</span><i>KR-207</i></div>
            <p className={t.rtext}>Кашпо красивое, но поддон в комплекте не оказалось. Из-за этого поставить его некуда.</p>
            <div className={t.draft}>
              <small><Bot size={13} strokeWidth={2} aria-hidden />Ответ от агента, его можно изменить</small>
              <p>{text}{step >= 2 && step < 3 && <u className={t.caret} />}</p>
            </div>
            <div className={t.btns}>
              {sent ? <div className={t.okLine}><i><Check size={13} strokeWidth={3} aria-hidden /></i><b>Ответ отправлен покупателю</b></div> : (
                <>
                  <span className={`${t.dark} ${step === 3 ? t.pressed : ""}`}>Отправить ответ{step >= 3 && <Cursor press={step === 3} />}</span>
                  <span className={t.sec}>Изменить</span>
                  <span className={t.sec}>Пропустить</span>
                </>
              )}
            </div>
          </article>
          <article className={`${t.rev} ${t.revSmall}`} data-in={step >= 1} style={{ ["--d" as string]: "160ms" }}>
            <div className={t.revTop}><Stars n={4} /><b>Игорь</b><span>вчера в 09:05</span></div>
            <p className={t.rtext}>Хороший рюкзак, лямки жестковаты.</p>
            <div className={t.mini}><Bot size={13} strokeWidth={2} aria-hidden />Ответ готов, ждёт вашего «да»</div>
          </article>
          <article className={`${t.rev} ${t.revSmall}`} data-in={step >= 1} style={{ ["--d" as string]: "260ms" }}>
            <div className={t.revTop}><Stars n={5} /><b>Ольга</b><span>2 дня назад</span></div>
            <p className={t.rtext}>Очень довольна, красивое кашпо.</p>
            <div className={t.mini}><Bot size={13} strokeWidth={2} aria-hidden />Ответит сам: автоответ на 4–5 ★ включён</div>
          </article>
        </div>
      </div>
    </Win>
  );
}

/* ───── 6. «Товары → Остатки» ───── */

const STOCK: { id: ProductKey; title: string; code: string; fbo: number; fbs: number; orders: number }[] = [
  { id: "inzhir", title: "Свеча соевая «Инжир»", code: "CND-FIG-01", fbo: 54, fbs: 18, orders: 224 },
  { id: "graphite", title: "Рюкзак повседневный, графит", code: "BAG-GR-02", fbo: 78, fbs: 18, orders: 112 },
  { id: "backpack", title: "Рюкзак городской женский", code: "BAG-CITY-01", fbo: 276, fbs: 36, orders: 112 },
  { id: "cedar", title: "Свеча в стекле «Кедр»", code: "CND-CDR-01", fbo: 204, fbs: 36, orders: 84 },
];

export function StockScreen() {
  const { ref, step } = useScene([650, 1700, 2450, 3100]);
  const shortOnly = step >= 4;
  return (
    <Win on={ref} active="catalog">
      <div className={t.page}>
        <header className={t.ph}><h3>Товары</h3></header>
        <div className={t.subTabs}><span><Boxes size={16} aria-hidden />Каталог</span><span data-on><Package size={16} aria-hidden />Остатки</span></div>
        <div className={t.stockSummary}><span>Товаров <b>4</b></span><span>Довезти <b>1</b></span><span>Обнулено <b>0</b></span></div>
        <section className={t.productPanel}>
          <header className={t.panelHead}><h4>Остатки</h4><span className={t.hint}>Обновлено сегодня</span></header>
          <div className={t.stockFilters}>
            <span className={t.searchBox}><Search size={15} aria-hidden />Найти товар: название, артикул, штрихкод</span>
            <div className={t.btns}>
              <span className={t.cabButton} data-on={!shortOnly || undefined}>Все</span>
              <span className={`${t.cabButton} ${step === 3 ? t.pressed : ""}`} data-on={shortOnly || undefined}>
                Хватит до 14 дн.
                {step >= 2 && !shortOnly && <Cursor press={step === 3} />}
              </span>
            </div>
          </div>
          <table className={`${t.tbl} ${t.stockTable}`}>
            <thead><tr>{["Товар", "Артикул", "FBO", "FBS", "Всего", "Заказано, 28 дн.", "Темп", "Хватит", "На 7 дней", "На 28 дней"].map((label) => <th key={label}>{label}</th>)}</tr></thead>
            <tbody>
              {STOCK.map(({ id, title, code, fbo, fbs, orders }, i) => {
                const total = fbo + fbs;
                const pace = orders / 28;
                const days = Math.floor(total / pace);
                if (shortOnly && days > 14) return null;
                return (
                  <tr key={id} data-in="true" data-hot={i === 0 && step >= 1}>
                    <td><span className={t.cell}><Photo id={id} size={30} radius={5} />{title}</span></td>
                    <td>{code}</td><td>{fbo}</td><td>{fbs}</td><td><b>{total}</b></td>
                    <td>{orders}</td><td>{pace}/дн.</td><td><b>{days} дн.</b></td>
                    <td>{Math.max(0, pace * 7 - total) || "—"}</td>
                    <td>{Math.max(0, orders - total) || "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </section>
      </div>
    </Win>
  );
}

/* ───── 7. «Аналитика» ───── */

const PROFIT: [ProductKey, string, number][] = [
  ["backpack", "Рюкзак городской", 28400],
  ["cedar", "Свеча «Кедр»", 17900],
  ["graphite", "Рюкзак, графит", 13200],
  ["planter", "Кашпо керамическое", 9800],
  ["inzhir", "Свеча «Инжир»", -4200],
];

export function MoneyScreen() {
  const { ref, step } = useScene([300, 1600, 2800]);
  const rev = useTween(step >= 1, 0, 482300, 1400);
  const prof = useTween(step >= 1, 0, 71900, 1400);
  const buy = useTween(step >= 1, 0, 87, 1200);
  const drr = useTween(step >= 1, 0, 14, 1200);
  return (
    <Win on={ref} active="analytics">
      <div className={t.page}>
        <header className={t.ph}><h3>Аналитика</h3></header>
        <div className={t.subTabs}>
          <span>Сводка</span><span>Динамика</span><span>Воронка</span><span>Товары</span><span data-on>Деньги</span>
          <div className={t.period}><span>7</span><span data-on>28 дней</span><span>90</span></div>
        </div>
        <div className={t.kpis}>
          <div><b>{fmt(rev)} ₽</b><small>Выручка</small></div>
          <div><b>{fmt(prof)} ₽</b><small>Прибыль</small></div>
          <div><b>{buy}%</b><small>Выкуп</small></div>
          <div><b>{drr}%</b><small>ДРР</small></div>
        </div>
        <div className={t.chart}>
          <p className={t.ph2}>Прибыль по каждому товару</p>
          <ul>
            {PROFIT.map(([p, n, v], i) => (
              <li key={n}>
                <span className={t.cell}><Photo id={p} size={34} radius={8} />{n}</span>
                <span className={t.track}><i data-neg={v < 0} style={{ width: step >= 2 ? `${Math.max(3, (Math.abs(v) / 28400) * 100)}%` : "0%", transitionDelay: `${i * 120}ms` }} /></span>
                <b data-neg={v < 0}>{v < 0 ? "−" : "+"}{fmt(Math.abs(v))} ₽</b>
              </li>
            ))}
          </ul>
          <p className={t.note} data-in={step >= 3}><Check size={14} strokeWidth={2.2} aria-hidden />Агент уже создал задачу по «Инжиру»: он продаётся в минус из-за акции.</p>
        </div>
      </div>
    </Win>
  );
}

export const SCREENS: Record<ScreenId, () => ReactNode> = {
  chat: () => <ChatScreen />, tasks: () => <TasksScreen />, strategy: () => <StrategyScreen />, ads: () => <AdsScreen />,
  reviews: () => <ReviewsScreen />, stock: () => <StockScreen />, money: () => <MoneyScreen />,
};
