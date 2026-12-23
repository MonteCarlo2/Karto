"use client";

import { AnimatePresence, motion, useInView } from "framer-motion";
import { ArrowRight, BatteryFull, ChevronLeft, Mic, Paperclip, SignalHigh, Smile, Wifi } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { EASE, useCalm } from "./shared";
import { Mark } from "./ui";
import b from "./telegram.module.css";

/* Так выглядят сообщения нашего бота. Тексты кнопок взяты из кода бота. Кнопки в телефоне нажимаются. */

type Key = { t: string; go: string; main?: boolean };
type Msg = { out?: boolean; time: string; body: ReactNode; keys?: Key[][] };
type Script = { tab: string; hint: string; nodes: Record<string, Msg[]> };


const priceCard = (
  <>
    <b>💰 Изменение цены</b>
    <br />
    Рюкзак городской женский
    <br />
    <br />
    Было: 1 688 ₽
    <br />
    Станет: <b>1 942 ₽</b>
    <br />
    Скидка 20% не меняется
  </>
);

const reviewCard = (reply: string) => (
  <>
    <b>📩 Отзыв на подтверждение</b>
    <br />
    Кашпо керамическое, 14 см · ⭐⭐
    <span className={b.tgQuote}>«Кашпо красивое, но пришло без поддона»</span>
    <b>Ответ:</b> {reply}
  </>
);

const REPLY = "Здравствуйте, Марина! Нам жаль, что так вышло: поддон должен быть в комплекте. Пожалуйста, оформите обращение о неполном комплекте в личном кабинете.";

const RAW: Script[] = [
  {
    tab: "Изменить цену",
    hint: "Напишите, что сделать, обычными словами",
    nodes: {
      start: [
        { out: true, time: "09:41", body: "подними цену на рюкзак до безубытка" },
        { time: "09:41", body: priceCard, keys: [[{ t: "✅ Подтвердить", go: "ok", main: true }, { t: "✖ Отмена", go: "no" }]] },
      ],
      ok: [{ time: "09:42", body: "✅ Цена отправлена в Wildberries", keys: [[{ t: "↩ Отменить действие", go: "undo" }]] }],
      no: [{ time: "09:42", body: "Отменено. Цена осталась 1 688 ₽." }],
      undo: [{ time: "09:43", body: "↩ Цена возвращена: 1 688 ₽" }],
    },
  },
  {
    tab: "Ответить на отзыв",
    hint: "Черновик приходит сам, вы только решаете",
    nodes: {
      start: [
        {
          time: "09:58",
          body: reviewCard(REPLY),
          keys: [[{ t: "✅ ПОДТВЕРДИТЬ И ОТПРАВИТЬ", go: "sent", main: true }], [{ t: "✏️ Изменить", go: "edit" }, { t: "🔄 Заново", go: "redo" }]],
        },
      ],
      edit: [
        { out: true, time: "09:59", body: "сделай короче" },
        { time: "09:59", body: reviewCard("Марина, здравствуйте! Простите, что не было поддона. Оформите, пожалуйста, обращение о неполном комплекте."), keys: [[{ t: "✅ ПОДТВЕРДИТЬ И ОТПРАВИТЬ", go: "sent", main: true }]] },
      ],
      redo: [
        { time: "09:59", body: reviewCard("Здравствуйте, Марина. Сожалеем, что поддон не оказался в коробке. Он входит в комплект, оформите, пожалуйста, обращение о неполном комплекте."), keys: [[{ t: "✅ ПОДТВЕРДИТЬ И ОТПРАВИТЬ", go: "sent", main: true }]] },
      ],
      sent: [{ time: "10:00", body: "✅ Ответ отправлен покупателю" }],
    },
  },
  {
    tab: "Срочное само",
    hint: "Если что-то горит, бот напишет первым",
    nodes: {
      start: [
        {
          time: "08:30",
          body: (
            <>
              <b>🔴 Критично: продажа в минус</b>
              <br />
              Рюкзак городской женский
              <br />
              Маржа −164 ₽ с продажи
              <br />
              Безубыточная цена: 1 942 ₽
            </>
          ),
          keys: [[{ t: "₽ Исправить цену", go: "fix", main: true }, { t: "Позже", go: "later" }]],
        },
      ],
      later: [{ time: "08:31", body: "Хорошо, напомню в течение дня." }],
      fix: [{ time: "08:31", body: priceCard, keys: [[{ t: "✅ Подтвердить", go: "ok", main: true }, { t: "✖ Отмена", go: "no" }]] }],
      ok: [{ time: "08:32", body: "✅ Цена отправлена в Wildberries", keys: [[{ t: "↩ Отменить действие", go: "undo" }]] }],
      no: [{ time: "08:32", body: "Отменено. Цена осталась 1 688 ₽." }],
      undo: [{ time: "08:33", body: "↩ Цена возвращена: 1 688 ₽" }],
    },
  },
];

