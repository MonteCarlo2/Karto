"use client";

import { motion, useInView, useMotionValueEvent, useScroll, useTransform } from "framer-motion";
import { ArrowRight, MousePointer2, Undo2, UserCheck, X, Zap } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { EASE, useCalm } from "./shared";
import { Photo, Tick, useNarrow } from "./ui";
import b from "./blocks.module.css";

/* Первый экран: живой агент. Сам проходит весь путь, а кнопки нажимаются и руками. */

// Первый экран: человек пишет задачу, агент заходит в кабинет, сканирует магазин и предлагает действие.
type Scene = {
  chip: string;
  hint: string;
  ask: string;
  steps: [string, string, string];
  meta: string;
  head: string;
  photo: "backpack" | "graphite" | "planter";
  subject: string;
  change?: { label: string; from: string; to: string };
  draft?: string;
  note: string;
  yes: string;
  no: string;
  done: string;
  doneSub: string;
  undo: boolean;
  scan: { img?: "backpack" | "inzhir" | "graphite" | "planter" | "cedar"; t?: string; hot?: boolean }[];
};

const SCENES: Scene[] = [
  {
    chip: "Поднять цену",
    hint: "Рюкзак продаётся в минус",
    ask: "Подними цену на городской рюкзак, чтобы не работать в минус",
    steps: ["Открываю кабинет Wildberries", "Сканирую товары, цены и расходы", "Нашёл: с каждой продажи −164 ₽"],
    meta: "36 проверок",
    head: "Изменение цены",
    photo: "backpack",
    subject: "Рюкзак городской женский",
    change: { label: "Цена", from: "1 688 ₽", to: "1 942 ₽" },
    note: "С каждой продажи будет 0 ₽ вместо −164 ₽. Скидка WB Клуба не меняется.",
    yes: "Подтвердить",
    no: "Отклонить",
    done: "Цена отправлена в Wildberries",
    doneSub: "Записано в журнал действий",
    undo: true,
    scan: [{ img: "backpack", hot: true }, { img: "inzhir" }, { img: "graphite" }, { img: "planter" }, { img: "cedar" }],
  },
  {
    chip: "Ответить на отзыв",
    hint: "Отзыв на 2 звезды без ответа",
    ask: "Ответь Марине на отзыв про кашпо",
    steps: ["Открываю отзывы и вопросы", "Читаю отзыв и сверяю с заказом", "Пишу ответ в вашем тоне"],
    meta: "12 отзывов",
    head: "Ответ на отзыв",
    photo: "planter",
    subject: "Марина · 2 звезды · Кашпо керамическое",
    draft: "Здравствуйте, Марина! Нам жаль, что так вышло: поддон должен быть в комплекте. Оформите обращение в личном кабинете, и мы всё исправим.",
    note: "Отправленный ответ покупатель увидит сразу, отозвать его нельзя.",
    yes: "Отправить",
    no: "Переписать",
    done: "Ответ отправлен покупателю",
    doneSub: "Отозвать его уже нельзя",
    undo: false,
    scan: [{ t: "★ 2 · Марина", hot: true }, { t: "★ 5 · Олег" }, { t: "★ 4 · Анна" }, { t: "★ 5 · Ирина" }],
  },
  {
    chip: "Снизить ставку",
    hint: "Ставка выше окупаемости",
    ask: "Ставка в рекламе рюкзаков слишком высокая, поправь",
    steps: ["Открываю рекламные кампании", "Сверяю ставки с окупаемостью", "Заказ окупается при ставке до 11 ₽"],
    meta: "4 кампании",
    head: "Изменение ставки",
    photo: "graphite",
    subject: "Кампания «Рюкзаки»",
    change: { label: "Ставка", from: "14 ₽", to: "11 ₽" },
    note: "Показы останутся, а лишние траты на клик уйдут.",
    yes: "Подтвердить",
    no: "Отклонить",
    done: "Ставка изменена",
    doneSub: "Записано в журнал действий",
    undo: true,
    scan: [{ t: "Рюкзаки · 14 ₽", hot: true }, { t: "Кашпо · 9 ₽" }, { t: "Графит · 11 ₽" }, { t: "Кедр · 8 ₽" }],
  },
];

const STEP_MS = [750, 1500, 800];

