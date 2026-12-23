"use client";

import Link from "next/link";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { useRef, useState } from "react";
import { Bot, CalendarClock, CircleCheck, Eye, EyeOff, Flag, GitBranch, LifeBuoy, Lightbulb, Megaphone, MessageSquareReply, OctagonAlert, PackagePlus, PencilLine, ShieldAlert, Tag, Target, TrendingUp, TriangleAlert, Undo2, User, Zap } from "lucide-react";
import { Photo, Tick, type ProductKey } from "./ui";
import { EASE, Reveal, useCalm } from "./shared";
import { useLoop } from "./loop";
import a from "./abilities.module.css";

/* Дела агента: он превращает проблему магазина в задачу, а сложную проблему в стратегию.
   Вид карточек повторяет продукт. Товары и цифры выдуманы для примера. */

type Step = { when: string; who: "Агент" | "Вы"; text: string; cond?: string };
type Dom = {
  id: string; tab: string; c: string; w: string; photo: ProductKey; product: string;
  task: { prio: "Критично" | "Важно" | "Можно улучшить"; title: string; why: string; nums: [string, string][]; action: string; rows?: [string, string, string][]; draft?: string; done: string; undo: string };
  plan: { title: string; days: string; goal: string; steps: Step[]; check: string; guard: string; fallback: string };
};