const SCRIPTS: Script[] = [
  { ...RAW[2], tab: "Уведомления", hint: "Бот сам пишет, когда что-то горит" },
  { ...RAW[1], tab: "Подтверждение одной кнопкой", hint: "Видите «было» и «станет», решаете сами" },
  { ...RAW[0], tab: "Свободная переписка", hint: "Пишите задачу своими словами, как человеку" },
];

type Shown = Msg & { id: number; pressed?: string };

function Phone({ script, auto, onUser }: { script: Script; auto: boolean; onUser: () => void }) {
  const calm = useCalm();
  const ref = useRef<HTMLDivElement>(null);
  const feed = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.5 });
  const [list, setList] = useState<Shown[]>([]);
  const [typing, setTyping] = useState(false);
  const counter = useRef(0);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const busy = useRef(false);
  const started = useRef(false);

  const clear = useCallback(() => { timers.current.forEach(clearTimeout); timers.current = []; }, []);
  const later = useCallback((fn: () => void, ms: number) => { timers.current.push(setTimeout(fn, ms)); }, []);

  const play = useCallback(
    (node: string) => {
      const msgs = script.nodes[node];
      if (!msgs) return;
      busy.current = true;
      let at = 0;
      msgs.forEach((m, i) => {
        at += m.out ? 450 : 1100;
        if (!m.out) later(() => setTyping(true), Math.max(0, at - 800));
        later(() => {
          setTyping(false);
          setList((v) => [...v, { ...m, id: ++counter.current }]);
          if (i === msgs.length - 1) busy.current = false;
        }, at);
      });
    },
    [script, later],
  );

  useEffect(() => clear, [clear]);
  useEffect(() => {
    if (started.current) return;
    if (calm) {
      started.current = true;
      later(() => setList(script.nodes.start.map((m, i) => ({ ...m, id: i + 1 }))), 0);
    } else if (seen) {
      started.current = true;
      later(() => play("start"), 500);
    }
  }, [script, calm, seen, later, play]);

  useEffect(() => {
    feed.current?.scrollTo({ top: feed.current.scrollHeight, behavior: calm ? "auto" : "smooth" });
  }, [list, typing, calm]);

  const press = useCallback(
    (id: number, key: Key) => {
      if (busy.current) return;
      setList((v) => v.map((m) => (m.id === id ? { ...m, pressed: key.t } : m)));
      play(key.go);
    },
    [play],
  );

  useEffect(() => {
    if (!auto || calm || !seen || typing) return;
    const last = list[list.length - 1];
    if (!last || busy.current) return;
    const keys = last.keys?.flat();
    if (keys && !last.pressed) {
      const k = keys.find((x) => x.main) ?? keys[0];
      const t = setTimeout(() => press(last.id, k), 2600);
      return () => clearTimeout(t);
    }
    const t = setTimeout(() => { clear(); setList([]); counter.current = 0; play("start"); }, 6500);
    return () => clearTimeout(t);
  }, [auto, calm, seen, list, typing, press, play, clear]);

  return (
    <div ref={ref} className={b.phone} role="group" aria-label="Переписка с агентом KARTO в Telegram. Кнопки в сообщениях нажимаются.">
      <i className={b.btnA} aria-hidden /><i className={b.btnB} aria-hidden /><i className={b.btnC} aria-hidden /><i className={b.btnP} aria-hidden />
      <div className={b.screen}>
        <div className={b.island} aria-hidden />
        <div className={b.status} aria-hidden>
          <span>9:41</span>
          <span className={b.icons}><SignalHigh size={16} /><Wifi size={16} /><BatteryFull size={22} /></span>
        </div>
        <div className={b.head}>
          <span className={b.back}><ChevronLeft size={28} strokeWidth={2.4} aria-hidden /><em>Чаты</em><u>3</u></span>
          <span className={b.title}><b>KARTO</b><small>бот</small></span>
          <span className={b.avatar}><Mark size={28} /></span>
        </div>
        <div className={b.feed} ref={feed}>
          <span className={b.date}>Сегодня</span>
          <AnimatePresence initial={false}>
            {list.map((m) => (
              <motion.div key={m.id} className={`${b.row} ${m.out ? b.out : ""}`} initial={{ opacity: 0, y: 18, scale: 0.94 }} animate={{ opacity: 1, y: 0, scale: 1 }} transition={{ duration: 0.45, ease: EASE }}>
                <div className={b.msg}>
                  {m.body}
                  <time>{m.time}{m.out && <span aria-hidden> ✓✓</span>}</time>
                </div>
                {m.keys && (
                  <div className={b.keys}>
                    {m.keys.map((row) => (
                      <div key={row.map((k) => k.t).join()}>
                        {row.map((k) => (
                          <button type="button" key={k.t} data-on={m.pressed === k.t} disabled={Boolean(m.pressed)} onClick={() => { onUser(); press(m.id, k); }}>
                            {k.t}
                          </button>
                        ))}
                      </div>
                    ))}
                  </div>
                )}
              </motion.div>
            ))}
            {typing && (
              <motion.div key="typing" className={b.row} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }}>
                <div className={`${b.msg} ${b.typing}`} aria-label="Агент печатает"><i /><i /><i /></div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <div className={b.input} aria-hidden>
          <Paperclip size={24} />
          <span className={b.field}><span>Сообщение</span><Smile size={22} /></span>
          <Mic size={26} />
        </div>
        <div className={b.homeBar} aria-hidden />
      </div>
    </div>
  );
}