/* Значок агента, как в разделе «Агент» кабинета: зелёный шар с бликом и двумя глазами. Моргает, при работе пульсирует и осматривается. */
function Orb({ busy }: { busy: boolean }) {
  return (
    <span className={b.orb} data-busy={busy} role="img" aria-label="Агент">
      <i />
      <i />
    </span>
  );
}

/* Строка ввода живёт отдельно: печатает сама и не перерисовывает весь блок. */
function InputBar({ text, typing, onSent }: { text: string; typing: boolean; onSent: () => void }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!typing) return;
    let t: ReturnType<typeof setTimeout>;
    if (i < text.length) t = setTimeout(() => setI((v) => v + 1), 34);
    else t = setTimeout(onSent, 450);
    return () => clearTimeout(t);
  }, [typing, i, text, onSent]);
  const shown = typing ? text.slice(0, i) : "";
  return (
    <div className={b.chInput}>
      <p data-empty={!shown}>{shown || "Напишите задачу агенту…"}{typing && <i className={b.caret} />}</p>
      <span data-on={typing && i > 0}><ArrowRight size={20} strokeWidth={2.6} aria-hidden /></span>
    </div>
  );
}

type Mode = "ask" | "auto" | "undo";

function Demo({ focus }: { focus: Mode | null }) {
  const calm = useCalm();
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, { amount: 0.4 });
  const [si, setSi] = useState(0);
  const [st, setSt] = useState(calm ? 3 : 0); // 0 печатает, 1 агент работает, 2 предложение, 3 готово
  const [n, setN] = useState(calm ? 3 : 0); // сколько шагов закончено
  const [press, setPress] = useState(false);
  const [hold, setHold] = useState(false);
  const [tap, setTap] = useState(false);
  const [lens, setLens] = useState(false); // «лупа» включается позже, когда решение уже на экране
  const [why, setWhy] = useState<"no" | "undo">("no");
  const sc = SCENES[si];

  // Когда экран «перетёк» во второй блок, показываем решение: ждёт «да» или сделано само по правилу.
  const [pf, setPf] = useState(focus);
  if (pf !== focus) {
    setPf(focus);
    setSi(0);
    setPress(false);
    setTap(false);
    if (!focus) setLens(false);
    setWhy("no");
    if (focus) { setN(3); setSt(focus === "ask" || (focus === "auto" && !calm) ? 2 : 3); } else { setSt(0); setN(0); }
  }

  // Без кликов: в режиме «Решаете вы» нажимается «Подтвердить», в режиме «вернуть» нажимается «Вернуть как было».
  useEffect(() => {
    if (!focus || calm) return;
    if (focus === "auto") { const z = setTimeout(() => setSt(3), 2400); return () => clearTimeout(z); }
    const a = setTimeout(() => (focus === "ask" ? setPress(true) : setTap(true)), 2300);
    const z = setTimeout(() => {
      if (focus === "ask") { setPress(false); setSt(3); } else { setTap(false); setWhy("undo"); setSt(4); }
    }, 2800);
    return () => { clearTimeout(a); clearTimeout(z); };
  }, [focus, calm]);

  useEffect(() => {
    if (!focus || lens) return;
    const t = setTimeout(() => setLens(true), 1500);
    return () => clearTimeout(t);
  }, [focus, lens]);

  const sent = useCallback(() => { setSt(1); setN(0); }, []);

  useEffect(() => {
    if (!seen || calm || hold || st === 0 || focus) return;
    let t: ReturnType<typeof setTimeout>;
    if (st === 1) {
      t = n < 3 ? setTimeout(() => setN(n + 1), STEP_MS[n]) : setTimeout(() => setSt(2), 350);
    } else if (st === 2) {
      t = setTimeout(() => {
        setPress(true);
        setTimeout(() => { setPress(false); setSt(3); }, 420);
      }, 3800);
    } else {
      t = setTimeout(() => { setSi((x) => (x + 1) % SCENES.length); setSt(0); setN(0); }, 4000);
    }
    return () => clearTimeout(t);
  }, [seen, calm, hold, st, n, focus]);

  const pick = (i: number) => { setSi(i); setSt(0); setN(0); setPress(false); };

  return (
    <div ref={ref} className={b.ch} data-focus={!!focus} data-lens={lens} role="group" aria-label="Пример: вы пишете задачу, агент сканирует магазин и предлагает решение">
      <div className={b.chFeed} key={si}>
        {st === 0 && (
          <div className={b.chRow}>
            <Orb busy={false} />
            <div className={b.chBot}>
              <p className={b.hiText}>Доброе утро. Пока вы спали, я проверил магазин и нашёл три места, где можно заработать больше. Напишите задачу или выберите одну из них.</p>
              <div className={b.hiCards}>
                {SCENES.map((x, i) => (
                  <button key={x.chip} type="button" data-on={i === si} onClick={() => pick(i)}>
                    <Photo id={x.photo} size={40} radius={11} />
                    <span><b>{x.chip}</b><small>{x.hint}</small></span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        )}
        {st >= 1 && <div className={b.chMe}>{sc.ask}</div>}

        {st >= 1 && (
          <div className={b.chRow}>
            <Orb busy={st === 1} />
            <div className={b.chBot}>
              <ul className={b.chSteps}>
                {sc.steps.map((tx, i) => {
                  const fin = st > 1 || n > i;
                  const run = st === 1 && n === i;
                  if (!fin && !run) return null;
                  return (
                    <li key={tx} data-run={run}>
                      <span className={b.chDot} data-d={fin}>{fin ? <Tick size={12} stroke={4} color="#011408" /> : <span className={b.chSpin} />}</span>
                      <div>
                        <p>{tx}{fin && i === 1 && <em>{sc.meta}</em>}</p>
                        {i === 1 && (
                          <div className={b.scan} data-open={run}>
                            <div>
                              <div className={b.scanRow}>
                                {sc.scan.map((it, k) => (
                                  <span key={k} data-hot={it.hot} style={{ animationDelay: `${k * 0.2}s` }}>
                                    {it.img && <Photo id={it.img} size={36} radius={10} />}
                                    {it.t && <b>{it.t}</b>}
                                  </span>
                                ))}
                              </div>
                              <span className={b.scanFill} />
                            </div>
                          </div>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>

              {st >= 2 && (
                <motion.div className={b.chCard} onMouseEnter={() => setHold(true)} onMouseLeave={() => setHold(false)} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0, scale: lens ? 1.045 : 1 }} style={{ transformOrigin: "86% 100%" }} transition={{ duration: 0.45, ease: EASE, scale: { duration: 1.1, ease: EASE } }}>
                  <div className={b.chCardHead}>
                    <Photo id={sc.photo} size={44} radius={12} />
                    <div><b>{sc.head}</b><small>{sc.subject}</small></div>
                    {focus ? <em data-kind={focus}>{focus === "ask" ? "Решаете вы" : focus === "auto" ? "Решает агент" : "Можно вернуть"}</em> : st === 2 && <em>ждёт вашего «да»</em>}
                  </div>
                  {sc.change && st !== 4 && (
                    <div className={b.chChange}>
                      <span><small>{sc.change.label} сейчас</small><b>{sc.change.from}</b></span>
                      <ArrowRight size={20} aria-hidden />
                      <span data-next><small>Станет</small><b>{sc.change.to}</b></span>
                    </div>
                  )}
                  {sc.draft && st !== 4 && <p className={b.chDraft}>{sc.draft}</p>}
                  <motion.div key={`${st}${focus ?? ""}`} initial={focus ? { opacity: 0, y: 10 } : false} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.55, ease: EASE }}>
                  {st === 2 && focus === "auto" ? (
                    <div className={b.chAuto}>
                      <span><Zap size={20} aria-hidden /></span>
                      <div>
                        <b>Агент сам проверяет своё правило</b>
                        <small>«Цена не ниже 1 500 ₽»: новая цена 1 942 ₽ подходит</small>
                        <i aria-hidden />
                      </div>
                    </div>
                  ) : st === 2 ? (
                    <>
                      <p className={b.chNote}>{sc.note}</p>
                      <div className={b.chActs}>
                        <button type="button" className={`${b.chYes} ${press ? b.pressed : ""}`} onClick={() => setSt(3)}>
                          <Tick size={16} stroke={3.4} />{sc.yes}
                        </button>
                        <button type="button" className={b.chNo} onClick={() => { setWhy("no"); setSt(4); }}>{sc.no}</button>
                        {!hold && !calm && (!focus || focus === "ask") && (
                          <motion.span className={b.cursor} initial={{ x: 130, y: 90, opacity: 0 }} animate={{ x: 0, y: 0, opacity: 1 }} transition={{ delay: focus ? 0.4 : 1, duration: focus ? 1.5 : 1.7, ease: EASE }} aria-hidden>
                            <MousePointer2 size={26} fill="#011408" stroke="#fff" strokeWidth={1.4} />
                          </motion.span>
                        )}
                      </div>
                    </>
                  ) : st === 4 ? (
                    <div className={b.chDone} data-neutral>
                      <span><X size={18} strokeWidth={3} aria-hidden /></span>
                      <div>
                        <b>{why === "no" ? (sc.change ? "Отклонено" : "Не отправлено") : "Возвращено как было"}</b>
                        <small>{sc.change ? `${sc.change.label} ${why === "no" ? "осталась" : "снова"} ${sc.change.from}` : "Ответ покупателю не ушёл"}</small>
                      </div>
                      <button type="button" onClick={() => setSt(focus === "auto" ? 3 : 2)}>{focus === "auto" ? "Применить снова" : "Предложить снова"}</button>
                    </div>
                  ) : (
                    <div className={b.chDone}>
                      <span><Tick size={18} stroke={3.6} color="#011408" /></span>
                      <div><b>{focus === "auto" ? "Цена изменена автоматически" : sc.done}</b><small>{focus === "auto" ? "Сработало ваше правило: цена не ниже 1 500 ₽" : sc.doneSub}</small></div>
                      {sc.undo && <button type="button" data-tap={tap} onClick={() => { setWhy("undo"); setSt(4); }}>Вернуть как было</button>}
                    </div>
                  )}
                  </motion.div>
                </motion.div>
              )}
            </div>
          </div>
        )}
      </div>

      <InputBar text={sc.ask} typing={st === 0 && (seen || calm) && !focus} onSent={sent} key={`in${si}`} />
    </div>
  );
}

function Panels({ style1, style2 }: { style1?: React.ComponentProps<typeof motion.span>["style"]; style2?: React.ComponentProps<typeof motion.span>["style"] }) {
  return (
    <>
      <motion.span className={b.back1} aria-hidden style={style1}>
        <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%"><g fill="none" stroke="#03452A" strokeOpacity=".16" strokeWidth="1.5"><circle cx="70" cy="70" r="60" /><circle cx="70" cy="70" r="110" /><circle cx="70" cy="70" r="160" /><circle cx="70" cy="70" r="210" /><circle cx="70" cy="70" r="260" /></g></svg>
      </motion.span>
      <motion.span className={b.back2} aria-hidden style={style2}>
        <svg viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" width="100%" height="100%">
          <g fill="none" stroke="#B9FF4B" strokeOpacity=".2" strokeWidth="1.5">
            <path d="M0 210 H400 M0 120 H400 M130 0 V300 M270 0 V300" strokeOpacity=".09" />
            <circle cx="400" cy="300" r="70" /><circle cx="400" cy="300" r="130" /><circle cx="400" cy="300" r="190" /><circle cx="400" cy="300" r="250" />
          </g>
          <rect x="130" y="120" width="140" height="90" rx="14" fill="#B9FF4B" fillOpacity=".07" />
          <path d="M165 178 l20 -22 l24 12 l34 -34" fill="none" stroke="#B9FF4B" strokeOpacity=".5" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        </svg>
      </motion.span>
    </>
  );
}

function Control({ mode, setMode }: { mode: Mode; setMode: (m: Mode) => void }) {
  return (
    <>
      <h2>Агент предлагает.<br />Решаете вы.</h2>
      <p>Он находит проблему и готовит исправление. Что делать дальше, выбираете сами: подтвердить каждое действие или поручить рутину агенту.</p>
      <ul className={b.rules}>
        <li>
          <button type="button" data-on={mode === "ask"} onClick={() => setMode("ask")}>
            <UserCheck aria-hidden />
            <span><b>Решаете вы</b><small>Агент готовит исправление, а в Wildberries оно уходит только после вашего «да».</small></span>
          </button>
        </li>
        <li>
          <button type="button" data-on={mode === "auto"} onClick={() => setMode("auto")}>
            <Zap aria-hidden />
            <span><b>Решает агент</b><small>Задайте правило, например «цена не ниже 1 500 ₽». Рутину агент сделает сам и сообщит вам.</small></span>
          </button>
        </li>
        <li>
          <button type="button" data-on={mode === "undo"} onClick={() => setMode("undo")}>
            <Undo2 aria-hidden />
            <span><b>Любое действие можно вернуть</b><small>В любом режиме всё записано в журнал, а кнопка «Вернуть как было» всегда рядом.</small></span>
          </button>
        </li>
      </ul>
    </>
  );
}

/* Страница реально листается: слева за заголовком уже ждёт «Вы у руля», окно справа закреплено, панели уходят в него, оно чуть уменьшается и опускается к решению. */
export function Hero() {
  const narrow = useNarrow();
  const calm = useCalm();
  const flat = narrow || calm;
  const bRef = useRef<HTMLDivElement>(null);
  // Панели уходят в окно по мере приближения заголовка к своему месту и фиксируются, когда он дошёл.
  const { scrollYProgress: arrive } = useScroll({ target: bRef, offset: ["start 92%", "start 20%"] });
  const [mode, setMode] = useState<Mode>("ask");
  const [moved, setMoved] = useState(false);
  const [touched, setTouched] = useState(false);
  useMotionValueEvent(arrive, "change", (v) => setMoved(v > 0.97));
  const pick = (m: Mode) => { setTouched(true); setMode(m); };
  // После остановки окно само по очереди показывает оба варианта, пока человек сам не выберет.
  useEffect(() => {
    if (!moved || touched || flat) return;
    const t = setInterval(() => setMode((m) => (m === "ask" ? "auto" : m === "auto" ? "undo" : "ask")), 7000);
    return () => clearInterval(t);
  }, [moved, touched, flat]);

  // К моменту, когда заголовок встал на место, панели полностью закрыты, а окно уменьшено и больше не меняется.
  // Панели не сдвигаются, а «уходят под окно»: их выступающая часть срезается к краю окна и больше не появляется.
  const cut = useTransform(arrive, [0.05, 1], [0, 1]);
  const clip1 = useTransform(cut, (v) => `inset(${(v * 31).toFixed(2)}% 0% 0% ${(v * 21).toFixed(2)}% round 44px)`);
  const clip2 = useTransform(cut, (v) => `inset(0% ${(v * 20).toFixed(2)}% ${(v * 30).toFixed(2)}% 0% round 44px)`);
  const zoom = useTransform(arrive, [0, 1], [1, 0.92]);

  const intro = (
    <div className={b.heroText}>
      <h1>Второй<br />пилот<br />вашего<br />магазина</h1>
      <p>Помощник продавца Wildberries. Следит за ценами, рекламой, остатками и отзывами и вносит изменения после вашего «да».</p>
      <div className={b.heroActs}>
        <Link className={b.cta} href="/login?mode=register">
          <span className={b.ctaIc}><Tick size={20} stroke={3.4} color="#03452A" /></span>
          <span className={b.ctaTx}>Подключить бесплатно</span>
          <ArrowRight className={b.ctaAr} size={20} strokeWidth={2.4} aria-hidden />
        </Link>
        <Link href="/demo/agent" style={{ display: "inline-flex", alignItems: "center", minHeight: 44, padding: "0 12px", textDecoration: "underline", textUnderlineOffset: 4 }}>Посмотреть демо</Link>
      </div>
    </div>
  );

  return (
    <section className={b.flow} data-flat={flat} id="top">
      <div className={b.hero}>
        <div className={b.heroGrid}>
          <div className={b.flowLeft}>
            <div className={b.flowA}>{intro}</div>
            {(
              <div ref={bRef} className={b.flowB}>
                <div className={b.flowBIn}><div className={b.control}><Control mode={mode} setMode={pick} /></div></div>
              </div>
            )}
          </div>

          <div className={b.flowRight}>
            <div className={b.heroStage}>
              <Panels
                style1={flat ? undefined : { clipPath: clip1 }}
                style2={flat ? undefined : { clipPath: clip2 }}
              />
              <motion.div className={b.zoomer} style={flat ? undefined : { scale: zoom }}>
                <Demo focus={flat ? null : moved ? mode : null} />
              </motion.div>
            </div>
          </div>
        </div>
      </div>
      {flat && (
        <div className={b.controlFlat}>
          <Control mode={mode} setMode={pick} />
        </div>
      )}
    </section>
  );
}