const DOMS: Dom[] = [
  {
    id: "price", tab: "Цены", c: "#8BD81F", w: "#EAF8CC", photo: "backpack", product: "Рюкзак городской женский",
    task: {
      prio: "Критично", title: "Продажа в минус", why: "Акция снизила цену ниже себестоимости, каждый заказ приносит убыток.",
      nums: [["Цена", "1 688 ₽"], ["Прибыль с продажи", "−164 ₽"], ["Безубыточная цена", "1 942 ₽"]], action: "Исправить цену",
      rows: [["Цена", "1 688 ₽", "1 942 ₽"], ["Прибыль с продажи", "−164 ₽", "+212 ₽"]], done: "Цена 1 942 ₽ отправлена в Wildberries", undo: "Цена возвращена: 1 688 ₽",
    },
    plan: {
      title: "Вернуть прибыль рюкзаку", days: "10 дней", goal: "Выйти из минуса и не потерять заказы",
      steps: [
        { when: "Сегодня", who: "Агент", text: "Поднять цену до 1 942 ₽ после вашего «да»" },
        { when: "Через 3 дня", who: "Агент", text: "Проверить, как изменились заказы и выкуп" },
        { when: "Через 7 дней", who: "Агент", text: "Предложить цену 1 880 ₽", cond: "Только если заказы упали больше чем на 20%" },
        { when: "Через 10 дней", who: "Вы", text: "Решить: оставить цену или вернуться к акции" },
      ],
      check: "Прибыль с продажи выше 0 ₽, заказы не ниже 80% от прежних", guard: "Заказы не должны упасть больше чем на 20%", fallback: "Прежняя цена возвращается одной кнопкой",
    },
  },
  {
    id: "reviews", tab: "Отзывы", c: "#F0A400", w: "#FFF0C7", photo: "planter", product: "Кашпо керамическое",
    task: {
      prio: "Важно", title: "Отзыв на 2 звезды без ответа", why: "Негатив лежит без ответа 26 часов, его читают новые покупатели.",
      nums: [["Оценка", "2 ★"], ["Без ответа", "26 часов"], ["Рейтинг товара", "4,7"]], action: "Ответить",
      draft: "Здравствуйте, Марина! Нам жаль, что так вышло: поддон должен быть в комплекте. Оформите, пожалуйста, обращение о неполном комплекте, мы поможем.", done: "Ответ отправлен покупателю", undo: "Ответ снят с очереди, можно написать свой",
    },
    plan: {
      title: "Вернуть доверие покупателей", days: "7 дней", goal: "Закрыть негатив и убрать его причину",
      steps: [
        { when: "Сегодня", who: "Агент", text: "Отправить ответ с предложением помочь" },
        { when: "Через 2 дня", who: "Агент", text: "Проверить, ответил ли покупатель" },
        { when: "Через 5 дней", who: "Вы", text: "Проверить комплектацию партии, где не было поддона" },
        { when: "Через 7 дней", who: "Агент", text: "Попросить обновить отзыв", cond: "Только если покупатель ответил и проблему решили" },
      ],
      check: "Отзыв обновлён или покупатель написал в чат", guard: "Ответ не обещает того, чего вы не подтвердили", fallback: "Диалог передаётся вам",
    },
  },
  {
    id: "ads", tab: "Реклама", c: "#3B8BEB", w: "#DCEBFF", photo: "cedar", product: "Свеча в стекле «Кедр»",
    task: {
      prio: "Важно", title: "Реклама дороже, чем товар зарабатывает", why: "Доля рекламы в выручке выше маржи товара, вы платите за заказы больше, чем на них зарабатываете.",
      nums: [["ДРР", "31%"], ["Маржа товара", "24%"], ["Расход в месяц", "12 400 ₽"]], action: "Снизить ставку",
      rows: [["Ставка", "140 ₽", "95 ₽"], ["ДРР", "31%", "14%"]], done: "Ставка снижена до 95 ₽, экономия 4 200 ₽ в месяц", undo: "Ставка возвращена: 140 ₽",
    },
    plan: {
      title: "Сделать рекламу окупаемой", days: "10 дней", goal: "Опустить ДРР ниже маржи и сохранить заказы",
      steps: [
        { when: "Сегодня", who: "Агент", text: "Снизить ставку со 140 до 95 ₽" },
        { when: "Через 3 дня", who: "Агент", text: "Сравнить заказы и расход" },
        { when: "Через 7 дней", who: "Агент", text: "Отключить кампанию", cond: "Только если ДРР всё ещё выше маржи" },
        { when: "Через 10 дней", who: "Вы", text: "Решить, нужен ли тест другого ключевого слова" },
      ],
      check: "ДРР ниже маржи 24%", guard: "Заказы не должны упасть больше чем на 25%", fallback: "Прежняя ставка возвращается",
    },
  },
  {
    id: "stock", tab: "Склад", c: "#EF6B3F", w: "#FFE3D8", photo: "inzhir", product: "Свеча соевая «Инжир»",
    task: {
      prio: "Критично", title: "Товар скоро закончится", why: "Остатка хватит на 9 дней, а поставка идёт 21 день. Продажи остановятся.",
      nums: [["Хватит на", "9 дней"], ["Срок поставки", "21 день"], ["Продаж в день", "8 шт."]], action: "В план поставок",
      rows: [["Остатка хватит", "9 дней", "78 дней"], ["В поставку", "0 шт.", "240 шт."]], done: "240 шт. добавлены в план поставок", undo: "Товар убран из плана поставок",
    },
    plan: {
      title: "Не остаться без товара", days: "14 дней", goal: "Успеть с поставкой до того, как закончится остаток",
      steps: [
        { when: "Сегодня", who: "Агент", text: "Добавить 240 шт. в план поставок" },
        { when: "Через 2 дня", who: "Вы", text: "Оформить поставку на склад Wildberries" },
        { when: "Через 7 дней", who: "Агент", text: "Проверить статус приёмки" },
        { when: "Через 14 дней", who: "Агент", text: "Пересчитать запас по новым продажам" },
      ],
      check: "Запаса больше чем на 30 дней", guard: "Не заказываем больше, чем продаётся за 90 дней", fallback: "Предупредим заранее, если поставка опаздывает",
    },
  },
  {
    id: "cards", tab: "Карточки", c: "#2FBF93", w: "#DCF6EC", photo: "planter", product: "Кашпо керамическое",
    task: {
      prio: "Можно улучшить", title: "Карточку можно усилить", why: "Слабое описание и мало фото, из-за этого товар реже находят в поиске.",
      nums: [["Оценка карточки", "62 из 100"], ["Фото", "3 из 8"], ["Описание", "короткое"]], action: "Улучшить",
      rows: [["Оценка карточки", "62 из 100", "84 из 100"], ["Описание", "короткое", "обновлено"]], done: "Описание обновлено, оценка карточки 84 из 100", undo: "Прежнее описание возвращено",
    },
    plan: {
      title: "Усилить карточку", days: "7 дней", goal: "Поднять оценку карточки и число заказов",
      steps: [
        { when: "Сегодня", who: "Агент", text: "Переписать описание с ключевыми словами" },
        { when: "Через 2 дня", who: "Вы", text: "Добавить недостающие фото, их делает Мастерская" },
        { when: "Через 5 дней", who: "Агент", text: "Сравнить открытия карточки и заказы" },
        { when: "Через 7 дней", who: "Агент", text: "Оценить результат и предложить следующий шаг" },
      ],
      check: "Оценка карточки выше 80, открытий больше", guard: "Название и характеристики соответствуют правилам Wildberries", fallback: "Прежний текст сохранён, вернуть можно одной кнопкой",
    },
  },
];

