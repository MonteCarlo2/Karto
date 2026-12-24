"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { AnimatePresence, motion, useInView } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { useEffect, useRef, useState, type ReactNode } from "react";
import { EASE, Reveal, useCalm } from "./shared";
import { useLoop } from "./loop";
import { Tick } from "./ui";
import w from "./workshop.module.css";

/* Мастерская: раздел, который входит в агента, но работает и сам по себе.
   Сверху вкладки инструментов, ниже большая сцена: окно продукта с боковой панелью данных и рабочей областью.
   Под сценой шаги с описанием. Товары, тексты и цифры выдуманы для примера. */

const Im = ({ src, cls }: { src: string; cls?: string }) => (
  <img className={cls} src={src} alt="" width={192} height={192} loading="lazy" draggable={false} />
);

/** Печатает текст. done: показать целиком сразу (шаг уже пройден или пользователь просит меньше движения). */
function Typed({ text, cps = 32, delay = 250, done = false }: { text: string; cps?: number; delay?: number; done?: boolean }) {
  const calm = useCalm();
  const full = calm || done;
  const [n, setN] = useState(0);
  useEffect(() => {
    if (full) return;
    let iv = 0;
    const st = window.setTimeout(() => {
      let k = 0;
      iv = window.setInterval(() => { k += 1; setN(k); if (k >= text.length) window.clearInterval(iv); }, 1000 / cps);
    }, delay);
    return () => { window.clearTimeout(st); window.clearInterval(iv); };
  }, [text, cps, delay, full]);
  const shown = full ? text : text.slice(0, n);
  return <>{shown}{!full && shown.length < text.length && <i className={w.caret} />}</>;
}

/** Появляется с задержкой: n-й элемент ряда. */
const Pop = ({ children, n = 0, base = 0.2, step = 0.2, className }: { children: ReactNode; n?: number; base?: number; step?: number; className?: string }) => (
  <motion.span className={className} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: base + n * step, duration: 0.5, ease: EASE }}>{children}</motion.span>
);
const PopDiv = ({ children, n = 0, base = 0.2, step = 0.2, className }: { children: ReactNode; n?: number; base?: number; step?: number; className?: string }) => (
  <motion.div className={className} initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: base + n * step, duration: 0.55, ease: EASE }}>{children}</motion.div>
);

/** Через ms включает флаг: «пользователь» сам что-то выбрал или нажал. skip: сразу включено. */
function useAfter(ms: number, skip = false) {
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (skip) return;
    const t = window.setTimeout(() => setOn(true), ms);
    return () => window.clearTimeout(t);
  }, [ms, skip]);
  return skip || on;
}

/** Считает 0..max с шагом раз в ms, начиная через delay. */
function useCount(max: number, ms: number, delay = 0, run = true) {
  const calm = useCalm();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!run || calm) return;
    let iv = 0;
    const st = window.setTimeout(() => {
      iv = window.setInterval(() => setN((v) => { if (v >= max) { window.clearInterval(iv); return v; } return v + 1; }), ms);
    }, delay);
    return () => { window.clearTimeout(st); window.clearInterval(iv); };
  }, [max, ms, delay, run, calm]);
  return calm ? max : n;
}

const money = (n: number) => `${n < 0 ? "−" : ""}${Math.abs(n).toLocaleString("ru-RU").replace(/ /g, " ")} ₽`;

/* ───── окно продукта ───── */
function Win({ crumb, side, children }: { crumb: string; pill?: string; side?: ReactNode; children: ReactNode }) {
  return (
    <div className={w.win}>
      <div className={w.bar}>
        <img className={w.logoImg} src="/karto-assets/karto-logo-primary.svg" alt="" height={22} />
        <i className={w.vl} aria-hidden />
        <b className={w.crumb}>{crumb}</b>
        <span className={w.back}>← Вернуться в мастерскую</span>
      </div>
      <div className={w.cols} data-solo={!side}>
        {side && <aside className={w.side}>{side}</aside>}
        <div className={w.main}>{children}</div>
      </div>
    </div>
  );
}

function Pane({ k, children, className }: { k: number; children: ReactNode; className?: string }) {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div key={k} className={`${w.pane} ${className ?? ""}`} initial={{ opacity: 0, y: 14, filter: "blur(6px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} exit={{ opacity: 0, y: -8, filter: "blur(4px)" }} transition={{ duration: 0.4, ease: EASE }}>
        {children}
      </motion.div>
    </AnimatePresence>
  );
}

/** Строка боковой панели: пока шаг не наступил, стоит прочерк. */
function Kv({ label, on, children }: { label: string; on: boolean; children: ReactNode }) {
  return (
    <div className={w.kv} data-on={on}>
      <small>{label}</small>
      <div>{on ? <motion.span initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, ease: EASE }}>{children}</motion.span> : <i>—</i>}</div>
    </div>
  );
}

const SideTitle = ({ children, note }: { children: ReactNode; note?: ReactNode }) => (
  <div className={w.sideHead}><b>{children}</b>{note && <span>{note}</span>}</div>
);

