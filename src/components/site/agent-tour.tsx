"use client";

import { motion } from "framer-motion";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { EASE, useCalm } from "./shared";
import { SCREENS, type ScreenId } from "./agent-screens";
import t from "./agent-tour.module.css";

type Section = { id: ScreenId; title: string; detail: string };

export const SECTIONS: Section[] = [
  { id: "chat", title: "Переписка с агентом", detail: "Дайте поручение своими словами. Агент покажет, что изменится, и дождётся вашего согласия." },
  { id: "tasks", title: "Задачи", detail: "Срочные дела вверху. В каждой задаче есть причина и следующее действие." },
  { id: "strategy", title: "Стратегии", detail: "План по дням показывает, что сделает агент, что нужно от вас и когда проверить итог." },
  { id: "ads", title: "Реклама", detail: "Сверяйте расход и заказы. Кампанию, которая не окупается, можно поставить на паузу." },
  { id: "reviews", title: "Отзывы и автоответы", detail: "Агент готовит ответы. Правила автоответов задаёте вы." },
  { id: "stock", title: "Склад и поставки", detail: "Смотрите остатки FBO и FBS, на сколько дней хватит товара и сколько довезти." },
  { id: "money", title: "Деньги и аналитика", detail: "Смотрите прибыль по каждому товару и замечайте, где магазин теряет деньги." },
];

/** Подгоняет окно кабинета под ширину колонки: рисуется в 1120 px и уменьшается без перерасчёта вёрстки. */
function Fit({ children, w = 1120 }: { children: ReactNode; w?: number }) {
  const ref = useRef<HTMLDivElement>(null);
  const [z, setZ] = useState(1);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const upd = () => setZ(Math.min(1, el.clientWidth / w));
    upd();
    const ro = new ResizeObserver(upd);
    ro.observe(el);
    return () => ro.disconnect();
  }, [w]);
  return <div ref={ref} className={t.fit}><div style={{ width: w, zoom: z }}>{children}</div></div>;
}

function Showcase({ id }: { id: ScreenId }) {
  const Screen = SCREENS[id];
  return (
    <div className={t.stage} data-scene={id}>
      <Fit><Screen /></Fit>
    </div>
  );
}

export function AgentTour() {
  const calm = useCalm();
  const blocks = useRef<(HTMLDivElement | null)[]>([]);
  const [active, setActive] = useState(0);
  const [prog, setProg] = useState(0);
  const raf = useRef(0);

  const measure = useCallback(() => {
    const line = window.innerHeight * 0.5;
    let idx = 0;
    let p = 0;
    blocks.current.forEach((el, i) => {
      if (!el) return;
      const r = el.getBoundingClientRect();
      if (r.top <= line) {
        idx = i;
        p = Math.min(1, Math.max(0, (line - r.top) / r.height));
      }
    });
    setActive(idx);
    setProg(p);
  }, []);

  useEffect(() => {
    const on = () => { cancelAnimationFrame(raf.current); raf.current = requestAnimationFrame(measure); };
    const first = requestAnimationFrame(measure);
    window.addEventListener("scroll", on, { passive: true });
    window.addEventListener("resize", on);
    return () => { window.removeEventListener("scroll", on); window.removeEventListener("resize", on); cancelAnimationFrame(raf.current); cancelAnimationFrame(first); };
  }, [measure]);

  const go = (i: number) => {
    const el = blocks.current[i];
    if (!el) return;
    const r = el.getBoundingClientRect();
    window.scrollTo({ top: window.scrollY + r.top + r.height / 2 - window.innerHeight / 2, behavior: calm ? "instant" : "smooth" });
  };

  return (
    <div className={t.tour}>
      <nav className={t.left} aria-label="Разделы демонстрации">
        <ul className={t.menu}>
          {SECTIONS.map((x, i) => (
            <li key={x.id} data-on={i === active} data-upcoming={i > active}>
              <button type="button" onClick={() => go(i)} aria-current={i === active}>
                <span className={t.ttl}>{x.title}</span>
                <span className={t.bar} aria-hidden="true"><i style={{ transform: `scaleX(${i < active ? 1 : i === active ? prog : 0})` }} /></span>
              </button>
              <div className={t.more} aria-hidden={i !== active}>
                <div><p className={t.lead}>{x.detail}</p></div>
              </div>
            </li>
          ))}
        </ul>
      </nav>
      <div className={t.right}>
        {SECTIONS.map((x, i) => (
          <div key={x.id} id={"agent-" + x.id} style={{ scrollMarginTop: 90 }} ref={(el) => { blocks.current[i] = el; }} className={t.block}>
            <div className={t.mHead}><h3>{x.title}</h3><p>{x.detail}</p></div>
            <motion.div initial={calm ? false : { y: 22 }} whileInView={{ y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: 0.65, ease: EASE }}>
              <Showcase id={x.id} />
            </motion.div>
          </div>
        ))}
      </div>
    </div>
  );
}
