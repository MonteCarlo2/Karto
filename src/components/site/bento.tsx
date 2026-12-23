"use client";
/* eslint-disable @next/next/no-img-element */

import { animate, useInView } from "framer-motion";
import { useEffect, useRef, useState } from "react";
import { TASK_TYPE_INFO } from "@/lib/seller-hub/task-engine/settings-form";
import { EASE, Reveal, useCalm } from "./shared";
import { Tick, rub } from "./ui";
import b from "./blocks.module.css";

/* ───── цифры ───── */

function Count({ to, format }: { to: number; format?: (n: number) => string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.8 });
  const calm = useCalm();
  const fmt = format ?? ((n: number) => String(Math.round(n)));
  useEffect(() => {
    const el = ref.current;
    if (!el || !seen || calm) return;
    const run = animate(0, to, { duration: 1.5, ease: EASE, onUpdate: (v) => (el.textContent = fmt(v)) });
    return () => run.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [seen, to, calm]);
  return <span ref={ref}>{fmt(to)}</span>;
}

export function Numbers() {
  return (
    <div className={b.numbers}>
      <Reveal className={`${b.num} ${b.n1}`}><b><Count to={TASK_TYPE_INFO.length} /></b><span>проверки по каждому товару и всему магазину</span></Reveal>
      <Reveal delay={0.08} className={`${b.num} ${b.n2}`}><b><Count to={12} /></b><span>действий в кабинете после вашего «да»</span></Reveal>
      <Reveal delay={0.16} className={`${b.num} ${b.n3}`}><b><Count to={5} /></b><span>областей под присмотром: деньги, продажи, склад, карточки, покупатели</span></Reveal>
      <Reveal delay={0.24} className={`${b.num} ${b.n4}`}><b>0&nbsp;₽</b><span>тариф «Старт» без срока и без карты</span></Reveal>
    </div>
  );
}

/* ───── настоящий кабинет ───── */

const HOTS = [
  { x: 61.7, y: 26, text: "Исправление в одну кнопку", left: true },
  { x: 79.8, y: 15.5, text: "Сводка по важности", left: true },
];

export function Cabinet() {
  return (
    <section className={b.cab}>
      <Reveal className={b.cabHead}>
        <h2>Всё это в одном кабинете</h2>
        <p>Это настоящий экран KARTO. Магазин и цифры выдуманы для примера.</p>
      </Reveal>
      <Reveal delay={0.1} className={b.cabStage}>
        <div className={b.cabShot}>
          <picture>
            <source media="(max-width: 720px)" srcSet="/site/cabinet-m.webp" width={1836} height={1420} />
            <img src="/site/cabinet.webp" alt="Раздел «Задачи» в кабинете KARTO: список того, что исправить, по важности" width={2690} height={1590} loading="lazy" />
          </picture>
          {HOTS.map((h, i) => (
            <span key={h.text} className={b.spot} data-l={h.left} style={{ left: `${h.x}%`, top: `${h.y}%`, animationDelay: `${i * 0.5}s` }} aria-hidden>
              <i /><em>{h.text}</em>
            </span>
          ))}
        </div>
      </Reveal>
    </section>
  );
}

/* ───── отзывы: ответ пишется на глазах ───── */

const TONES = [
  { name: "Тёплый", text: "Здравствуйте, Марина! Нам жаль, что так вышло: поддон должен быть в комплекте. Пожалуйста, оформите обращение о неполном комплекте в личном кабинете, чтобы это исправить. Рады, что само кашпо вам понравилось." },
  { name: "Деловой", text: "Здравствуйте, Марина. Поддон входит в комплект, сожалеем, что его не оказалось. Оформите, пожалуйста, обращение о неполном комплекте в личном кабинете." },
  { name: "Короткий", text: "Марина, спасибо за отзыв и простите за поддон! Оформите, пожалуйста, обращение о неполном комплекте." },
];