/* ═════ 1. Поток: из одного фото в готовую карточку ═════ */
const FACTS: [string, string][] = [
  ["Категория", "Рюкзаки городские"],
  ["Цвет", "Бордовый"],
  ["Материал", "Экокожа"],
  ["Детали", "Отделение для ноутбука, два боковых кармана, мягкая спинка"],
];
const F_TITLES = ["Рюкзак городской женский для ноутбука 15,6″", "Женский рюкзак экокожа, вместительный", "Рюкзак для ноутбука и учёбы, бордовый"];
const F_DESC = "Вместительный городской рюкзак с отделением для ноутбука до 15,6″. Экокожа с водоотталкивающей пропиткой не боится дождя, а мягкая спинка и регулируемые лямки делают его удобным на весь день. Два боковых кармана для бутылки и зонта, надёжная молния. Подойдёт для учёбы, работы и поездок.";
const STYLES = [
  { n: "Студия", bg: "#E9E3F4" }, { n: "Интерьер", bg: "#F4E2CF" }, { n: "Улица", bg: "#DCE8D2" },
  { n: "Минимализм", bg: "#EEEFEA" }, { n: "Лофт", bg: "#E4DDD6" }, { n: "Природа", bg: "#D7E7DC" },
];
const FRAMES: { src: string; bg: string; cap: string; sub?: string; cls?: string }[] = [
  { src: "p3", bg: "#F4E2CF", cap: "Городской рюкзак", sub: "Для ноутбука 15,6″" },
  { src: "p3", bg: "#F4E2CF", cap: "Вместительные карманы", cls: "zoom" },
  { src: "p3", bg: "#EBD9C6", cap: "Водоотталкивающая ткань" },
  { src: "p3", bg: "#F4E2CF", cap: "Мягкая спинка", cls: "zoom2" },
  { src: "p4", bg: "#E7DDD2", cap: "Есть в графите" },
  { src: "p3", bg: "#EFE0CE", cap: "Размер 41 × 29 × 14 см", cls: "small" },
  { src: "p4", bg: "#E7DDD2", cap: "Надёжная молния", cls: "zoom" },
  { src: "p3", bg: "#F4E2CF", cap: "Для работы и учёбы" },
];

function FlowScan() {
  return (
    <div className={w.scan}>
      <div className={w.scanPhoto}>
        <motion.div initial={{ y: -80, opacity: 0, rotate: -4, scale: 1.08 }} animate={{ y: 0, opacity: 1, rotate: 0, scale: 1 }} transition={{ delay: 0.15, duration: 0.8, ease: EASE }}>
          <Im src="/site/p3.webp" />
          <b className={w.beam} aria-hidden />
        </motion.div>
        <span><Tick size={13} stroke={3.6} />rukzak.jpg · 1,4 МБ</span>
      </div>
      <div className={w.facts}>
        <p className={w.cap}>Агент нашёл на фото</p>
        {FACTS.map(([k, v], i) => (
          <PopDiv key={k} n={i} base={1.1} step={0.55} className={w.fact}>
            <small>{k}</small><b>{v}</b><Tick size={15} stroke={3.4} color="var(--green)" delay={1.2 + i * 0.55} />
          </PopDiv>
        ))}
      </div>
    </div>
  );
}

function FlowText() {
  const pick = useAfter(1700);
  return (
    <div className={w.flowText}>
      <div>
        <p className={w.cap}>Название на выбор</p>
        <div className={w.opts}>
          {F_TITLES.map((t, i) => (
            <PopDiv key={t} n={i} base={0.1} step={0.15} className={w.opt}>
              <div data-on={pick && i === 0}><span className={w.radio} /><b>{t}</b><small>{t.length} знаков</small></div>
            </PopDiv>
          ))}
        </div>
      </div>
      <div>
        <p className={w.cap}>Описание</p>
        <div className={w.longText}><Typed text={F_DESC} cps={95} delay={900} /></div>
        <div className={w.tags}>{["рюкзак женский", "для ноутбука", "городской", "экокожа"].map((x, i) => <Pop key={x} n={i} base={3} step={0.18}>{x}</Pop>)}</div>
      </div>
    </div>
  );
}

function FlowStyle() {
  const pick = useAfter(1500);
  return (
    <div className={w.flowStyle}>
      <p className={w.cap}>Стиль сцены: выберите один или несколько</p>
      <div className={w.styleGrid}>
        {STYLES.map((s, i) => (
          <motion.div key={s.n} className={w.sTile} data-on={pick && (i === 1 || i === 4)} style={{ background: s.bg }} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 + i * 0.08, duration: 0.5, ease: EASE }}>
            <Im src="/site/p3.webp" />
            <span>{s.n}</span>
            <i><Tick size={13} stroke={3.8} /></i>
          </motion.div>
        ))}
      </div>
      <div className={w.setRow}>
        <div><small>Кадров</small><b>8</b></div>
        <div><small>Формат</small><b>3:4, 1080 × 1440</b></div>
        <div><small>Подписи на фото</small><b>Преимущества товара</b></div>
      </div>
    </div>
  );
}

function FlowGen() {
  const n = useCount(8, 520, 500);
  const done = n >= 8;
  const press = useAfter(5600);
  return (
    <div className={w.gen}>
      <div className={w.genHead}>
        <b>{done ? "Все 8 кадров готовы" : "Создаю кадры в стилях «Интерьер» и «Лофт»"}</b>
        <span>{n} из 8</span>
      </div>
      <div className={w.genBar}><i style={{ transform: `scaleX(${n / 8})` }} /></div>
      <div className={w.frames}>
        {FRAMES.map((f, i) => (
          <div key={f.cap} className={w.frame} data-ready={i < n} style={{ background: f.bg }}>
            {i < n ? (
              <motion.div className={w.frameIn} initial={{ opacity: 0, scale: 1.08, filter: "blur(12px)" }} animate={{ opacity: 1, scale: 1, filter: "blur(0px)" }} transition={{ duration: 0.7, ease: EASE }}>
                <Im src={`/site/${f.src}.webp`} cls={f.cls ? w[f.cls] : undefined} />
                <figcaption><b>{f.cap}</b>{f.sub && <small>{f.sub}</small>}</figcaption>
              </motion.div>
            ) : <span className={w.shimmer} />}
          </div>
        ))}
      </div>
      <div className={w.actions}>
        <small>{done ? "Название, описание и 8 фото собраны в одну карточку" : "Обычно это занимает около минуты"}</small>
        <button type="button" tabIndex={-1} className={w.ghost}>Скачать всё</button>
        <button type="button" tabIndex={-1} className={w.go} data-press={done && press} disabled={!done}>Использовать в карточке</button>
      </div>
    </div>
  );
}

const STAGES = ["Понимание", "Описание", "Визуал", "Цена"];
function FlowStages({ at }: { at: number }) {
  return (
    <ol className={w.stages} aria-label="Этапы потока">
      {STAGES.map((x, i) => <li key={x} data-on={i === at} data-done={i < at}><span>{i < at ? <Tick size={11} stroke={4} /> : i + 1}</span>{x}</li>)}
    </ol>
  );
}

