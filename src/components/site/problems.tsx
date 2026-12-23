"use client";

import { AnimatePresence, motion, useInView } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { EASE, useCalm } from "./shared";
import { Photo, PRODUCTS, useNarrow, type ProductKey } from "./ui";
import p from "./problems.module.css";

/* Проблемы селлера: таблица обычного магазина. Одна проблема за экран: ячейка краснеет, внизу объяснение.
   Товары и цифры условные, как и на всей странице. */

type Col = "price" | "margin" | "stock" | "ads" | "rating";
const COLS: { id: Col; label: string }[] = [
  { id: "price", label: "Цена" }, { id: "margin", label: "Прибыль с продажи" }, { id: "stock", label: "Остаток" }, { id: "ads", label: "Реклама" }, { id: "rating", label: "Отзывы" },
];
type Row = { id: ProductKey; cells: Record<Col, string> };
const ROWS: Row[] = [
  { id: "backpack", cells: { price: "1 688 ₽", margin: "−164 ₽", stock: "212 шт.", ads: "ДРР 9%", rating: "4,8" } },
  { id: "inzhir", cells: { price: "1 861 ₽", margin: "+212 ₽", stock: "96 шт.", ads: "ДРР 12%", rating: "4,9" } },
  { id: "planter", cells: { price: "890 ₽", margin: "+148 ₽", stock: "320 шт.", ads: "ДРР 6%", rating: "4,7" } },
  { id: "cedar", cells: { price: "1 240 ₽", margin: "+305 ₽", stock: "0 шт.", ads: "ДРР 14%", rating: "4,9" } },
  { id: "graphite", cells: { price: "2 190 ₽", margin: "+410 ₽", stock: "58 шт.", ads: "0 заказов", rating: "2 ★" } },
];

const STEPS: { title: string; text: string; row: number; col: Col }[] = [
  { title: "Продажа в минус", text: "Цена не покрывает себестоимость, комиссию и логистику. Каждый заказ уменьшает прибыль, а в отчёте это не видно.", row: 0, col: "margin" },
  { title: "Акция уводит цену ниже себестоимости", text: "Товар попал в акцию с автоматической скидкой. Заказов больше, а прибыль уходит в минус.", row: 1, col: "price" },
  { title: "Товар зависает", text: "Продажи затихли, остаток почти не убывает. Деньги лежат на складе, и склад берёт за хранение.", row: 2, col: "stock" },
  { title: "Товар закончился", text: "Остатка нет, а реклама на этот товар продолжает тратить бюджет, и позиции в поиске падают.", row: 3, col: "stock" },
  { title: "Реклама тратит впустую", text: "Бюджет уходит, до заказов не доходит, и никто не заметил, пока не пришёл отчёт.", row: 4, col: "ads" },
  { title: "Отзыв без ответа", text: "Негатив лежит без ответа, и каждый новый покупатель его читает. Рейтинг падает, продажи следом.", row: 4, col: "rating" },
];

export function Problems() {
  const narrow = useNarrow();
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const seen = useInView(ref, { amount: 0.5 });
  const [at, setAt] = useState(0);
  const [started, setStarted] = useState(false);
  const last = STEPS.length - 1;
  const [ever, setEver] = useState(false);
  // Запускается, когда блок впервые увидели. Дальше живёт сам: шаги, 7 секунд покоя, снова.
  useEffect(() => {
    if (!seen || ever) return;
    const t = window.setTimeout(() => setEver(true), 0);
    return () => window.clearTimeout(t);
  }, [seen, ever]);
  useEffect(() => {
    if (!ever) return;
    if (!started) {
      const t = window.setTimeout(() => { setAt(0); setStarted(true); }, 500);
      return () => window.clearTimeout(t);
    }
    if (at < last) {
      const t = window.setTimeout(() => setAt((n) => n + 1), at === 0 ? 800 : 1500);
      return () => window.clearTimeout(t);
    }
    const t = window.setTimeout(() => setStarted(false), 7000);
    return () => window.clearTimeout(t);
  }, [ever, started, at, last]);
  const flat = narrow || calm;
  const act = flat ? STEPS.length - 1 : at;

  const table = (
    <div className={p.table} role="table" aria-label="Пример магазина">
      <div className={p.thead} role="row"><span>Товар</span>{COLS.map((c) => <span key={c.id}>{c.label}</span>)}</div>
      {ROWS.map((r, ri) => (
        <div key={r.id} className={p.tr} role="row">
          <div className={p.prod}><Photo id={r.id} size={64} radius={16} /><b>{PRODUCTS[r.id].short}</b></div>
          {COLS.map((c) => {
            const si = STEPS.findIndex((s) => s.row === ri && s.col === c.id);
            const lit = si >= 0 && si <= act && (started || flat);
            return (
              <span key={c.id} className={p.cell} data-lit={lit} data-now={si === act && !flat && started}>
                {r.cells[c.id]}
              </span>
            );
          })}
        </div>
      ))}
    </div>
  );

  const list = (
    <ol className={p.list}>
      {STEPS.map((s, i) => (
        <li key={s.title} data-on={i === act && (started || flat)} data-done={i < act && (started || flat)}>
          <button type="button" className={p.item} onClick={() => { setStarted(true); setAt(i); }} aria-pressed={i === act}>
            <span className={p.mark} aria-hidden />
            <div><b>{s.title}</b><small>{s.text}</small></div>
          </button>
        </li>
      ))}
    </ol>
  );

  if (flat) {
    return (
      <section className={p.flat} id="problems" aria-labelledby="prob-h">
        <h2 id="prob-h">Что идёт не так в обычном магазине</h2>
        <p>Эти потери почти не видны, пока вы смотрите на общие цифры.</p>
        {list}
        <div className={p.scroll}>{table}</div>
      </section>
    );
  }

  return (
    <section ref={ref} className={p.section} id="problems" aria-labelledby="prob-h">
      <div className={p.sticky}>
        <div className={p.left}>
          <h2 id="prob-h">Что идёт не так в обычном магазине</h2>
          <p>Эти потери почти не видны, пока вы смотрите на общие цифры.</p>
          {list}
        </div>
        <div className={p.right}>
          <div className={p.window}>
            <div className={p.bar}>
              <span className={p.dots} aria-hidden><i /><i /><i /></span>
              <b>Мои товары</b>
              <div className={p.counter} role="status" aria-label={`Найдено проблем: ${started ? act + 1 : 0} из ${STEPS.length}`}>
                <span>Найдено проблем</span>
                <div className={p.odo} aria-hidden>
                  <motion.div className={p.reel} animate={{ y: -act * 46 }} transition={{ duration: 0.7, ease: EASE }}>
                    {STEPS.map((_, i) => <b key={i}>{i + 1}</b>)}
                  </motion.div>
                </div>
                <i aria-hidden>/ {STEPS.length}</i>
              </div>
            </div>
            {table}
            <div className={p.note}>
              <AnimatePresence mode="wait" initial={false}>
                <motion.div key={act} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.4, ease: EASE }}>
                  <b>{STEPS[act].title}</b>
                  <span>{PRODUCTS[ROWS[STEPS[act].row].id].short}</span>
                </motion.div>
              </AnimatePresence>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