const SEV = {
  "Критично": { Icon: OctagonAlert, tone: "danger" },
  "Важно": { Icon: TriangleAlert, tone: "warn" },
  "Можно улучшить": { Icon: TrendingUp, tone: "ok" },
} as const;

/* Мелочи карточки товара и подсказка действия: товары и артикулы выдуманы. */
const EXTRA: Record<string, { art: string; nm: string; tip: string; Icon: typeof Tag }> = {
  price: { art: "RY-014", nm: "184 502 913", tip: "Поднять цену до 1 942 ₽: прибыль с продажи станет +212 ₽.", Icon: Tag },
  reviews: { art: "KR-207", nm: "201 336 458", tip: "Ответить сегодня: ответ увидят все, кто читает отзывы.", Icon: MessageSquareReply },
  ads: { art: "SV-088", nm: "177 904 215", tip: "Снизить ставку со 140 до 95 ₽ и сохранить заказы.", Icon: Megaphone },
  stock: { art: "SI-031", nm: "190 662 740", tip: "Добавить 240 шт. в план поставок: запаса хватит на 78 дней.", Icon: PackagePlus },
  cards: { art: "KR-207", nm: "201 336 458", tip: "Переписать описание и добавить недостающие фото.", Icon: PencilLine },
};

/** Первая часть фразы выделяется жирным, как «факт» в задаче продукта. */
function splitFact(text: string): [string, string] {
  const k = text.indexOf(", ");
  if (k > 0) return [text.slice(0, k + 1), text.slice(k + 1)];
  const d = text.indexOf(". ");
  return d > 0 ? [text.slice(0, d + 1), text.slice(d + 1)] : [text, ""];
}

function ProductRow({ d, big = false }: { d: Dom; big?: boolean }) {
  const x = EXTRA[d.id];
  return (
    <div className={a.pr} data-big={big}>
      <Photo id={d.photo} size={big ? 84 : 64} radius={12} />
      <span>
        <b>{d.product}</b>
        <em><i>{x.art}</i>nm {x.nm}</em>
      </span>
    </div>
  );
}