const RIVALS: [string, string, string][] = [
  ["Рюкзак городской для ноутбука 15,6″", "1 890 ₽", "4,8 · 2,1 тыс. заказов"],
  ["Рюкзак женский экокожа", "1 640 ₽", "4,7 · 860 заказов"],
  ["Рюкзак для учёбы и работы", "2 150 ₽", "4,9 · 3,4 тыс. заказов"],
];

function FlowPrice() {
  const ok = useAfter(2600);
  return (
    <div className={w.price}>
      <div className={w.priceTop}>
        <div className={w.priceMain}>
          <small>Рекомендуемая цена</small>
          <motion.b initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3, duration: 0.6, ease: EASE }}>1 790 ₽</motion.b>
          <span>Выручка выше, чем при 1 500 ₽, и без убытка</span>
        </div>
        <div className={w.verdict} data-on={ok}>
          <small>Вердикт по цене</small>
          <p>Цена ниже сильных конкурентов, но выше рынка по числу заказов. Для новой карточки подходит.</p>
        </div>
      </div>
      <p className={w.cap}>Сравнение с конкурентами</p>
      <div className={w.rivals}>
        {RIVALS.map(([n, pr, m], i) => (
          <PopDiv key={n} n={i} base={0.6} step={0.35} className={w.rival}><b>{n}</b><span>{m}</span><em>{pr}</em></PopDiv>
        ))}
      </div>
      <div className={w.actions}>
        <small>Название, описание, 8 кадров и цена собраны в одну карточку</small>
        <button type="button" tabIndex={-1} className={w.ghost}>Скопировать отчёт</button>
        <button type="button" tabIndex={-1} className={w.go} data-press={ok}>Завершить поток</button>
      </div>
    </div>
  );
}

function FlowScene({ step }: { step: number }) {
  return (
    <Win crumb="Поток" side={
      <>
        <SideTitle>Новая карточка</SideTitle>
        <div className={w.sidePhoto}><Im src="/site/p3.webp" /></div>
        <Kv label="Категория" on={step >= 1}>Рюкзаки городские</Kv>
        <Kv label="Название" on={step >= 2}>{F_TITLES[0]}</Kv>
        <Kv label="Описание" on={step >= 2}>{F_DESC.length} знаков, 4 запроса</Kv>
        <Kv label="Визуал" on={step >= 3}>Интерьер, лофт · 8 кадров, 3:4</Kv>
        <Kv label="Цена" on={step >= 4}>1 790 ₽</Kv>
      </>
    }>
      <FlowStages at={step === 0 ? 0 : step === 1 ? 1 : step <= 3 ? 2 : 3} />
      <Pane k={step}>
        {step === 0 && <FlowScan />}
        {step === 1 && <FlowText />}
        {step === 2 && <FlowStyle />}
        {step === 3 && <FlowGen />}
        {step === 4 && <FlowPrice />}
      </Pane>
    </Win>
  );
}

/* ═════ 2. Креатив: слова → картинка ═════ */
const PROMPT = "Соевая свеча «Инжир» на деревянном столе, мягкий утренний свет, тёплые тона";
const DOTS = Array.from({ length: 169 }, (_, i) => {
  const x = (i % 13) - 6, y = Math.floor(i / 13) - 6;
  return Math.round(Math.hypot(x, y) * 110);
});
const LOG = ["Разбираю запрос", "Подбираю композицию и свет", "Рисую кадр", "Дорабатываю детали"];

function CreativeGen() {
  const pct = useCount(100, 34, 200);
  const stage = pct < 25 ? 0 : pct < 55 ? 1 : pct < 85 ? 2 : 3;
  return (
    <div className={w.cGen}>
      <div className={w.dots} aria-hidden>{DOTS.map((d, i) => <i key={i} style={{ animationDelay: `${d}ms` }} />)}<span>1080 × 1440</span></div>
      <div className={w.log}>
        <b>Создаю изображение</b>
        <small>«{PROMPT}»</small>
        <ul>
          {LOG.map((l, i) => (
            <li key={l} data-s={i < stage ? "done" : i === stage ? "now" : "wait"}>
              <span>{i < stage ? <Tick size={13} stroke={3.8} /> : null}</span>{l}
            </li>
          ))}
        </ul>
        <div className={w.pctRow}><div className={w.genBar}><i style={{ transform: `scaleX(${pct / 100})` }} /></div><em>{pct}%</em></div>
      </div>
    </div>
  );
}

function CreativeScene({ step }: { step: number }) {
  const press = useAfter(3900, step !== 0);
  return (
    <Win crumb="Креатив" side={
      <ul className={w.rail2}>
        {["Мастерская", "Фото", "Видео", "Работы", "Избранное"].map((x) => <li key={x} data-on={x === "Фото"}>{x}</li>)}
      </ul>
    }>
      <div className={w.cHead}><b>Мои работы</b><div className={w.seg}><span data-on>Все</span><span>Фото</span><span>Видео</span></div></div>
      <Pane k={step} className={w.canvas}>
        {step === 0 && (
          <div className={w.tile}>
            <div className={w.tileEmpty}><i /><b>Готов к генерации</b><small>Опишите слайд ниже и выберите сценарий</small></div>
          </div>
        )}
        {step === 1 && <CreativeGen />}
        {step === 2 && (
          <div className={w.cRes}>
            <motion.div className={w.big} initial={{ opacity: 0, filter: "blur(28px)", scale: 1.07 }} animate={{ opacity: 1, filter: "blur(0px)", scale: 1 }} transition={{ duration: 1.2, ease: EASE }}>
              <Im src="/site/p2.webp" />
              <span>1080 × 1440</span>
            </motion.div>
            <div className={w.resSide}>
              <p className={w.cap}>Варианты</p>
              <div className={w.alts}>
                {["/site/p2.webp", "/site/p5.webp", "/site/p1.webp"].map((s, i) => (
                  <Pop key={s} n={i} base={0.7} step={0.18} className={w.alt}><Im src={s} /></Pop>
                ))}
              </div>
              <div className={w.acts}>
                {["Ещё вариант", "Изменить кадр словами", "Сделать видео на 5 секунд", "Скачать PNG"].map((x, i) => <PopDiv key={x} n={i} base={1.1} step={0.16} className={w.act}>{x}<ArrowRight size={15} strokeWidth={2.4} /></PopDiv>)}
              </div>
            </div>
          </div>
        )}
      </Pane>
      <div className={w.pbar}>
        <div className={w.pText}>{step === 0 ? <Typed text={PROMPT} cps={22} delay={300} /> : PROMPT}</div>
        <div className={w.pRow}>
          <span className={w.pBtn}>+</span>
          <span className={w.pBtn}>3:4</span>
          <div className={w.seg}><span data-on>×1</span><span>×2</span><span>×4</span></div>
          <button type="button" tabIndex={-1} className={w.send} data-press={press}>Создать<ArrowRight size={15} strokeWidth={2.6} /></button>
        </div>
      </div>
    </Win>
  );
}

