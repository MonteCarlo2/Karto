"use client";

import { AnimatePresence, motion, useInView } from "framer-motion";
import { MousePointer2 } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EASE, Reveal, useCalm } from "./shared";
import { Photo, Tick, rub, useNarrow, type ProductKey } from "./ui";
import b from "./blocks.module.css";

/* ───── 1. находит ───── */

const FOUND: { id: ProductKey; what: string; hot: boolean }[] = [
  { id: "backpack", what: "Продажа в минус: −164 ₽", hot: true },
  { id: "inzhir", what: "0 шт. на остатке", hot: true },
  { id: "graphite", what: "Продажи выросли на 900%, проверьте запас", hot: false },
  { id: "planter", what: "4 шт. на остатке", hot: false },
  { id: "cedar", what: "12 шт. на остатке", hot: false },
];

function Found() {
  return (
    <div className={b.panel}>
      <div className={b.panelHead}>
        <h4>Проверка магазина</h4>
        <span className={b.pill}>36 проверок</span>
      </div>
      <div className={b.foundWrap}>
        <span className={b.sweep} aria-hidden />
      <ul className={b.found}>
        {FOUND.map((r, i) => (
          <li key={r.id}>
            <Photo id={r.id} size={44} />
            <b>{r.id === "backpack" ? "Рюкзак городской женский" : r.id === "inzhir" ? "Свеча соевая «Инжир»" : r.id === "graphite" ? "Рюкзак повседневный, графит" : r.id === "planter" ? "Кашпо керамическое" : "Свеча в стекле «Кедр»"}</b>
            <span className={`${b.badge} ${r.hot ? b.hot : b.warm}`} style={{ animationDelay: `${0.5 + i * 0.5}s` }}>{r.what}</span>
          </li>
        ))}
      </ul>
      </div>
      <p className={b.panelFoot}>Найдено 15 задач. Сверху то, что стоит дороже всего.</p>
    </div>
  );
}

/* ───── 2. объясняет: двигайте цену ───── */

// Пример: себестоимость 1 100 ₽, остальные расходы растут вместе с ценой. Безубыточная цена 1 942 ₽.
const COST = 1100;
const profitAt = (p: number) => Math.round(0.6457 * p - 1254) + 0;

function Why() {
  const [price, setPrice] = useState(1688);
  const profit = profitAt(price);
  const rest = price - COST - profit;
  const max = 2600;
  const bad = profit < 0;
  return (
    <div className={b.panel}>
      <div className={b.panelHead}>
        <h4>Рюкзак городской женский</h4>
        <span className={b.pill}>пример расчёта</span>
      </div>
      <div className={b.why}>
        <small>С одной продажи остаётся</small>
        <strong data-bad={bad}>{rub(profit)}</strong>
        <ul>
          <li><span>Цена для покупателя</span><b>{rub(price)}</b><i style={{ width: `${(price / max) * 100}%` }} data-k="price" /></li>
          <li><span>Себестоимость</span><b>{rub(COST)}</b><i style={{ width: `${(COST / max) * 100}%` }} data-k="cost" /></li>
          <li><span>Комиссия, логистика, налоги</span><b>{rub(rest)}</b><i style={{ width: `${(rest / max) * 100}%` }} data-k="rest" /></li>
        </ul>
        <label className={b.range}>
          <span>Цена</span>
          <input type="range" min={1400} max={2600} step={2} value={price} onChange={(e) => setPrice(Number(e.target.value))} aria-label="Цена товара" />
          <em style={{ left: `${((1942 - 1400) / 1200) * 100}%` }} aria-hidden>безубыточная</em>
        </label>
        <button type="button" className={b.snap} onClick={() => setPrice(1942)}>
          <Tick size={15} stroke={3.2} />Поставить 1 942 ₽
        </button>
      </div>
      <p className={b.panelFoot}>Двигайте цену. Свои цифры агент берёт из вашего магазина, а не из примера.</p>
    </div>
  );
}

/* ───── 3. спрашивает ───── */

