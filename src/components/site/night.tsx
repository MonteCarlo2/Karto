"use client";

import { motion, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { useRef, useState, type ReactNode } from "react";
import { Megaphone, MessageSquareWarning, PackageX, Snowflake, Tag, TrendingDown } from "lucide-react";
import { useCalm } from "./shared";
import { Photo, rub, useNarrow, type ProductKey } from "./ui";
import p from "./night.module.css";

/* «Ночь магазина»: ночное небо над лентой времени. Пока человек листает, идут часы с 22:00 до 08:00,
   на ленте всплывают события, счётчик потерь растёт, а небо к утру светлеет. Товары условные. */

type Kind = "price" | "promo" | "stock" | "review" | "ads" | "frozen";
type Ev = { at: number; id: ProductKey; kind: Kind; title: string; text: string; loss: number; tag?: string };
const KINDS: Record<Kind, { name: string; c: string; icon: ReactNode }> = {
  price: { name: "Убыток", c: "#E5483A", icon: <TrendingDown size={16} /> },
  promo: { name: "Акция", c: "#D6336C", icon: <Tag size={16} /> },
  stock: { name: "Склад", c: "#F08A24", icon: <PackageX size={16} /> },
  review: { name: "Отзыв", c: "#E0A100", icon: <MessageSquareWarning size={16} /> },
  ads: { name: "Реклама", c: "#3B82F6", icon: <Megaphone size={16} /> },
  frozen: { name: "Деньги в остатках", c: "#0FA3B1", icon: <Snowflake size={16} /> },
};

// at: часы от 22:00 (0 = 22:00, 10 = 08:00)
const EVENTS: Ev[] = [
  { at: 0.7, id: "backpack", kind: "price", title: "Продажа в минус", text: "Три заказа по 1 688 ₽, с каждого −164 ₽", loss: 492 },
  { at: 2.0, id: "cedar", kind: "stock", title: "Товар закончился", text: "Остаток 0, а реклама продолжает тратить", loss: 1240 },
  { at: 3.6, id: "inzhir", kind: "promo", title: "Акция увела цену в минус", text: "Цена входа ниже себестоимости, заказы идут", loss: 2380 },
  { at: 5.2, id: "graphite", kind: "review", title: "Негативный отзыв без ответа", text: "«Молния заедает». Его уже читают покупатели", loss: 0, tag: "ждёт ответа" },
  { at: 7.3, id: "planter", kind: "ads", title: "Реклама без заказов", text: "Кампания тратит бюджет и не приводит заказы", loss: 3100 },
  { at: 8.8, id: "planter", kind: "frozen", title: "Деньги зависли в остатках", text: "Запас на 160 дней, склад берёт за хранение", loss: 0, tag: "86 400 ₽ заморожено" },
];
const TOTAL = EVENTS.reduce((s, e) => s + e.loss, 0);

function clock(h: number) {
  const total = Math.round((22 * 60 + h * 60) / 5) * 5;
  const m = ((total % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
}

const STARS = Array.from({ length: 46 }, (_, i) => {
  const r = (n: number) => { const x = Math.sin(i * 91.7 + n * 12.9898) * 43758.5453; return x - Math.floor(x); };
  const q = (v: number) => Math.round(v * 100) / 100;
  return { x: q(r(1) * 100), y: q(r(2) * 62), s: q(1 + r(3) * 2.2), d: q(r(4) * 3) };
});

const pct = (at: number) => 9 + (at / 10) * 82;

function EventCard({ e, up, on }: { e: Ev; up: boolean; on: boolean }) {
  return (
    <div className={p.pin} data-up={up} data-on={on} style={{ left: `${pct(e.at)}%` }}>
      <div className={p.card} style={{ ["--k" as string]: KINDS[e.kind].c }}>
        <div className={p.kind}>{KINDS[e.kind].icon}<span>{KINDS[e.kind].name}</span><time>{clock(e.at)}</time></div>
        <div className={p.body}>
          <Photo id={e.id} size={44} radius={12} />
          <div><b>{e.title}</b><small>{e.text}</small></div>
        </div>
        {e.loss ? <span className={p.cost}>{rub(-e.loss)}</span> : <span className={p.risk}>{e.tag}</span>}
      </div>
      <i className={p.stem} aria-hidden />
    </div>
  );
}

export function Night() {
  const narrow = useNarrow();
  const calm = useCalm();

  if (!narrow && !calm) return <NightAnimated />;

  return (
    <section className={p.flat} id="night" aria-labelledby="night-h">
      <h2 id="night-h">Пока вы спите, магазин теряет деньги</h2>
      <p>Wildberries работает без выходных, а проверять цены, остатки и рекламу ночью некому. Агент следит за этим круглосуточно и замечает проблему сразу.</p>
      <ul className={p.flatList}>
        {EVENTS.map((e) => (
          <li key={e.title}>
            <time>{clock(e.at)}</time>
            <Photo id={e.id} size={44} radius={12} />
            <div><b>{e.title}</b><small>{e.text}</small></div>
            {e.loss ? <span className={p.cost}>{rub(-e.loss)}</span> : <span className={p.risk}>{e.tag}</span>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function NightAnimated() {
  const ref = useRef<HTMLElement>(null);
  const { scrollYProgress } = useScroll({ target: ref, offset: ["start start", "end end"] });
  const hours = useTransform(scrollYProgress, [0.05, 0.92], [0, 10]);
  const [h, setH] = useState(0);
  useMotionValueEvent(hours, "change", (v) => setH(Math.round(Math.min(10, Math.max(0, v)) * 12) / 12));

  const bg = useTransform(scrollYProgress, [0, 0.42, 0.62, 0.78, 0.94], ["#0A1030", "#16235A", "#B8554A", "#FFB84D", "#FFD65A"]);
  const ink = useTransform(scrollYProgress, [0.68, 0.7], ["#EAF0FF", "#011408"]);
  const sub = useTransform(scrollYProgress, [0.68, 0.7], ["rgba(234,240,255,.74)", "#3E4C3F"]);
  const loss = useTransform(scrollYProgress, [0.68, 0.7], ["#FF8C7C", "#B93528"]);
  const stars = useTransform(scrollYProgress, [0.4, 0.62], [1, 0]);
  const moonY = useTransform(scrollYProgress, [0.2, 0.55], ["9%", "85%"]);
  const moonO = useTransform(scrollYProgress, [0.3, 0.58], [1, 0]);
  const sunY = useTransform(scrollYProgress, [0.5, 0.95], ["90%", "-4%"]);
  const sunO = useTransform(scrollYProgress, [0.5, 0.7], [0, 1]);
  const morn = useTransform(scrollYProgress, [0.88, 0.96], [0, 1]);
  const line = useTransform(scrollYProgress, [0.68, 0.7], ["rgba(234,240,255,.35)", "rgba(1,20,8,.22)"]);

  const shown = EVENTS.filter((e) => e.at <= h);
  const lost = shown.reduce((s, e) => s + e.loss, 0);

  return (
    <motion.section ref={ref} className={p.section} id="night" aria-labelledby="night-h" style={{ height: "420svh", backgroundColor: bg, color: ink }}>
      <div className={p.sky} aria-hidden>
        <motion.div className={p.stars} style={{ opacity: stars }}>
          {STARS.map((s, i) => <i key={i} style={{ left: `${s.x}%`, top: `${s.y}%`, width: s.s, height: s.s, animationDelay: `${s.d}s` }} />)}
        </motion.div>
        <motion.div className={p.moon} style={{ top: moonY, opacity: moonO }}><i /></motion.div>
        <motion.div className={p.sun} style={{ top: sunY, opacity: sunO }} />
      </div>
      <div className={p.sticky}>
        <div className={p.head}>
          <div className={p.copy}>
            <h2 id="night-h">Пока вы спите, магазин теряет деньги</h2>
            <motion.p style={{ color: sub }}>Wildberries работает без выходных, а проверять цены, остатки и рекламу ночью некому. Агент следит за этим круглосуточно и замечает проблему сразу.</motion.p>
          </div>
          <div className={p.read}>
            <div className={p.clock}>{clock(h)}</div>
            <motion.div className={p.loss} style={{ color: loss }}>
              <small>Потеряно за ночь</small>
              <b>{rub(-lost)}</b>
            </motion.div>
          </div>
        </div>

        <div className={p.timeline}>
          <motion.i className={p.axis} style={{ backgroundColor: line }} aria-hidden />
          <ul className={p.hours} aria-hidden>
            {[22, 23, 0, 1, 2, 3, 4, 5, 6, 7, 8].map((hh, i) => (
              <motion.li key={hh} style={{ left: `${9 + (i / 10) * 82}%`, color: sub }}>{String(hh).padStart(2, "0")}</motion.li>
            ))}
          </ul>
          <span className={p.head2} style={{ left: `${9 + (h / 10) * 82}%` }} aria-hidden />
          {EVENTS.map((e, i) => <EventCard key={e.title} e={e} up={i % 2 === 0} on={e.at <= h} />)}
        </div>

        <motion.p className={p.morning} style={{ color: ink, opacity: morn }}>
          Утро. За ночь потеряно {rub(-TOTAL)}. Агент замечает каждое такое событие сразу.
        </motion.p>
      </div>
    </motion.section>
  );
}