/* ═════ 3. Автоответы: отзыв → ответ → отправлено ═════ */
const REPLY = "Андрей, добрый день! Сожалеем, что молния подвела. Напишите номер заказа в чат: заменим рюкзак на новый или вернём деньги. Приносим извинения за неудобства.";
const INBOX = [
  { n: "Андрей", t: "Молния заедает, расстроен.", s: 2 },
  { n: "Марина", t: "Хороший рюкзак, но лямки жёсткие", s: 4 },
  { n: "Ольга", t: "Пришёл с опозданием, упаковка помята", s: 3 },
  { n: "Игорь", t: "Отлично подошёл под ноутбук, спасибо", s: 5 },
  { n: "Светлана", t: "Цвет не как на фото, темнее", s: 3 },
];

function ReplyInbox({ step }: { step: number }) {
  const n = useCount(INBOX.length - 1, 520, 2300, step === 2);
  const left = step === 2 ? 12 - 1 - n : step === 1 ? 12 : 12;
  return (
    <>
      <SideTitle note={<>без ответа <b>{left}</b></>}>Отзывы</SideTitle>
      <ul className={w.inbox}>
        {INBOX.map((r, i) => {
          const state = i === 0 ? (step === 2 ? "done" : step === 1 ? "draft" : "new") : step === 2 && i <= n ? "done" : "new";
          return (
            <li key={r.n} data-cur={i === 0} data-s={state}>
              <span className={w.ava}>{r.n[0]}</span>
              <div><b>{r.n}<span className={w.stars}>{"★".repeat(r.s)}<i>{"★".repeat(5 - r.s)}</i></span></b><small>{r.t}</small></div>
              <em>{state === "done" ? "отвечено" : state === "draft" ? "черновик" : "новый"}</em>
            </li>
          );
        })}
      </ul>
    </>
  );
}

function ReplyScene({ step }: { step: number }) {
  const sending = useAfter(4300, step !== 1);
  return (
    <Win crumb="Автоответы" pill={["Новый отзыв", "Черновик ответа", "Отправлено"][step]} side={<ReplyInbox step={step} />}>
      <div className={w.rvCard}>
        <span className={w.ava2}>А</span>
        <div className={w.rvMain}>
          <div className={w.rvCap}>Отзыв на товар<small>сегодня, 09:12</small></div>
          <dl className={w.rvRows}>
            <div><dt>Имя:</dt><dd>Андрей</dd></div>
            <div><dt>Оценка:</dt><dd><span className={w.stars}>★★<i>★★★</i></span></dd></div>
            <div><dt>Отзыв:</dt><dd>Молния заедает, расстроен.</dd></div>
          </dl>
          <div className={w.rvProd}><Im src="/site/p3.webp" />Рюкзак городской женский для ноутбука</div>
        </div>
        <AnimatePresence mode="wait" initial={false}>
          <motion.em key={step} className={w.rvState} data-s={step} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.3, ease: EASE }}>
            {["без ответа", "ответ готов", "отвечено"][step]}
          </motion.em>
        </AnimatePresence>
      </div>
      <Pane k={step} className={w.rpane}>
        {step === 0 && (
          <div className={w.read}>
            <div className={w.readHead}><div className={w.thinking}><i /><i /><i /></div><b>Агент читает отзыв</b><button type="button" tabIndex={-1} className={w.go} data-press data-done>Сгенерировать ответ</button></div>
            <div className={w.facts}>
              {[["Тональность", "Недовольный, но без грубости"], ["Причина", "Неисправность молнии"], ["Что предложить", "Замену или возврат денег"], ["Тон ответа", "Вежливо, без шаблонных фраз"]].map(([k, v], i) => (
                <PopDiv key={k} n={i} base={0.5} step={0.5} className={w.fact}><small>{k}</small><b>{v}</b><Tick size={15} stroke={3.4} color="var(--green)" delay={0.6 + i * 0.5} /></PopDiv>
              ))}
            </div>
          </div>
        )}
        {step === 1 && (
          <div className={w.draft}>
            <div className={w.toneRow}><b className={w.pTitle}>Ответ на отзыв</b><div className={w.seg}><span data-on>Вежливо</span><span>Коротко</span><span>Строго</span></div></div>
            <div className={w.bubble}><Typed text={REPLY} cps={52} delay={250} /></div>
            <div className={w.cRow}>
              <small className={w.note}>Подпись магазина добавится сама</small>
              <button type="button" tabIndex={-1} className={w.ghost}>Редактировать</button>
              <button type="button" tabIndex={-1} className={w.ghost}>Перегенерировать · осталось 3</button>
              <button type="button" tabIndex={-1} className={w.go} data-press={sending}>Отправить ответ</button>
            </div>
          </div>
        )}
        {step === 2 && (
          <div className={w.draft}>
            <div className={w.bubble} data-sent>{REPLY}</div>
            <motion.div className={w.sentRow} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.25, duration: 0.5, ease: EASE }}>
              <span className={w.okDot}><Tick size={18} stroke={3.6} delay={0.4} /></span>
              <div><b>Ответ отправлен</b><small>Остальные отзывы с такой же проблемой агент разбирает следом</small></div>
            </motion.div>
          </div>
        )}
      </Pane>
    </Win>
  );
}

