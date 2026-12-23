"use client";

import { AnimatePresence, motion, useScroll, useTransform } from "framer-motion";
import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useRef, useState } from "react";
import { EASE, Reveal, useCalm } from "./shared";
import { Mark, Tick } from "./ui";
import b from "./blocks.module.css";
import s from "./site.module.css";

/* ───── честно: кто что делает ───── */

const SPLIT = [
  { area: "Цена и скидки", self: ["Меняет цену и скидку ступенями", "Меняет скидку WB Клуба"], you: ["Цены по отдельным размерам"] },
  { area: "Реклама", self: ["Меняет ставки", "Ставит на паузу и запускает", "Пополняет бюджет и ставит дневной лимит", "Добавляет минус-фразы", "Создаёт тестовую кампанию без запуска"], you: ["Ставки по группам запросов"] },
  { area: "Карточки", self: ["Пишет название и описание", "Заполняет характеристики"], you: ["Фото и видео в карточке", "Новые карточки"] },
  { area: "Акции", self: ["Добавляет в акцию, проверив маржу", "Выводит из акции"], you: [] as string[] },
  { area: "Склад", self: [] as string[], you: ["Поставки и остатки: агент считает, сколько везти, а везёте вы"] },
];

export function Split() {
  const [i, setI] = useState(0);
  const cur = SPLIT[i];
  return (
    <section className={b.split} id="split">
      <Reveal className={b.sectionHead}>
        <h2>Что берёт на себя агент, а что остаётся вам</h2>
        <p>Без обещаний «сделаем всё за вас». Вот честная граница.</p>
      </Reveal>
      <Reveal delay={0.08} className={b.splitBox}>
        <div className={b.splitTabs} role="tablist" aria-label="Области">
          {SPLIT.map((g, k) => (
            <button type="button" role="tab" aria-selected={k === i} key={g.area} onClick={() => setI(k)}>{g.area}</button>
          ))}
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.div key={cur.area} className={b.splitCols} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -8 }} transition={{ duration: 0.35, ease: EASE }}>
            <div className={b.mine}>
              <h3>Делает агент после вашего «да»</h3>
              <ul>
                {cur.self.length === 0 && <li data-none>Пока ничего не меняет сам</li>}
                {cur.self.map((x) => <li key={x}><Tick size={16} stroke={3.4} color="#011408" />{x}</li>)}
              </ul>
            </div>
            <div className={b.yours}>
              <h3>Пока делаете вы</h3>
              <ul>
                {cur.you.length === 0 && <li data-none>Только решение «да» или «нет»</li>}
                {cur.you.map((x) => <li key={x}>{x}</li>)}
              </ul>
            </div>
          </motion.div>
        </AnimatePresence>
      </Reveal>
    </section>
  );
}

/* ───── подключение ───── */

const STEPS = [
  ["Подключите кабинет", "Вставьте ключ доступа из кабинета Wildberries. Пароль не нужен."],
  ["Укажите себестоимость", "И границы, за которые не выходить: так прибыль считается честно."],
  ["Получите первый список", "Что исправить в магазине в первую очередь и сколько это в рублях."],
];

export function Start() {
  return (
    <section className={b.start}>
      <Reveal className={b.sectionHead}>
        <h2>Выходит на работу за пару минут</h2>
      </Reveal>
      <ol className={b.startSteps}>
        {STEPS.map(([name, text], i) => (
          <li key={name}>
            <Reveal delay={i * 0.1} className={b.startStep}>
              <span>{i + 1}</span>
              <h3>{name}</h3>
              <p>{text}</p>
              <motion.i initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true, amount: 1 }} transition={{ delay: 0.4 + i * 0.4, duration: 0.9, ease: EASE }} />
            </Reveal>
          </li>
        ))}
      </ol>
    </section>
  );
}

/* ───── цены ───── */

