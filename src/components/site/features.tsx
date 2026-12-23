"use client";

import { AnimatePresence, motion, useMotionValueEvent, useScroll } from "framer-motion";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { Photo, Tick, rub, useNarrow } from "./ui";
import { useCalm } from "./shared";
import f from "./features.module.css";

/* Возможности агента: экраны кабинета. Каждый экран сам разыгрывает свою сцену, когда появляется:
   считаются числа, печатается ответ, курсор нажимает кнопку, и экран отвечает.
   Товары и цифры выдуманы для примера; названия задач взяты из настоящего списка проверок кабинета. */

/* ───── помощники анимации ───── */

function useCount(to: number, from = 0, ms = 1300, delay = 300) {
  const calm = useCalm();
  const [v, setV] = useState(from);
  useEffect(() => {
    if (calm) return;
    let raf = 0, t0 = 0;
    const t = window.setTimeout(() => {
      const step = (now: number) => {
        if (!t0) t0 = now;
        const k = Math.min(1, (now - t0) / ms);
        setV(Math.round(from + (to - from) * (1 - Math.pow(1 - k, 3))));
        if (k < 1) raf = requestAnimationFrame(step);
      };
      raf = requestAnimationFrame(step);
    }, delay);
    return () => { window.clearTimeout(t); cancelAnimationFrame(raf); };
  }, [to, from, ms, delay, calm]);
  return calm ? to : v;
}

function useTyped(text: string, delay = 500, cps = 55) {
  const calm = useCalm();
  const [st, setSt] = useState({ t: text, n: 0 });
  useEffect(() => {
    if (calm) return;
    let iv = 0;
    const t = window.setTimeout(() => {
      let k = 0;
      iv = window.setInterval(() => {
        k += 1;
        setSt({ t: text, n: k });
        if (k >= text.length) window.clearInterval(iv);
      }, 1000 / cps);
    }, delay);
    return () => { window.clearTimeout(t); window.clearInterval(iv); };
  }, [text, delay, cps, calm]);
  if (calm) return text;
  return text.slice(0, st.t === text ? st.n : 0);
}

function useOn(delay: number) {
  const calm = useCalm();
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (calm) return;
    const t = window.setTimeout(() => setOn(true), delay);
    return () => window.clearTimeout(t);
  }, [delay, calm]);
  return calm || on;
}

/* ───── кнопка подтверждения: нажимается рукой, а если задан auto, то сама, с курсором ───── */