/* ═════ 4. Юнит-экономика: считает как в продукте ═════ */
const COST = 780, LOGI = 196, FEE = 0.22, TAX = 0.06;
const KEEP = 1 - FEE - TAX;
const BREAK = Math.ceil((COST + LOGI) / KEEP);
const PRICES = [1200, 1942, 2400];
const calc = (price: number) => {
  const fee = Math.round(price * FEE), tax = Math.round(price * TAX);
  const profit = price - COST - fee - tax - LOGI;
  return { fee, tax, profit, margin: Math.round((profit / price) * 100), roi: Math.round((profit / COST) * 100) };
};

function UnitScene({ step }: { step: number }) {
  const [pi] = useLoop(PRICES.length, 1700, step === 2, 2300);
  const price = step < 2 ? 1500 : PRICES[pi];
  const c = calc(price);
  const show = step > 0;
  const pos = `${((price - 1000) / 1600) * 100}%`;
  return (
    <Win crumb="Юнит-экономика" side={
      <>
        <SideTitle>Параметры товара</SideTitle>
        <div className={w.catBox}><small>Категория</small><b>Сумки и рюкзаки · Рюкзаки</b></div>
        <div className={w.field2}>
          <div className={w.field} data-focus={step === 2}><small>Цена</small><b>{step === 0 ? <Typed text="1 500 ₽" cps={9} delay={1000} /> : money(price)}</b></div>
          <div className={w.field}><small>Вес</small><b>0,8 кг</b></div>
        </div>
        <div className={w.field3}>
          <div className={w.field}><small>Длина</small><b>41 см</b></div><div className={w.field}><small>Ширина</small><b>29 см</b></div><div className={w.field}><small>Высота</small><b>14 см</b></div>
        </div>
        <SideTitle>Параметры доставки</SideTitle>
        <div className={w.field}><small>Кластер отправки</small><b>Москва, МО</b></div>
        <div className={w.field}><small>Тип поставки</small><b>Склад WB (FBW)</b></div>
        <div className={w.field2}>
          <div className={w.field}><small>Себестоимость</small><b><Typed text="780 ₽" cps={9} delay={300} done={step > 0} /></b></div>
          <div className={w.field}><small>Налог</small><b>УСН 6%</b></div>
        </div>
        <div className={w.slider} data-on={step === 2} aria-hidden><i style={{ width: pos }} /><u style={{ left: pos }} /></div>
      </>
    }>
      <div className={w.uHead}>
        <div><small>Расчёт прибыли и затрат</small><b>Рюкзак городской · {money(price)}</b></div>
        <div className={w.plat}><span>Ozon</span><span data-on>Wildberries</span></div>
      </div>
      <div className={w.uOut} data-show={show}>
        <div className={w.metrics}>
          <div className={w.profit} data-neg={c.profit < 0}><small>{c.profit < 0 ? "Чистая прибыль · в минус" : "Чистая прибыль"}</small><b>{c.profit > 0 ? "+" : ""}{money(c.profit)}</b></div>
          <div className={w.metric}><small>Маржа</small><b>{c.margin}%</b></div>
          <div className={w.metric}><small>ROI</small><b>{c.roi}%</b></div>
        </div>
        <ul className={w.ueRows}>
          {([
            ["Цена товара", price, "price"],
            ["Комиссия Wildberries", -c.fee, "cut"],
            ["Налоги", -c.tax, "cut"],
            ["Логистика до клиента", -LOGI, "cut"],
            ["Себестоимость", -COST, "cost"],
            ["Чистая прибыль", c.profit, "profit"],
          ] as [string, number, string][]).map(([t, v, k]) => (
            <li key={t} data-k={k} data-neg={k === "profit" && v < 0}>
              <div><span>{t}</span><b>{money(v)}</b></div>
              <i><u style={{ width: show ? `${Math.min(100, Math.abs(v) / price * 100)}%` : "0%" }} /></i>
            </li>
          ))}
        </ul>
        <p className={w.ueNote}>Цена меняется, строки пересчитываются сразу. Без убытка выходит от {money(BREAK)}.</p>
      </div>
    </Win>
  );
}

/* ═════ 5. SEO-описания: фото и название → большое описание ═════ */
const SEO_NAME = "Свеча соевая «Инжир», 180 мл";
const QUERIES: [string, number][] = [["свеча соевая", 92], ["ароматическая свеча", 84], ["подарок на новый год", 71], ["свеча для дома", 58], ["свеча в банке", 40]];
const SEO_TITLE = "Свеча соевая ароматическая «Инжир» 180 мл — подарок на новый год";
const SEO_TEXT: [string, boolean][][] = [
  [["Соевая ", false], ["ароматическая свеча", true], [" «Инжир» создаёт в доме атмосферу уюта: тёплый запах спелого инжира с мягкой ноткой ванили раскрывается уже через несколько минут после того, как вы зажжёте фитиль.", false]],
  [["Свеча сделана из натурального соевого воска, который горит ровно и чисто, не коптит и не оставляет налёта на стенах. Хлопковый фитиль и стеклянная ёмкость на 180 мл рассчитаны примерно на 40 часов горения.", false]],
  [["Такая ", false], ["свеча для дома", true], [" подойдёт для спальни, гостиной или рабочего стола: аромат не резкий и не перебивает другие запахи. Ёмкость удобно использовать повторно, когда воск закончится.", false]],
  [["Это готовый ", false], ["подарок на новый год", true], [", день рождения или новоселье: свеча приходит в аккуратной коробке, а значит, её не нужно упаковывать отдельно. Заказывайте ", false], ["свечу в банке", true], [", когда хочется порадовать близких или подарить себе вечер без спешки.", false]],
  [["Как пользоваться: поставьте свечу на ровную устойчивую поверхность и при первом зажигании дайте воску расплавиться по всей поверхности, тогда она будет гореть ровно. Перед каждым использованием подрезайте фитиль до 5 мм.", false]],
  [["В комплекте: свеча «Инжир» объёмом 180 мл в стеклянной ёмкости и подарочная коробка.", false]],
];
const SEO_LEN = SEO_TEXT.flat().reduce((a, [t]) => a + t.length, 0);