const PLANS = [
  { name: "Старт", price: "0 ₽", per: "", note: "Навсегда и без карты: посмотреть, что агент найдёт в вашем магазине.", cta: "Начать", main: false },
  { name: "Плюс", price: "1 990 ₽", per: "в месяц", note: "Семь дней пробы за 1 ₽, дальше по подписке.", cta: "Попробовать", main: true },
  { name: "Про", price: "4 990 ₽", per: "в месяц", note: "Для магазинов побольше.", cta: "Выбрать", main: false },
];

export function Price() {
  return (
    <section className={b.priceBlock} id="price">
      <Reveal className={b.sectionHead}>
        <h2>Сколько стоит агент</h2>
        <p>Начните бесплатно. Платный тариф берите, когда увидите пользу.</p>
      </Reveal>
      <div className={b.plans}>
        {PLANS.map((p, i) => (
          <Reveal key={p.name} delay={i * 0.08} className={`${b.plan} ${p.main ? b.planMain : ""}`}>
            <h3>{p.name}</h3>
            <strong>{p.price}{p.per && <small>{p.per}</small>}</strong>
            <p>{p.note}</p>
            <Link href="/pricing" className={p.main ? `${s.btn} ${s.sm}` : `${s.outline} ${s.sm}`}>{p.cta}</Link>
          </Reveal>
        ))}
      </div>
    </section>
  );
}

/* ───── вопросы ───── */

const FAQ = [
  ["Что нужно, чтобы подключиться?", "Ключ доступа из кабинета продавца Wildberries. Пароль от кабинета не нужен."],
  ["Какие данные вы читаете?", "Товары, цены, остатки, заказы, рекламу, отзывы и финансовые отчёты. Только то, что разрешает ваш ключ."],
  ["Вы можете что-то поменять без меня?", "Нет. Менять самому агент начинает, только если вы сами это включите и зададите правила."],
  ["А если я передумаю?", "Цену и рекламу можно вернуть из журнала. Отправленный ответ покупателю отозвать нельзя, поэтому прочитайте его перед отправкой."],
  ["Зачем нужна себестоимость?", "Без неё нельзя посчитать прибыль и убыток. Пока она не указана, агент не выдумывает цифры, а просит заполнить."],
  ["Подойдёт, если товаров всего пять?", "Да. Агент одинаково разбирает и несколько товаров, и сотни: сверху всегда то, что важнее."],
  ["С какими площадками вы работаете?", "Сейчас только с Wildberries."],
  ["Где посмотреть правила Wildberries?", "В кабинете есть база знаний: задайте вопрос про площадку или про KARTO и получите ответ из справки простым языком."],
];

export function Faq() {
  return (
    <section className={b.faqBlock} id="faq">
      <Reveal className={b.faqHead}>
        <h2>Что у агента спрашивают</h2>
      </Reveal>
      <div className={b.faq}>
        {FAQ.map(([q, a], i) => (
          <details key={q} open={i === 0} name="faq">
            <summary>{q}</summary>
            <p>{a}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

/* ───── финал ───── */

export function Finale() {
  const calm = useCalm();
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start end", "end end"] });
  const y = useTransform(scrollYProgress, [0, 1], [calm ? 0 : 70, 0]);
  const scale = useTransform(scrollYProgress, [0, 1], [calm ? 1 : 0.82, 1]);
  return (
    <section className={b.finale} ref={ref} id="about">
      <div className={b.finaleRings} aria-hidden><i /><i /><i /></div>
      <motion.div className={b.finaleMark} style={{ y, scale }} aria-hidden>
        <Mark size={220} />
      </motion.div>
      <Reveal>
        <h2>Возьмите меня на работу</h2>
        <p className={b.finaleLead}>Подключите магазин за один вечер и посмотрите, что я в нём найду.</p>
        <Link className={`${s.btn} ${s.lg}`} href="/login?mode=register">
          Подключить бесплатно
          <span className={s.go}><ArrowRight size={16} strokeWidth={2.6} aria-hidden /></span>
        </Link>
        <p className={b.finaleNote}>Тариф «Старт» 0 ₽, карта не нужна</p>
      </Reveal>
    </section>
  );
}