function Reply() {
  const calm = useCalm();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.5 });
  const [tone, setTone] = useState(0);
  const [typed, setTyped] = useState(calm ? TONES[0].text.length : 0);
  const [sent, setSent] = useState(false);
  const [run, setRun] = useState(0);

  useEffect(() => {
    if (!seen || calm) return;
    const full = TONES[tone].text.length;
    let i = 0;
    const t = setInterval(() => {
      i += 2;
      setTyped(Math.min(i, full));
      if (i >= full) clearInterval(t);
    }, 22);
    return () => clearInterval(t);
  }, [seen, tone, run, calm]);

  const text = TONES[tone].text;
  const typing = typed < text.length;
  return (
    <div ref={ref} className={`${b.card} ${b.reply}`}>
      <div className={b.cardHead}><h3>Отвечает на отзывы и вопросы</h3></div>
      <div className={b.review}>
        <span className={b.avatar}>М</span>
        <div>
          <b>Марина</b><span className={b.stars} aria-label="2 из 5">★★<i>★★★</i></span>
          <p>Кашпо красивое, но пришло без поддона. Пришлось искать замену.</p>
        </div>
      </div>
      <div className={b.draft} data-sent={sent}>
        <div className={b.tones} role="tablist" aria-label="Тон ответа">
          {TONES.map((t, i) => (
            <button type="button" role="tab" aria-selected={i === tone} key={t.name} onClick={() => { setSent(false); setTone(i); setTyped(0); setRun((r) => r + 1); }}>{t.name}</button>
          ))}
        </div>
        <p>{text.slice(0, typed)}{typing && <span className={b.caret} aria-hidden />}</p>
        <div className={b.draftActs}>
          {sent ? (
            <span className={b.sentOk}><Tick size={16} stroke={3.2} color="#0B9B47" />Ответ отправлен. Отозвать его нельзя.</span>
          ) : (
            <>
              <button type="button" className={b.yes} disabled={typing} onClick={() => setSent(true)}><Tick size={16} stroke={3.4} />Отправить</button>
              <button type="button" className={b.no} onClick={() => { setTone((tone + 1) % TONES.length); setTyped(0); setRun((r) => r + 1); }}>Заново</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

/* ───── 12 действий ───── */

const ACTIONS = [
  "Меняет цену и скидку", "Меняет скидку WB Клуба", "Меняет ставки в рекламе", "Ставит кампанию на паузу и запускает",
  "Пополняет бюджет, ставит дневной лимит", "Добавляет минус-фразы", "Создаёт тестовую кампанию без запуска", "Пишет название карточки",
  "Пишет описание", "Заполняет характеристики", "Добавляет в акцию, проверив маржу", "Выводит из акции",
];

function Actions() {
  const ref = useRef<HTMLUListElement>(null);
  const seen = useInView(ref, { once: true, amount: 0.4 });
  return (
    <div className={`${b.card} ${b.actions}`}>
      <div className={b.cardHead}><h3>12 действий после вашего «да»</h3></div>
      <ul ref={ref}>
        {ACTIONS.map((a, i) => (
          <li key={a}>
            <span className={b.box} data-on={seen} style={{ transitionDelay: `${i * 0.09}s` }}><Tick size={14} stroke={3.6} color="#011408" show={seen} delay={i * 0.09 + 0.15} /></span>
            {a}
          </li>
        ))}
      </ul>
      <p>Всё, что агент меняет, записывается в журнал. Остальное он советует, а делаете вы.</p>
    </div>
  );
}

export function Duo() {
  return (
    <div className={b.duo}>
      <Reveal><Reply /></Reveal>
      <Reveal delay={0.1}><Actions /></Reveal>
    </div>
  );
}

/* ───── деньги ───── */

const KPI = [
  { name: "Выручка", v: 713130, was: 639379, up: "11,5", color: "#5B5BE8" },
  { name: "К перечислению", v: 506323, was: 453958, up: "11,5", color: "#0EA5C8" },
  { name: "Остаётся до себестоимости", v: 427521, was: 384421, up: "11,2", color: "#10B981" },
  { name: "Прибыль", v: 173301, was: 155841, up: "11,2", color: "#0B9B47" },
];

const PARTS = [
  { id: "stay", name: "Остаётся", v: 427521, share: "60%", up: "11,2", color: "#12B981", good: true },
  { id: "wb", name: "Удержано WB", v: 206807, share: "29%", up: "11,5", color: "#E0379A" },
  { id: "log", name: "Логистика", v: 63112, share: "9%", up: "13,8", color: "#F97316" },
  { id: "stor", name: "Хранение", v: 12836, share: "2%", up: "11,5", color: "#0EA5C8" },
  { id: "acc", name: "Приёмка", v: 2854, share: "0%", up: "11,6", color: "#8B5CF6" },
];

export function Money() {
  const [on, setOn] = useState("stay");
  const cur = PARTS.find((p) => p.id === on)!;
  const tile = (id: string, extra?: string) => {
    const p = PARTS.find((x) => x.id === id)!;
    return (
      <button type="button" key={id} className={`${b.tile} ${extra ?? ""}`} style={{ background: p.color }} data-on={on === id} onMouseEnter={() => setOn(id)} onFocus={() => setOn(id)} onClick={() => setOn(id)} aria-label={`${p.name}: ${rub(p.v)}`}>
        <span>{p.name}</span>
        {p.v > 20000 && <b>{rub(p.v)}</b>}
      </button>
    );
  };
  return (
    <section className={b.money} id="money">
      <Reveal className={b.moneyHead}>
        <h2>Считает, сколько остаётся вам</h2>
        <p>Выручка ещё не прибыль. Агент берёт отчёт реализации Wildberries и разбирает каждый рубль: комиссия, логистика, хранение, себестоимость.</p>
      </Reveal>
      <div className={b.moneyGrid}>
        <div className={b.kpis}>
          {KPI.map((k, i) => (
            <Reveal key={k.name} delay={i * 0.07} className={b.kpi}>
              <span><i style={{ background: k.color }} />{k.name}</span>
              <b><Count to={k.v} format={rub} /></b>
              <em>▲ {k.up}%</em>
              <div className={b.bars}>
                <div><small>сейчас</small><i style={{ width: "100%", background: k.color }} /></div>
                <div><small>было</small><i style={{ width: `${(k.was / k.v) * 100}%`, background: k.color, opacity: 0.35 }} /></div>
              </div>
            </Reveal>
          ))}
        </div>
        <Reveal delay={0.1} className={b.treemap}>
          <h4>Куда уходит выручка</h4>
          <div className={b.tiles}>
            {tile("stay", b.tStay)}
            <div className={b.tRight}>
              {tile("wb", b.tWb)}
              <div className={b.tRow}>
                {tile("log", b.tLog)}
                <div className={b.tCol}>{tile("stor")}{tile("acc")}</div>
              </div>
            </div>
          </div>
          <div className={b.readout} style={{ borderColor: cur.color }} aria-live="polite">
            <i style={{ background: cur.color }} />
            <b>{cur.name}</b>
            <span>{rub(cur.v)}</span>
            <span>{cur.share} выручки</span>
            <em data-bad={!cur.good}>{cur.good ? "▲" : "▲"} {cur.up}% к прошлому периоду</em>
          </div>
          <small className={b.note}>1–28 ноября, пример. Штрафы и удержания показываются отдельной строкой.</small>
        </Reveal>
      </div>
    </section>
  );
}

/* ───── Мастерская ───── */

export function Workshop() {
  return (
    <section className={b.workshop} id="more">
      <Reveal className={b.workshopHead}>
        <h2>Мастерская делает фото и тексты для карточек</h2>
        <p>Из вашего снимка получаются фото и видео для карточки. Там же названия, описания и расчёт прибыли до закупки.</p>
        <div className={b.chips}>
          <span>Фото в разных сценах</span><span>Видео из готового фото</span><span>Названия и описания</span><span>Один стиль на весь магазин</span>
        </div>
      </Reveal>
      <div className={b.marqueeRows} aria-label="Карточки, сделанные в Мастерской">
        {[0, 1].map((row) => (
          <div className={b.marquee} key={row} data-rev={row === 1}>
            <div className={b.track}>
              {[0, 1].map((copy) =>
                [1, 2, 3, 4, 5, 6, 7].map((n) => {
                  const i = row === 0 ? n : ((n + 2) % 7) + 1;
                  return <img key={`${copy}-${n}`} src={`/site/shop-${i}.webp`} alt={copy || row ? "" : "Фото для карточки товара, сделанное в Мастерской"} aria-hidden={copy === 1 || row === 1} width={640} height={857} loading="lazy" />;
                }),
              )}
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