function SeoDone() {
  const copied = useAfter(6200);
  return (
    <div className={w.seoText}>
      <div>
        <p className={w.cap}>Заголовок карточки</p>
        <div className={w.seoTitle}><Typed text={SEO_TITLE} cps={70} delay={200} /></div>
      </div>
      <div>
        <p className={w.cap}>Описание</p>
        <div className={w.longText} data-big>
          {SEO_TEXT.map((s, i) => (
            <motion.p key={i} initial={{ opacity: 0, y: 10, filter: "blur(4px)" }} animate={{ opacity: 1, y: 0, filter: "blur(0px)" }} transition={{ delay: 0.9 + i * 0.75, duration: 0.7, ease: EASE }}>
              {s.map(([t, m], j) => (m ? <mark key={j}>{t}</mark> : t))}
            </motion.p>
          ))}
        </div>
      </div>
      <div className={w.cRow}>
        <small className={w.note}>{SEO_LEN.toLocaleString("ru-RU").replace(/ /g, " ")} знаков · запросов вписано 5 из 5</small>
        <button type="button" tabIndex={-1} className={w.go} data-done={copied}>{copied ? <><Tick size={15} stroke={3.6} />Скопировано</> : "Скопировать описание"}</button>
      </div>
    </div>
  );
}

const HINTS: [string, string, string][] = [
  ["Название для карточки", "Три варианта до 60 знаков с главными запросами.", "#6C5CE7"],
  ["Поисковые ключи", "До 12 запросов и видно, какие из них есть в тексте.", "#1FB58F"],
  ["Четыре описания", "Официальное, продающее, по разделам и сбалансированное.", "#F08A3C"],
];
const SEO_TABS = ["Официальное", "Продающее", "По разделам", "Сбалансированное"];

function SeoScene({ step }: { step: number }) {
  const press = useAfter(3900, step !== 0);
  return (
    <Win crumb="SEO-описания" side={
      <>
        <p className={w.fl}>Название товара</p>
        <div className={w.field}><b><Typed text={SEO_NAME} cps={20} delay={400} done={step > 0} /></b></div>
        <div className={w.photoRow}><span><Im src="/site/p2.webp" /></span><div><b>Фото добавлено</b><small>Возьмём с него цвет, форму и надписи.</small></div></div>
        <p className={w.fl}>Что важно сказать</p>
        <div className={w.area}>{step > 0 ? "Для дома и в подарок, аромат инжира, без резкого запаха" : <Typed text="Для дома и в подарок, аромат инжира, без резкого запаха" cps={30} delay={1500} />}</div>
        <div className={w.chipRow}>{["Для подарка", "Универсально", "Строго"].map((x, i) => <span key={x} data-on={i === 0}>{x}</span>)}</div>
        <p className={w.fl}>Длина</p>
        <div className={w.lens}><span><b>Короче</b><small>700–1100 знаков</small></span><span data-on><b>Авто</b><small>до 2000, для WB</small></span><span><b>Длиннее</b><small>2800–4000</small></span></div>
        <button type="button" tabIndex={-1} className={w.go} data-press={press} data-wide>Собрать описание</button>
      </>
    }>
      <Pane k={step}>
        {step === 0 && (
          <div className={w.hintWrap}>
            <b className={w.hTitle}>Здесь соберётся ваша карточка</b>
            <small>Заполните название слева и нажмите «Собрать описание».</small>
            <div className={w.hints}>
              {HINTS.map(([t, d, c], i) => <PopDiv key={t} n={i} base={0.4} step={0.25} className={w.hint}><i style={{ background: c }} /><b>{t}</b><small>{d}</small></PopDiv>)}
            </div>
          </div>
        )}
        {step === 1 && (
          <div className={w.queries}>
            <div className={w.qHead}><p className={w.cap}>Поисковые ключи</p><small>Частота запроса</small></div>
            {QUERIES.map(([q, d], i) => (
              <PopDiv key={q} n={i} base={0.15} step={0.28} className={w.q}>
                <b>{q}</b>
                <div className={w.qBar}><motion.i initial={{ scaleX: 0 }} animate={{ scaleX: d / 100 }} transition={{ delay: 0.4 + i * 0.28, duration: 0.9, ease: EASE }} /></div>
                <span>войдёт в текст</span>
              </PopDiv>
            ))}
          </div>
        )}
        {step === 2 && (
          <>
            <div className={w.tabsRow}>{SEO_TABS.map((x, i) => <span key={x} data-on={i === 1}>{x}</span>)}</div>
            <SeoDone />
          </>
        )}
      </Pane>
    </Win>
  );
}

/* ═════ 6. Создать бренд: анкета → название → фирменный стиль ═════ */
const NAMES = ["Тёплый угол", "Фитиль и воск", "Дом и свет", "Янтарная нота", "Мягкий огонь", "Соя и тепло"];
const PALETTE: [string, string][] = [["#F6B26B", "Янтарь"], ["#E4572E", "Пламя"], ["#FFF1CC", "Сливки"], ["#3B2A1E", "Шоколад"], ["#8FA37E", "Шалфей"]];
const BRIEF: [string, string][] = [["Название", "Тёплый угол"], ["Ниша", "Свечи ручной работы"], ["Описание", "Соевые свечи для дома и подарков"], ["Цвета", "Янтарь, пламя, сливки"], ["Стиль", "Уютный, натуральный"], ["Тон", "Тёплый, дружелюбный"]];

function BrandAsk() {
  const go = useAfter(4300);
  return (
    <div className={w.bHero}>
      <h3>Расскажите о вашем бренде</h3>
      <p>Агент придумает названия и соберёт логотип, цвета и шрифты.</p>
      <div className={w.bFields}>
        <div className={w.field}><small>Ниша</small><b><Typed text="Свечи ручной работы" cps={20} delay={300} /></b></div>
        <div className={w.field}><small>Описание</small><b className={w.multi}><Typed text="Соевые свечи с натуральными ароматами для дома и подарков. Уютно, без резких запахов." cps={26} delay={1300} /></b></div>
      </div>
      <button type="button" tabIndex={-1} className={w.bBtn} data-press={go}>Придумать названия</button>
    </div>
  );
}