function TaskCard({ d, phase, undone, onAct, onConfirm, onUndo }: { d: Dom; phase: number; undone: boolean; onAct: () => void; onConfirm: () => void; onUndo: () => void }) {
  const t = d.task;
  const x = EXTRA[d.id];
  const sev = SEV[t.prio];
  const [fact, cause] = splitFact(t.why);
  const main = t.nums.slice(0, 2);
  const rest = t.nums.slice(2);
  return (
    <div className={a.card}>
      <div className={a.cols}>
        <div className={a.tmain}>
          <div className={a.badges}>
            <span className={a.sev} data-t={sev.tone}><sev.Icon size={14} strokeWidth={2} aria-hidden />{t.prio}</span>
            <span className={a.cat}>{d.tab}</span>
          </div>
          <h4>{t.title}</h4>
          <p className={a.why}><b>{fact}</b>{cause}</p>
          <ProductRow d={d} big />
          <p className={a.tip}><Lightbulb size={19} strokeWidth={1.75} aria-hidden /><span>{x.tip}</span></p>
        </div>
        <div className={a.ev}>
          <dl className={a.evMain}>{main.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>
          {rest.length > 0 && <dl className={a.evRest}>{rest.map(([n, v]) => <div key={n}><dt>{n}</dt><dd>{v}</dd></div>)}</dl>}
        </div>
        <div className={a.acts}>
          <button type="button" className={a.dark} data-hot={phase === 0} onClick={onAct}><x.Icon size={17} strokeWidth={1.75} aria-hidden />{t.action}</button>
          <div className={a.pair}>
            <button type="button" className={a.sec} disabled><CircleCheck size={17} strokeWidth={2.25} aria-hidden />Выполнено</button>
            <button type="button" className={a.sec} disabled><EyeOff size={16} strokeWidth={1.75} aria-hidden />Скрыть</button>
          </div>
        </div>
      </div>
      <div className={a.foot}>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={phase === 2 ? "done" : "hint"} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35, ease: EASE }}>
            {phase === 2 ? (
              <div className={a.done} data-undone={undone}>
                <span><Tick size={16} stroke={3.6} /></span>
                <div><b>{undone ? t.undo : t.done}</b><small>Записано в журнал действий</small></div>
                <button type="button" className={a.sec} onClick={onUndo}><Undo2 size={16} strokeWidth={1.75} aria-hidden />{undone ? "Сделать снова" : "Отменить действие"}</button>
              </div>
            ) : (
              <p className={a.hint}><span>Найдено при утренней проверке магазина</span><span>Любое изменение можно вернуть</span></p>
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <AnimatePresence>
        {phase === 1 && (
          <motion.div className={a.sheet} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }}>
            <motion.div className={a.dlg} initial={{ opacity: 0, y: 16, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.4, ease: EASE }}>
              <h5>{t.action}?</h5>
              <small>Агент подготовил. Ничего не изменится без вашего «да».</small>
              {t.draft ? <p className={a.draft}>{t.draft}</p> : (
                <div className={a.rows}><div className={a.rowsHead}><span /><span>Было</span><span>Станет</span></div>{t.rows!.map(([n, f, to]) => <div key={n}><span>{n}</span><s>{f}</s><b>{to}</b></div>)}</div>
              )}
              <div className={a.actions}>
                <button type="button" className={a.dark} data-hot onClick={onConfirm}>Подтвердить</button>
                <button type="button" className={a.sec} disabled>Отмена</button>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function stepIcon(i: number, s: Step) {
  if (s.who === "Вы") return { Icon: Eye, tone: "review" };
  if (i === 0) return { Icon: Zap, tone: "now" };
  return { Icon: CalendarClock, tone: "later" };
}

function PlanCard({ d, lit, accepted, onAccept }: { d: Dom; lit: number; accepted: boolean; onAccept: () => void }) {
  const p = d.plan;
  const n = accepted ? p.steps.length : lit;
  return (
    <div className={`${a.card} ${a.planCard}`}>
      <div className={a.badges}>
        <span className={a.planTag}>Стратегия · {p.steps.length} шага, {p.days}</span>
        <span className={a.cat}>{d.tab}</span>
        <span className={a.mini}><Photo id={d.photo} size={26} radius={8} />{d.product}</span>
      </div>
      <h4>{p.title}</h4>
      <div className={a.pcols}>
        <div className={a.pleft}>
          <div className={a.goal}>
            <p><Flag size={15} strokeWidth={1.75} aria-hidden />Цель стратегии</p>
            <b>{p.goal}</b>
          </div>
          <div className={a.three}>
            <section data-t="ok"><h5><span><Target size={14} strokeWidth={2} aria-hidden /></span>Как поймём, что помогло</h5><p>{p.check}</p></section>
            <section data-t="warn"><h5><span><ShieldAlert size={14} strokeWidth={2} aria-hidden /></span>Не должно ухудшиться</h5><p>{p.guard}</p></section>
            <section data-t="plain"><h5><span><LifeBuoy size={14} strokeWidth={2} aria-hidden /></span>Если не поможет</h5><p>{p.fallback}</p></section>
          </div>
        </div>
        <div className={a.pright}>
          <p className={a.ph}>План по срокам<small>{p.steps.length} шага</small></p>
          <ol className={a.timeline}>
            {p.steps.map((s, i) => {
              const ic = stepIcon(i, s);
              const cond = s.cond ? s.cond.replace(/^Только если\s*/, "") : "";
              return (
                <li key={s.text} data-on={i < n}>
                  <span className={a.num}>{i + 1}</span>
                  <div className={a.step}>
                    <div className={a.stepTop}>
                      <span className={a.when}><span className={a.ic} data-t={ic.tone}><ic.Icon size={13} strokeWidth={2} aria-hidden /></span>{s.when}</span>
                      <span className={a.who} data-me={s.who === "Вы"}>{s.who === "Вы" ? <User size={12} strokeWidth={2} aria-hidden /> : <Bot size={12} strokeWidth={2} aria-hidden />}{s.who}</span>
                    </div>
                    {s.cond && <div className={a.cond}><GitBranch size={14} strokeWidth={2} aria-hidden /><span><b>Только если: </b>{cond}</span></div>}
                    <p>{s.text}</p>
                  </div>
                </li>
              );
            })}
          </ol>
        </div>
      </div>
      <div className={a.planFoot}>
        <div className={a.actions}>
          <button type="button" className={a.dark} data-hot={!accepted} onClick={onAccept} disabled={accepted}>{accepted ? "Стратегия принята, агент начал" : "Принять стратегию"}</button>
          <button type="button" className={a.sec} disabled>Скрыть</button>
        </div>
        <span className={a.autoInline}><span className={a.sw} data-on aria-hidden />Агент делает свои шаги сам</span>
      </div>
    </div>
  );
}

export function Abilities() {
  const calm = useCalm();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.4 });
  const [dom, setDom] = useState(0);
  const [mode, setMode] = useState<"task" | "plan">("task");
  const [auto, setAuto] = useState(true);
  const [undone, setUndone] = useState(false);
  const [accepted, setAccepted] = useState(false);
  const run = seen && auto && !calm;
  const [phase, setPhase] = useLoop(3, 3000, run && mode === "task", 5200);
  const [lit, setLit] = useLoop(5, 1500, run && mode === "plan", 4200);
  const d = DOMS[dom];

  const reset = () => { setPhase(0); setLit(0); setUndone(false); setAccepted(false); setAuto(true); };

  return (
    <section className={a.section} id="how" aria-labelledby="ab-h">
      <Reveal className={a.head}>
        <h2 id="ab-h">Дела, которые агент берёт на себя</h2>
        <p>Агент превращает проблему магазина в задачу, а сложную проблему в стратегию по дням. Решаете вы, одной кнопкой.</p>
      </Reveal>
      <div ref={ref} className={a.board} style={{ ["--c" as string]: d.c, ["--w" as string]: d.w }}>
        <div className={a.left}>
          <div className={a.tabs} role="tablist" aria-label="Область магазина">
            {DOMS.map((x, i) => (
              <button type="button" role="tab" aria-selected={i === dom} key={x.id} onClick={() => { setDom(i); reset(); }} style={{ ["--c" as string]: x.c }}>{x.tab}</button>
            ))}
          </div>
          <div className={a.modes} role="tablist" aria-label="Задача или стратегия">
            <button type="button" role="tab" aria-selected={mode === "task"} onClick={() => { setMode("task"); reset(); }}>
              <b>Задача</b>
              <small>Одно действие на сегодня. Агент готовит, вы подтверждаете.</small>
            </button>
            <button type="button" role="tab" aria-selected={mode === "plan"} onClick={() => { setMode("plan"); reset(); }}>
              <b>Стратегия</b>
              <small>Несколько шагов по дням, когда одним действием проблему не решить.</small>
            </button>
          </div>
          <ul className={a.points}>
            <li><Tick size={11} stroke={3.8} />Каждое действие записывается в журнал</li>
            <li><Tick size={11} stroke={3.8} />Любое изменение можно отменить</li>
            <li><Tick size={11} stroke={3.8} />Любую задачу можно написать агенту в чате</li>
          </ul>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={`${dom}-${mode}`} className={a.stageWrap} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.4, ease: EASE }}>
            {mode === "task" ? (
              <TaskCard d={d} phase={calm ? 2 : phase} undone={undone} onAct={() => { setAuto(false); setPhase(1); }} onConfirm={() => setPhase(2)} onUndo={() => setUndone((u) => !u)} />
            ) : (
              <PlanCard d={d} lit={calm ? 4 : lit} accepted={accepted} onAccept={() => { setAuto(false); setAccepted(true); }} />
            )}
          </motion.div>
        </AnimatePresence>
      </div>
      <Reveal delay={0.1}>
        <div className={a.cta}>
          <div>
            <h3>Это лишь часть</h3>
            <p>Полный список задач и стратегий, экраны и настройки на отдельной странице.</p>
          </div>
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: 12 }}>
            <Link href="/demo/agent" className={`${a.btn} ${a.demoBtn}`}>Посмотреть демо</Link>
            <Link href="/new/agent" className={a.btn}>Смотреть все возможности</Link>
          </div>
        </div>
      </Reveal>
    </section>
  );
}