function Confirm() {
  const calm = useCalm();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.6 });
  const [done, setDone] = useState(false);
  const [press, setPress] = useState(false);
  const [auto, setAuto] = useState(true);

  useEffect(() => {
    if (!auto || !seen || calm || done) return;
    const t = setTimeout(() => {
      setPress(true);
      setTimeout(() => { setPress(false); setDone(true); }, 380);
    }, 2600);
    return () => clearTimeout(t);
  }, [auto, seen, calm, done]);

  return (
    <div ref={ref} className={b.panel}>
      <div className={b.panelHead}>
        <h4>Исправление цены</h4>
        <span className={b.pill}>нужно ваше «да»</span>
      </div>
      <div className={b.cHead}>
        <Photo id="backpack" size={52} />
        <div><b>Рюкзак городской женский для ноутбука</b><small>Артикул ART-481901</small></div>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {!done ? (
          <motion.div key="q" exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.25 }}>
            <div className={b.was}>
              <div><small>Сейчас</small><b>1 688 ₽</b></div>
              <span aria-hidden>→</span>
              <div data-next><small>Станет</small><b>1 942 ₽</b></div>
            </div>
            <dl className={b.rows}>
              <div><dt>Базовая цена WB</dt><dd>2 110 → 2 428 ₽</dd></div>
              <div><dt>Ваша скидка</dt><dd>20%, не меняется</dd></div>
            </dl>
            <p className={b.cNote}>Это можно отменить: после выполнения здесь появится кнопка «Вернуть как было».</p>
            <div className={b.cActs}>
              <button type="button" className={b.no} onClick={() => setAuto(false)}>Не выполнять</button>
              <button type="button" className={`${b.yes} ${press ? b.pressed : ""}`} onClick={() => { setAuto(false); setDone(true); }}>
                <Tick size={16} stroke={3.4} />Выполнить
              </button>
              {auto && !calm && (
                <motion.span className={b.cursor} initial={{ x: -140, y: -120, opacity: 0 }} animate={seen ? { x: 0, y: 0, opacity: 1 } : {}} transition={{ delay: 0.6, duration: 1.7, ease: EASE }} aria-hidden>
                  <MousePointer2 size={26} fill="#011408" stroke="#fff" strokeWidth={1.4} />
                </motion.span>
              )}
            </div>
          </motion.div>
        ) : (
          <motion.div key="d" className={b.sent} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>
            <span className={b.doneTick}><Tick size={30} stroke={3.4} color="#011408" /></span>
            <h3>Цена отправлена</h3>
            <p>Wildberries принял 1 942 ₽. Действие записано в журнал.</p>
            <button type="button" onClick={() => { setAuto(false); setDone(false); }}>Вернуть как было</button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ───── 4. исправляет и помнит ───── */

const LOG: { time: string; text: string; undo: boolean }[] = [
  { time: "09:14", text: "Цена рюкзака: 1 688 → 1 942 ₽", undo: true },
  { time: "09:31", text: "Ставка кампании «Рюкзаки»: 14 → 11 ₽", undo: true },
  { time: "10:05", text: "Минус-фраза «бесплатно» добавлена в кампанию", undo: true },
  { time: "10:20", text: "Ответ на отзыв отправлен покупателю", undo: false },
];

function Journal() {
  const [back, setBack] = useState<number[]>([]);
  const toggle = (i: number) => setBack((v) => (v.includes(i) ? v.filter((x) => x !== i) : [...v, i]));
  return (
    <div className={b.panel}>
      <div className={b.panelHead}>
        <h4>Журнал действий</h4>
        <span className={b.pill}>пример</span>
      </div>
      <ul className={b.log}>
        {LOG.map((l, i) => {
          const undone = back.includes(i);
          return (
            <motion.li key={l.time} initial={{ opacity: 0, x: -14 }} animate={{ opacity: 1, x: 0 }} transition={{ delay: 0.15 + i * 0.12, duration: 0.5, ease: EASE }} data-undone={undone}>
              <time>{l.time}</time>
              <span>{l.text}</span>
              {l.undo ? (
                <button type="button" onClick={() => toggle(i)}>{undone ? "Возвращено ✓" : "Вернуть"}</button>
              ) : (
                <em>отозвать нельзя</em>
              )}
            </motion.li>
          );
        })}
      </ul>
      <p className={b.panelFoot}>Цену, рекламу и тексты можно вернуть. Отправленный ответ покупателю нельзя, поэтому его вы читаете до отправки.</p>
    </div>
  );
}

/* ───── сам блок ───── */

const STEPS: { name: string; text: string; chips?: string[]; panel: () => ReactNode }[] = [
  {
    name: "Находит",
    text: "Проходит по каждому товару и по всему магазину сразу, пока вы заняты своими делами.",
    chips: ["Деньги", "Продажи", "Склад", "Карточки", "Покупатели"],
    panel: () => <Found />,
  },
  {
    name: "Объясняет",
    text: "Каждая проблема в рублях: сколько вы теряете и при какой цене выйдете в ноль.",
    panel: () => <Why />,
  },
  {
    name: "Спрашивает",
    text: "Перед записью в кабинет показывает «было» и «станет». Не согласны, ничего не меняется.",
    panel: () => <Confirm />,
  },
  {
    name: "Исправляет и помнит",
    text: "Записывает в Wildberries и ведёт журнал. Если передумали, возвращает как было.",
    panel: () => <Journal />,
  },
];

export function Story() {
  const narrow = useNarrow();
  const [active, setActive] = useState(0);
  const refs = useRef<(HTMLDivElement | null)[]>([]);

  useEffect(() => {
    if (narrow) return;
    const io = new IntersectionObserver(
      (list) => list.forEach((e) => e.isIntersecting && setActive(Number((e.target as HTMLElement).dataset.i))),
      { rootMargin: "-42% 0px -42% 0px" },
    );
    refs.current.forEach((el) => el && io.observe(el));
    return () => io.disconnect();
  }, [narrow]);

  return (
    <section className={b.story} id="how">
      <Reveal className={b.storyHead}>
        <h2>Находит, объясняет, спрашивает, исправляет</h2>
      </Reveal>
      <div className={b.storyGrid}>
        <div className={b.steps}>
          {STEPS.map((st, i) => (
            <div key={st.name} className={b.step} data-active={narrow || active === i} data-i={i} ref={(el) => { refs.current[i] = el; }}>
              <span className={b.stepNum}>{active > i && !narrow ? <Tick size={18} stroke={3.4} color="#011408" /> : i + 1}</span>
              <h3>{st.name}</h3>
              <p>{st.text}</p>
              {st.chips && <div className={b.chips}>{st.chips.map((c) => <span key={c}>{c}</span>)}</div>}
              {narrow && <div className={b.inlinePanel}>{st.panel()}</div>}
            </div>
          ))}
        </div>
        {!narrow && (
          <div className={b.stick}>
            <div className={b.stage}>
              <AnimatePresence mode="wait">
                <motion.div key={active} initial={{ opacity: 0, y: 24, scale: 0.98 }} animate={{ opacity: 1, y: 0, scale: 1 }} exit={{ opacity: 0, y: -16 }} transition={{ duration: 0.45, ease: EASE }}>
                  {STEPS[active].panel()}
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