function BrandNames() {
  const picked = useAfter(2600);
  return (
    <div className={w.bHero}>
      <h3>Название для вашего бренда</h3>
      <p>Выберите одно имя, позже его можно изменить.</p>
      <div className={w.nGrid}>
        {NAMES.map((x, i) => (
          <PopDiv key={x} n={i} base={0.1} step={0.2} className={w.nWrap}>
            <div className={w.nCard} data-on={picked && i === 0}>{x}</div>
          </PopDiv>
        ))}
      </div>
      <div className={w.bFoot}>
        <div className={w.field}><small>Пожелания к генерации</small><b>Только русские слова, без слова «свеча»</b></div>
        <span className={w.bBtn}>Придумать заново</span>
      </div>
    </div>
  );
}

function BrandBoard() {
  return (
    <div className={w.bHero}>
      <h3>Логотип и фирменный стиль</h3>
      <div className={w.bTags}>{BRIEF.map(([k, v]) => <span key={k}><small>{k}</small>{v}</span>)}</div>
      <div className={w.board}>
        <motion.div className={w.logo} initial={{ opacity: 0, scale: 0.92 }} animate={{ opacity: 1, scale: 1 }} transition={{ duration: 0.6, ease: EASE }}>
          <svg viewBox="0 0 24 24" width="64" height="64" aria-hidden><path d="M12 2.6c.9 3 4.2 4.9 4.2 9.1a4.2 4.2 0 0 1-8.4 0c0-1.9.9-3.1 2-4.1.1 1.7.8 2.3 1.4 2.4C10.7 7.8 11.1 5.2 12 2.6z" fill="#E4572E" /><rect x="6" y="18.4" width="12" height="3" rx="1.5" fill="#3B2A1E" /></svg>
          <b>Тёплый угол</b>
          <small>соевые свечи ручной работы</small>
        </motion.div>
        <div className={w.palette}>
          {PALETTE.map(([c, n], i) => <Pop key={c} n={i} base={0.35} step={0.15} className={w.sw}><i style={{ background: c }} /><b>{n}</b><small>{c}</small></Pop>)}
        </div>
        <motion.div className={w.type} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.9, duration: 0.5, ease: EASE }}>
          <b>Aa</b><span>Заголовки и текст<small>Шрифты для карточек и упаковки</small></span>
        </motion.div>
        <motion.div className={w.applied} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 1.2, duration: 0.6, ease: EASE }}>
          <Im src="/site/p5.webp" />
          <div><b>Тёплый угол</b><small>Свеча «Кедр», 250 мл</small></div>
        </motion.div>
      </div>
    </div>
  );
}

function BrandScene({ step }: { step: number }) {
  return (
    <Win crumb="Создать бренд">
      <Pane k={step}>
        {step === 0 && <BrandAsk />}
        {step === 1 && <BrandNames />}
        {step === 2 && <BrandBoard />}
      </Pane>
    </Win>
  );
}

/* ───── список инструментов ───── */
type Tool = { name: string; bg: string; ink: string; href: string; lead: string; steps: { t: string; d: string }[]; dwell: number[]; scene: (step: number) => ReactNode };

const TOOLS: Tool[] = [
  {
    name: "Поток", bg: "#EDE6D8", ink: "#4A3A1E", href: "/studio?intro=true",
    lead: "Одно фото товара превращается в готовую карточку для Wildberries: название, описание и восемь фото в разных сценах.",
    steps: [
      { t: "Загружаете фото", d: "Агент разбирает товар: категорию, цвет, материал и детали" },
      { t: "Получаете текст", d: "Три названия на выбор и описание с запросами покупателей" },
      { t: "Выбираете стиль", d: "Студия, интерьер, улица и другие сцены, формат кадра" },
      { t: "Получаете кадры", d: "Восемь фото с подписями в выбранных стилях" },
      { t: "Проверяете цену", d: "Рекомендуемая цена и сравнение с конкурентами" },
    ],
    dwell: [5200, 6200, 4600, 8200, 7000], scene: (s) => <FlowScene step={s} />,
  },
  {
    name: "Креатив", bg: "#FFE3D8", ink: "#8A2F12", href: "/studio/free",
    lead: "Опишите словами, что должно быть в кадре, и получите картинку или короткое видео для карточки, рекламы и соцсетей.",
    steps: [
      { t: "Описываете кадр", d: "Текст, референс-фото, формат и настроение" },
      { t: "Нейросеть рисует", d: "Три варианта за одну минуту, видно ход работы" },
      { t: "Выбираете лучший", d: "Доработка словами, видео на 5 секунд, скачивание" },
    ],
    dwell: [5600, 4400, 6200], scene: (s) => <CreativeScene step={s} />,
  },
  {
    name: "Автоответы", bg: "#FFF1CC", ink: "#7A5200", href: "/studio/auto-replies",
    lead: "Агент читает каждый отзыв и пишет ответ в вашем тоне. Вам остаётся прочитать черновик и нажать «Отправить».",
    steps: [
      { t: "Приходит отзыв", d: "Агент определяет тон, причину и что предложить покупателю" },
      { t: "Пишет черновик", d: "Ответ в выбранном тоне, без шаблонных фраз" },
      { t: "Вы отправляете", d: "Одной кнопкой, а похожие отзывы агент разбирает следом" },
    ],
    dwell: [4200, 6600, 5600], scene: (s) => <ReplyScene step={s} />,
  },
  {
    name: "Юнит-экономика", bg: "#DCEBFF", ink: "#12427E", href: "/studio/unit-economics",
    lead: "Цена и закупка в обмен на честный ответ: сколько заберёт Wildberries и сколько останется вам, ещё до закупки товара.",
    steps: [
      { t: "Вводите данные", d: "Категория, закупка, цена, налог и логистика" },
      { t: "Видите, куда уходят деньги", d: "Комиссия, налог, логистика, прибыль, маржа" },
      { t: "Подбираете цену", d: "Двигаете цену, и все строки пересчитываются, видно цену без убытка" },
    ],
    dwell: [3800, 4200, 8800], scene: (s) => <UnitScene step={s} />,
  },
  {
    name: "SEO-описания", bg: "#EBE8FF", ink: "#3D2F9E", href: "/studio/descriptions",
    lead: "Фото и название товара: агент подбирает запросы покупателей и пишет описание, куда они вписаны естественно.",
    steps: [
      { t: "Добавляете товар", d: "Фото и название, остальное агент определяет сам" },
      { t: "Подбор запросов", d: "Что ищут покупатели и какие запросы войдут в текст" },
      { t: "Копируете описание", d: "Заголовок и полное описание на несколько абзацев" },
    ],
    dwell: [4600, 4800, 10400], scene: (s) => <SeoScene step={s} />,
  },
  {
    name: "Создать бренд", bg: "#DCF6EC", ink: "#0B6B4B", href: "/studio",
    lead: "Расскажите, что вы продаёте. Агент предложит названия и фирменный стиль, а вы выберете то, что нравится.",
    steps: [
      { t: "Рассказываете о бренде", d: "Ниша и короткое описание, остальное агент поймёт сам" },
      { t: "Выбираете название", d: "Шесть вариантов, можно задать пожелания и придумать заново" },
      { t: "Забираете стиль", d: "Логотип, палитра, шрифты и пример на вашей карточке" },
    ],
    dwell: [5200, 5200, 6600], scene: (s) => <BrandScene step={s} />,
  },
];