export function TelegramBand() {
  const [tab, setTab] = useState(0);
  const [auto, setAuto] = useState(true);
  return (
    <section className={b.band} id="telegram">
      <svg className={b.plane} viewBox="0 0 240 240" aria-hidden><path d="M222 28 24 104c-8 3-8 14 0 17l48 18 18 58c2 6 10 8 14 3l26-27 48 35c6 4 13 1 15-6L238 40c2-9-6-16-16-12ZM98 140l92-62-72 74-6 28Z" fill="currentColor" /></svg>
      <div className={b.grid}>
        <div className={b.copy}>
          <h2>Агент в вашем Telegram</h2>
          <p>Полный функционал агента в мессенджере: уведомления о важном, подтверждение действий одной кнопкой и свободная переписка.</p>
          <div className={b.tabs} role="tablist" aria-label="Что умеет бот">
            {SCRIPTS.map((sc, i) => (
              <button type="button" role="tab" aria-selected={i === tab} key={sc.tab} onClick={() => { setAuto(false); setTab(i); }}>
                <span>{sc.tab}</span>
                <small>{sc.hint}</small>
              </button>
            ))}
          </div>
          <Link className={b.cta} href="/login?mode=register">
            Подключить бесплатно
            <span><ArrowRight size={16} strokeWidth={2.6} aria-hidden /></span>
          </Link>
        </div>

        <div className={b.stage}>
          <Phone key={tab} script={SCRIPTS[tab]} auto={auto} onUser={() => setAuto(false)} />
        </div>
      </div>
    </section>
  );
}