function Yes({ label, done, auto, onChange }: { label: string; done: string; auto?: number; onChange?: (ok: boolean) => void }) {
  const calm = useCalm();
  const [ok, setOk] = useState(false);
  const [moved, setMoved] = useState(false);
  const set = (v: boolean) => { setOk(v); onChange?.(v); };
  useEffect(() => {
    if (auto === undefined || calm) return;
    const t = window.setTimeout(() => set(true), auto + 1150);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [auto, calm]);
  return (
    <button type="button" className={f.yes} data-done={ok} onClick={() => { setMoved(true); set(!ok); }} aria-pressed={ok}>
      <Tick size={16} stroke={3.4} />
      <span key={String(ok)} className={f.yesText}>{ok ? done : label}</span>
      {ok && <small className={f.undo}>вернуть</small>}
      {auto !== undefined && !calm && !moved && (
        <svg className={f.cursor} style={{ animationDelay: `${auto}ms` }} width="26" height="26" viewBox="0 0 24 24" aria-hidden>
          <path d="M5 3l14 7.2-6.2 1.9L9.6 18.5 5 3z" fill="#fff" stroke="#011408" strokeWidth="1.6" strokeLinejoin="round" />
        </svg>
      )}
    </button>
  );
}

/* ───── окно ───── */

function Frame({ title, tag, children }: { title: string; tag?: string; children: ReactNode }) {
  return (
    <div className={f.frame}>
      <div className={f.bar}>
        <span className={f.dots} aria-hidden><i /><i /><i /></span>
        <b>{title}</b>
        {tag && <em>{tag}</em>}
      </div>
      <div className={f.body}>{children}</div>
    </div>
  );
}

/* ───── экраны ───── */

function Prices() {
  const [sent, setSent] = useState(false);
  const price = useCount(1942, 1688, 1400, 500);
  const lost = useCount(164, 0, 900, 300);
  return (
    <Frame title="Цены и акции" tag="3 предложения">
      <ul className={f.rows}>
        <li style={{ ["--i" as string]: 0 }}>
          <Photo id="backpack" size={48} radius={12} />
          <div className={f.main}><b>Рюкзак городской женский</b><small>{sent ? "Теперь с каждой продажи +" + 212 + " ₽" : `С каждой продажи −${lost} ₽`}</small></div>
          <div className={f.move}><s>1 688 ₽</s><i>→</i><strong>{rub(price)}</strong></div>
          <span className={f.chip} data-kind={sent ? "good" : "bad"}>{sent ? "Исправлено" : "Убыток"}</span>
        </li>
        <li style={{ ["--i" as string]: 1 }}>
          <Photo id="inzhir" size={48} radius={12} />
          <div className={f.main}><b>Свеча соевая «Инжир»</b><small>Цена в акции не покрывает себестоимость</small></div>
          <div className={f.move}><s>в акции −15%</s><i>→</i><strong>{sent ? "вышла из акции" : "выйти из акции"}</strong></div>
          <span className={f.chip} data-kind={sent ? "good" : "bad"}>{sent ? "Вышла" : "Акция в минус"}</span>
        </li>
        <li style={{ ["--i" as string]: 2 }}>
          <Photo id="graphite" size={48} radius={12} />
          <div className={f.main}><b>Рюкзак повседневный, графит</b><small>Цена входа 2 190 ₽ даёт +212 ₽ с продажи</small></div>
          <div className={f.move}><s>без акции</s><i>→</i><strong>{sent ? "в акции" : "добавить в акцию"}</strong></div>
          <span className={f.chip} data-kind="good">{sent ? "Участвует" : "Можно заработать"}</span>
        </li>
      </ul>
      <div className={f.foot}>
        <Yes label="Подтвердить всё" done="Цены отправлены в Wildberries" auto={2600} onChange={setSent} />
        <span className={f.no}>Выбрать по одному</span>
        <small>В Wildberries уйдёт только после вашего «да». Любое изменение можно вернуть.</small>
      </div>
    </Frame>
  );
}

const REVIEWS = [
  { s: 2, t: "Молния заедает, расстроен", w: "без ответа 26 ч", hot: true, r: "Здравствуйте! Сожалеем, что молния подвела. Напишите номер заказа в чате с продавцом: заменим рюкзак или вернём деньги. Спасибо, что сообщили." },
  { s: 5, t: "Пахнет чудесно, горит ровно", w: "без ответа 3 ч", hot: false, r: "Спасибо за тёплый отзыв! Рады, что свеча радует ароматом. Будем ждать вас снова." },
  { s: 4, t: "Подойдёт ли под ноутбук 16 дюймов?", w: "вопрос, 5 ч", hot: false, r: "Здравствуйте! Да, отделение рассчитано на ноутбук до 16 дюймов, лишнее место остаётся под зарядное устройство." },
];

function Reviews() {
  const [sel, setSel] = useState(0);
  const [hand, setHand] = useState(false);
  const [sent, setSent] = useState<Record<number, boolean>>({});
  const typed = useTyped(REVIEWS[sel].r, hand ? 100 : 700, hand ? 120 : 60);
  return (
    <Frame title="Отзывы и вопросы" tag={`${7 - Object.values(sent).filter(Boolean).length} без ответа`}>
      <div className={f.split}>
        <ul className={f.list}>
          {REVIEWS.map((r, i) => (
            <li key={r.t} data-on={i === sel} data-sent={!!sent[i]} style={{ ["--i" as string]: i }}>
              <button type="button" className={f.pick} onClick={() => { setHand(true); setSel(i); }} aria-pressed={i === sel}>
                <span className={f.stars} aria-label={`${r.s} из 5`}>{"★".repeat(r.s)}<u>{"★".repeat(5 - r.s)}</u></span>
                <b>{r.t}</b>
                <small data-hot={r.hot && !sent[i]}>{sent[i] ? "ответ отправлен" : r.w}</small>
              </button>
            </li>
          ))}
        </ul>
        <div className={f.reply}>
          <small>Черновик ответа агента</small>
          <p className={f.typed}>{typed}<span className={f.caret} data-done={typed.length === REVIEWS[sel].r.length} /></p>
          <div className={f.foot}>
            <Yes key={sel} label="Отправить" done="Ответ отправлен" auto={hand ? undefined : 4300} onChange={(ok) => setSent((o) => ({ ...o, [sel]: ok }))} />
            <span className={f.no}>Изменить</span>
          </div>
        </div>
      </div>
      <p className={f.note}>Негатив агент ставит наверх. Положительные отзывы может закрывать сам, если вы это разрешите.</p>
    </Frame>
  );
}

function Ads() {
  const [sent, setSent] = useState(false);
  const rows = [
    { n: "Рюкзаки, поиск", spend: "18 400 ₽", ord: 41, drr: 31, m: 24, note: "ДРР выше маржи: снизить ставку 140 → 95 ₽", after: "Ставка снижена до 95 ₽", kind: "bad" },
    { n: "Свечи, каталог", spend: "6 200 ₽", ord: 38, drr: 9, m: 22, note: "ДРР заметно ниже маржи: можно увеличить бюджет", after: "Бюджет можно увеличить", kind: "good" },
    { n: "Кашпо, поиск", spend: "3 100 ₽", ord: 0, drr: 0, m: 0, note: "Реклама без заказов: остановить", after: "Кампания остановлена", kind: "bad" },
  ];
  return (
    <Frame title="Реклама" tag="3 кампании">
      <ul className={f.rows}>
        {rows.map((r, i) => {
          const drr = sent && i === 0 ? 14 : r.drr;
          const kind = sent && r.kind === "bad" ? "good" : r.kind;
          return (
            <li key={r.n} style={{ ["--i" as string]: i }} data-wide>
              <div className={f.main}><b>{r.n}</b><small>Расход за неделю {r.spend}, заказов {r.ord}</small></div>
              <div className={f.bars} aria-hidden>
                <span><i style={{ width: `${Math.max(drr, 2) * 2.4}%`, transition: "width 1.1s cubic-bezier(.22,1,.36,1), background .5s" }} data-kind={kind} /></span>
                <small>{r.ord ? `ДРР ${drr}%, маржа ${r.m}%` : "ДРР не считается"}</small>
              </div>
              <span className={f.chip} data-kind={kind}>{sent ? r.after : r.note}</span>
            </li>
          );
        })}
      </ul>
      <div className={f.foot}>
        <Yes label="Применить ставки" done="Ставки применены" auto={2400} onChange={setSent} />
        <small>Ставку меняет сам агент в рекламном кабинете. Прежнее значение хранится в журнале.</small>
      </div>
    </Frame>
  );
}

function Stock() {
  const [sent, setSent] = useState(false);
  const rows = [
    { id: "cedar" as const, n: "Свеча в стекле «Кедр»", d: 9, t: "Закончится через 9 дн. Привезти 240 шт., заказать до 14 дек.", kind: "bad" },
    { id: "inzhir" as const, n: "Свеча соевая «Инжир»", d: 0, t: "Остаток 0, а продажи были. Реклама на нём уже остановлена", kind: "bad" },
    { id: "planter" as const, n: "Кашпо керамическое", d: 160, t: "Запас на 160 дн.: 86 400 ₽ зависли в товаре", kind: "warm" },
  ];
  const days = useCount(9, 40, 1400, 500);
  return (
    <Frame title="Склад и поставки" tag="3 задачи">
      <ul className={f.rows}>
        {rows.map((r, i) => (
          <li key={r.n} style={{ ["--i" as string]: i }} data-wide>
            <Photo id={r.id} size={48} radius={12} />
            <div className={f.main}><b>{r.n}</b><small>{i === 0 && sent ? "Поставка 240 шт. добавлена в план, заказать до 14 дек." : r.t}</small></div>
            <div className={f.bars} aria-hidden>
              <span><i style={{ width: `${Math.min(100, Math.max((i === 0 ? (sent ? 70 : days) : r.d) / 1.8, 3))}%`, transition: "width 1.1s cubic-bezier(.22,1,.36,1), background .5s" }} data-kind={i === 0 && sent ? "good" : r.kind} /></span>
              <small>{r.d === 0 ? "нет на складе" : i === 0 ? (sent ? "хватит с поставкой" : `хватит на ${days} дн.`) : `хватит на ${r.d} дн.`}</small>
            </div>
          </li>
        ))}
      </ul>
      <div className={f.foot}>
        <Yes label="Добавить в план поставок" done="Добавлено в план" auto={2400} onChange={setSent} />
        <small>Срок поставки, запас на оформление и «на сколько дней покрывать» агент берёт из ваших настроек.</small>
      </div>
    </Frame>
  );
}

function Cards() {
  const items = [
    { t: "Фото: 3 из 8 для полного балла", ok: false },
    { t: "Характеристики заполнены", ok: true },
    { t: "Описание слабое, мало ключевых слов", ok: false },
    { t: "Название в пределах лимита", ok: true },
  ];
  const [sent, setSent] = useState(false);
  const target = sent ? 84 : 62;
  const score = useCount(target, sent ? 62 : 0, sent ? 900 : 1500, sent ? 200 : 400);
  const text = "Городской рюкзак с отделением для ноутбука до 16 дюймов. Водоотталкивающая ткань, жёсткая спинка, потайной карман для документов.";
  const typed = useTyped(text, 1500, 70);
  const ring = useOn(150);
  return (
    <Frame title="Карточка товара" tag="Рюкзак городской женский">
      <div className={f.split}>
        <div className={f.score}>
          <svg viewBox="0 0 120 120" width="150" height="150" aria-hidden>
            <circle cx="60" cy="60" r="50" fill="none" stroke="#E0E9D0" strokeWidth="12" />
            <circle cx="60" cy="60" r="50" fill="none" stroke={sent ? "var(--green)" : "var(--lime-edge)"} strokeWidth="12" strokeLinecap="round" strokeDasharray={`${(ring ? target / 100 : 0) * 314} 314`} transform="rotate(-90 60 60)" style={{ transition: "stroke-dasharray 1.4s cubic-bezier(.22,1,.36,1), stroke .5s" }} />
          </svg>
          <b>{score}</b><small>из 100</small>
        </div>
        <ul className={f.checks}>
          {items.map((c, i) => {
            const ok = c.ok || (sent && i === 2);
            return (
              <li key={c.t} data-ok={ok} style={{ ["--i" as string]: i }}>
                <span>{ok ? <Tick size={14} stroke={3.6} /> : "!"}</span>{sent && i === 2 ? "Описание обновлено агентом" : c.t}
              </li>
            );
          })}
        </ul>
      </div>
      <div className={f.draft}>
        <small>Агент написал описание</small>
        <p className={f.typed}>{typed}<span className={f.caret} data-done={typed.length === text.length} /></p>
      </div>
      <div className={f.foot}>
        <Yes label="Обновить карточку" done="Карточка обновлена" auto={5600} onChange={setSent} />
        <span className={f.no}>Сделать фото в Мастерской</span>
      </div>
    </Frame>
  );
}

function Orders() {
  const [sent, setSent] = useState(false);
  const rows = [
    { id: "backpack" as const, n: "Рюкзак городской женский", t: "Логистика и хранение забирают 41% прибыли с продажи", w: 41, kind: "bad", l: "41% прибыли" },
    { id: "inzhir" as const, n: "Свеча соевая «Инжир»", t: "Выкуп 61% при вашей норме 80%: проверить причины возвратов", w: 61, kind: "warm", l: "выкуп 61%" },
    { id: "graphite" as const, n: "Рюкзак повседневный, графит", t: "Заказы идут ровно, выкуп 91%", w: 91, kind: "good", l: "выкуп 91%" },
  ];
  return (
    <Frame title="Заказы и логистика" tag={sent ? "2 задачи созданы" : "2 задачи"}>
      <ul className={f.rows}>
        {rows.map((r, i) => (
          <li key={r.n} style={{ ["--i" as string]: i }} data-wide>
            <Photo id={r.id} size={48} radius={12} />
            <div className={f.main}><b>{r.n}</b><small>{sent && i < 2 ? "Задача в списке: разобраться с причиной" : r.t}</small></div>
            <div className={f.bars} aria-hidden>
              <span><i style={{ width: `${r.w}%` }} data-kind={r.kind} /></span>
              <small>{r.l}</small>
            </div>
          </li>
        ))}
      </ul>
      <div className={f.foot}>
        <Yes label="Создать задачи" done="Задачи созданы" auto={2300} onChange={setSent} />
        <small>Нормы выкупа и доли логистики в прибыли задаются в ваших настройках.</small>
      </div>
    </Frame>
  );
}

function Money() {
  const bars = [38, 44, 41, 52, 57, 49, 63];
  const rev = useCount(412800, 0, 1500, 300);
  const prof = useCount(63400, 0, 1500, 450);
  const buy = useCount(88, 0, 1300, 600);
  const ad = useCount(27700, 0, 1500, 750);
  const vals = [rub(rev), rub(prof), `${buy}%`, rub(ad)];
  return (
    <Frame title="Деньги и аналитика" tag="Последние 7 недель">
      <div className={f.kpis}>
        {["Выручка", "Прибыль", "Выкуп", "Расходы на рекламу"].map((k, i) => (
          <div key={k} style={{ ["--i" as string]: i }}><small>{k}</small><b>{vals[i]}</b></div>
        ))}
      </div>
      <div className={f.chart} aria-hidden>
        {bars.map((v, i) => (
          <span key={i} style={{ ["--h" as string]: `${v}%`, ["--i" as string]: i }}><i /></span>
        ))}
      </div>
      <ul className={f.legend}>
        <li>Прибыль считается по каждому товару: цена, комиссия, логистика, хранение, реклама и ваша себестоимость.</li>
        <li>Воронка, выкуп, остатки и динамика продаж лежат рядом, а не в десяти отчётах WB.</li>
      </ul>
    </Frame>
  );
}

/* ───── шаги ───── */

export const STEPS: { title: string; lead: string; points: string[]; screen: ReactNode }[] = [
  {
    title: "Цены, акции и скидки",
    lead: "Агент видит, где вы теряете деньги на цене, и готовит исправление.",
    points: ["Находит продажи в минус и предлагает цену без убытка", "Проверяет акции: что уводит товар в минус, а куда стоит войти", "Следит за маржой по каждому товару"],
    screen: <Prices />,
  },
  {
    title: "Отзывы и вопросы",
    lead: "Каждый отзыв и вопрос получает ответ, негатив не лежит днями.",
    points: ["Пишет черновик ответа в вашем тоне", "Ставит наверх негатив и вопросы без ответа дольше суток", "Показывает рост доли плохих отзывов и падение оценки"],
    screen: <Reviews />,
  },
  {
    title: "Реклама",
    lead: "Реклама не должна тратить больше, чем товар зарабатывает.",
    points: ["Сравнивает ДРР с маржой товара", "Находит рекламу без заказов и на товаре без остатка", "Подсказывает, где бюджет можно увеличить"],
    screen: <Ads />,
  },
  {
    title: "Склад и поставки",
    lead: "Агент считает, сколько и когда привезти, чтобы не остаться без товара.",
    points: ["Предупреждает, что запас скоро закончится, и считает объём поставки", "Находит избыток и зависший капитал", "Учитывает срок поставки до склада WB"],
    screen: <Stock />,
  },
  {
    title: "Заказы и логистика",
    lead: "Агент следит, чтобы доставка и возвраты не съедали прибыль.",
    points: ["Находит товары, где логистика забирает слишком много", "Замечает низкий выкуп и рост возвратов", "Показывает, где разбираться в первую очередь"],
    screen: <Orders />,
  },
  {
    title: "Карточки товаров",
    lead: "Слабая карточка теряет заказы. Агент показывает, чего ей не хватает.",
    points: ["Оценивает заполненность карточки и число фото", "Пишет описание и название под поиск", "Фото и видео делаются рядом, в Мастерской"],
    screen: <Cards />,
  },
  {
    title: "Деньги и аналитика",
    lead: "Прибыль, выкуп, воронка и расходы собраны в один понятный разбор.",
    points: ["Прибыль по каждому товару, а не общая цифра", "Воронка, выкуп, остатки и динамика продаж", "Сообщает о резких изменениях сразу"],
    screen: <Money />,
  },
];

export function Features() {
  const narrow = useNarrow();
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const [idx, setIdx] = useState(0);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  useMotionValueEvent(scrollYProgress, "change", (v) => setIdx(Math.min(STEPS.length - 1, Math.max(0, Math.floor(v * STEPS.length)))));

  const go = (i: number) => {
    const el = ref.current;
    if (!el) return;
    const top = el.getBoundingClientRect().top + window.scrollY;
    const span = el.offsetHeight - window.innerHeight;
    window.scrollTo({ top: top + ((i + 0.5) / STEPS.length) * span, behavior: calm ? "auto" : "smooth" });
  };

  if (narrow) {
    return (
      <section className={f.flat} id="how" aria-labelledby="feat-h">
        <h2 id="feat-h">Всё, что агент делает за вас</h2>
        {STEPS.map((s, i) => (
          <div key={s.title} className={f.flatStep}>
            <span className={f.num}>{i + 1}</span>
            <h3>{s.title}</h3>
            <p>{s.lead}</p>
            <ul>{s.points.map((p) => <li key={p}>{p}</li>)}</ul>
            <div className={f.flatScreen}>{s.screen}</div>
          </div>
        ))}
      </section>
    );
  }

  const ease = [0.22, 1, 0.36, 1] as const;
  return (
    <section ref={ref} className={f.section} id="how" aria-label="Что делает агент" style={{ height: `${STEPS.length * 90 + 100}svh` }}>
      <div className={f.sticky}>
        <div className={f.left}>
          <h2>Всё, что агент делает за вас</h2>
          <ol className={f.agList}>
            {STEPS.map((s, i) => (
              <li key={s.title} data-on={i === idx} data-done={i < idx}>
                <button type="button" onClick={() => go(i)} aria-current={i === idx}>
                  <span className={f.num}>{i + 1}</span>
                  <span className={f.agText}>
                    <b>{s.title}</b>
                    <small>{s.lead}</small>
                  </span>
                </button>
              </li>
            ))}
          </ol>
        </div>
        <div className={f.screen}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={idx} initial={calm ? false : { opacity: 0, y: 40, scale: 0.985 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -30 }} transition={{ duration: 0.5, ease }}>
              {STEPS[idx].screen}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </section>
  );
}