export function WorkshopDemo({ index }: { index: number }) {
  const tool = TOOLS[index];
  const [step, setStep] = useState(0);
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref, { amount: 0.3 });
  const calm = useCalm();
  useEffect(() => {
    if (!tool || !inView || calm) return;
    const timer = window.setTimeout(() => setStep((value) => (value + 1) % tool.steps.length), tool.dwell[step]);
    return () => window.clearTimeout(timer);
  }, [tool, step, inView, calm]);
  if (!tool) return null;
  return (
    <div ref={ref} className={w.standalone} style={{ ["--bg" as string]: tool.bg, ["--ink2" as string]: tool.ink }}>
      <div className={w.plate}><div className={w.sceneWrap} key={step}>{tool.scene(step)}</div></div>
    </div>
  );
}

function Steps({ t, step, onPick, cycle }: { t: Tool; step: number; onPick: (k: number) => void; cycle: number }) {
  const calm = useCalm();
  return (
    <ol className={w.steps} style={{ ["--n" as string]: t.steps.length }}>
      {t.steps.map((s, k) => (
        <li key={s.t}>
          <button type="button" onClick={() => onPick(k)} data-on={k === step} data-done={k < step} aria-current={k === step ? "step" : undefined}>
            <span className={w.rail}>{k === step && !calm && <i key={`${cycle}-${step}`} style={{ animationDuration: `${t.dwell[k]}ms` }} />}{k < step && <i data-full />}</span>
            <small>{String(k + 1).padStart(2, "0")}</small>
            <b>{s.t}</b>
            <span>{s.d}</span>
          </button>
        </li>
      ))}
    </ol>
  );
}

export function Workshop() {
  const calm = useCalm();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.25 });
  const [st, setSt] = useState({ tool: 0, step: 0, cycle: 0, auto: true });
  const t = TOOLS[st.tool];
  const last = t.steps.length - 1;
  const step = calm ? last : st.step;

  useEffect(() => {
    if (!seen || calm) return;
    const id = window.setTimeout(() => {
      setSt((s) => {
        if (s.step < last) return { ...s, step: s.step + 1 };
        if (s.auto) return { tool: (s.tool + 1) % TOOLS.length, step: 0, cycle: s.cycle + 1, auto: true };
        return { ...s, step: 0, cycle: s.cycle + 1 };
      });
    }, t.dwell[st.step]);
    return () => window.clearTimeout(id);
  }, [st, seen, calm, last, t]);

  const pickTool = (i: number) => setSt((s) => ({ tool: i, step: 0, cycle: s.cycle + 1, auto: false }));
  const pickStep = (k: number) => setSt((s) => ({ ...s, step: k, cycle: s.cycle + 1, auto: false }));

  return (
    <section className={w.section} id="more" aria-labelledby="wk-h">
      <Reveal className={w.head}>
        <h2 id="wk-h">Мастерская</h2>
        <p>Раздел, который входит в агента, но работает и сам по себе. Здесь делают карточки, фото, видео и тексты, а ещё считают прибыль.</p>
      </Reveal>
      <Reveal delay={0.05}>
        <div ref={ref} className={w.layout} style={{ ["--bg" as string]: t.bg, ["--ink2" as string]: t.ink }}>
          <div className={w.tabs} role="tablist" aria-label="Инструменты Мастерской">
            {TOOLS.map((x, i) => {
              const on = i === st.tool;
              return (
                <button key={x.name} type="button" role="tab" aria-selected={on} className={w.tab} data-on={on} onClick={() => pickTool(i)}>
                  {on && <motion.span layoutId="wk-pill" className={w.pill} style={{ background: x.ink }} transition={{ duration: 0.55, ease: EASE }} />}
                  <span className={w.tabT}>{x.name}</span>
                </button>
              );
            })}
          </div>
          <div className={w.lead}>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={st.tool} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.35, ease: EASE }}>{t.lead}</motion.p>
            </AnimatePresence>
            <Link href={t.href} className={w.open}>Открыть {t.name}<ArrowRight size={16} strokeWidth={2.6} /></Link>
          </div>
          <div className={w.plate}>
            <div className={w.sceneWrap} key={`${st.tool}-${st.cycle}`} role="tabpanel" aria-label={t.name}>
              {t.scene(step)}
            </div>
          </div>
          <Steps t={t} step={step} onPick={pickStep} cycle={st.cycle} />
        </div>
      </Reveal>
    </section>
  );
}
