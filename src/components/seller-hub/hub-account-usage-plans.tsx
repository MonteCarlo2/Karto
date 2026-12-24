"use client";

import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ArrowLeft, Check, Minus, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { requestAccountSection } from "./hub-account-open";
import { resolveBuyIntent, trialUnavailableMessage, type BuyIntent } from "@/lib/seller-hub/tariffs/buy-intent";
import { type BillingView, type Interval, TRIAL_PRICE_RUB } from "@/lib/seller-hub/tariffs/checkout";
import { BRAND_LOGO_TRIES, PLAN_ORDER, PLANS, type PlanId, type TariffPlan } from "@/lib/seller-hub/tariffs/plans";
import { formatInt, HubButton, hubSans, hubSerif } from "./hub-ui";
import { Checkout, type Choice } from "./hub-account-checkout";
import { FRAME } from "./hub-account-pay-ui";
import { plural } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/** Окно «Планы»: три тарифа колонками, из тех же чисел, по которым действуют лимиты. */

type Feature = { pre?: string; value: string; label: string; off?: boolean };

const features = (p: TariffPlan): Feature[] => {
  const replies = plural(p.replies, "ответ на отзывы", "ответа на отзывы", "ответов на отзывы");
  return [
    { value: `до ${formatInt(p.products)}`, label: "товаров у агента" },
    p.agentPerDay != null ? { value: formatInt(p.agentPerDay), label: "сообщений агенту в день" } : { value: formatInt(p.agentPerMonth ?? 0), label: "сообщений агенту в месяц" },
    { pre: "планы агента", value: p.planProducts != null ? `по ${p.planProducts}` : "по всем", label: "товарам" },
    { value: formatInt(p.replies), label: `${replies} в месяц` },
    p.creditsPerMonth != null ? { value: formatInt(p.creditsPerMonth), label: "кредитов на фото и видео в месяц" } : { value: formatInt(p.creditsOnce ?? 0), label: "кредитов на фото и видео разово" },
    { value: formatInt(p.seoPerMonth), label: `${plural(p.seoPerMonth, "SEO-описание", "SEO-описания", "SEO-описаний")} в месяц` },
    p.brandPerMonth != null
      ? { value: String(p.brandPerMonth), label: `${plural(p.brandPerMonth, "создание", "создания", "созданий")} бренда в месяц: названия и логотип, ${BRAND_LOGO_TRIES} попытки` }
      : { value: "", label: "Создание бренда", off: true },
    p.buttonChangesPerMonth != null ? { value: String(p.buttonChangesPerMonth), label: "правок цен и рекламы в месяц" } : { pre: "правки цен и рекламы", value: "без лимита", label: "" },
  ];
};

/** Сколько процентов дешевле за год: наибольшая выгода среди платных. */
const YEAR_OFF = Math.max(...PLAN_ORDER.filter((id) => PLANS[id].priceRub).map((id) => Math.floor((1 - PLANS[id].yearMonthRub / PLANS[id].priceRub) * 100)));

function Term({ value, onChange }: { value: Interval; onChange: (v: Interval) => void }) {
  const still = useReducedMotion();
  return (
    <div role="group" aria-label="Срок оплаты" className="inline-flex rounded-full p-1" style={{ backgroundColor: SKIN.panel, boxShadow: `inset 0 0 0 1px ${SKIN.line}` }}>
      {(["month", "year"] as const).map((id) => {
        const on = value === id;
        return (
          <button key={id} type="button" aria-pressed={on} onClick={() => onChange(id)} className={`relative flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold ${RING}`} style={{ color: on ? SKIN.ink : SKIN.muted }}>
            {on ? <motion.span layoutId="plans-term" aria-hidden className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgba(1,20,8,0.10),0_4px_10px_-4px_rgba(1,20,8,0.18)]" transition={still ? { duration: 0 } : { type: "spring", duration: 0.35, bounce: 0.15 }} /> : null}
            <span className="relative">{id === "month" ? "По месяцам" : "За год"}</span>
            {id === "year" ? (
              <span className="relative rounded-full px-1.5 py-px text-[11.5px] font-bold tabular-nums" style={{ backgroundColor: SKIN.fill.top }}>
                до −{YEAR_OFF}%
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/** Цена прокручивается при смене срока. */
function Price({ rub }: { rub: number }) {
  const still = useReducedMotion();
  const text = `${formatInt(rub)} ₽`;
  return (
    <span className="relative block h-[48px] overflow-hidden">
      <AnimatePresence mode="popLayout" initial={false}>
        <motion.span key={text} className="block text-[40px] leading-[48px] tracking-[-0.02em] tabular-nums" style={hubSerif} initial={still ? false : { y: 22, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={still ? { opacity: 0 } : { y: -22, opacity: 0 }} transition={{ type: "spring", duration: 0.3, bounce: 0 }}>
          {text}
        </motion.span>
      </AnimatePresence>
    </span>
  );
}

const Pill = ({ text }: { text: string }) => (
  <span className="flex h-10 items-center justify-center rounded-full text-[13.5px] font-semibold" style={{ backgroundColor: SKIN.panel, color: SKIN.muted }}>
    {text}
  </span>
);

export function PlansDialog({ current, billing, demo, onClose, intent }: { current: PlanId; billing: BillingView | null; demo: boolean; onClose: () => void; intent?: BuyIntent | null }) {
  const [interval, setInterval] = useState<Interval>(intent?.endsWith("year") ? "year" : "month");
  const [choice, setChoice] = useState<Choice | null>(() => resolveBuyIntent(intent, billing));
  const trialNote = trialUnavailableMessage(billing);
  const open = Boolean(billing?.ready);
  const sub = billing?.subscription;
  const paying = sub?.state === "paid" || sub?.state === "grace";
  /** Тот же тариф с тем же сроком, который уже продлевается сам: покупать нечего. */
  const same = (id: PlanId) => paying && sub?.plan === id && sub.interval === interval && sub.autoRenew;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
  }, []);

  const action = (id: PlanId) => {
    if (id === "start") return <Pill text={current === "start" ? "Вы здесь" : "Без оплаты"} />;
    if (!open) return <Pill text={current === id ? "Вы здесь" : "Скоро"} />;
    if (same(id)) return <Pill text="Подключён" />;
    const buy = () => setChoice({ plan: id, interval });
    if (id === "plus" && interval === "month" && billing?.trial.available) {
      return (
        <>
          <HubButton className="w-full" onClick={() => setChoice({ trial: true })}>
            Попробовать за {TRIAL_PRICE_RUB} ₽
          </HubButton>
          <button type="button" onClick={buy} className={`mx-auto mt-1 flex h-9 items-center rounded-[8px] px-2 text-[13px] font-medium underline decoration-[rgba(1,20,8,0.22)] underline-offset-4 hover:decoration-current ${RING}`} style={{ color: SKIN.muted }}>
            Купить без пробы
          </button>
        </>
      );
    }
    return (
      <HubButton className="w-full" variant={id === "plus" ? "primary" : "secondary"} onClick={buy}>
        {paying && sub?.plan === id ? "Продлить" : id === "plus" && intent === "trial" ? "Подключить без пробы" : "Выбрать"}
      </HubButton>
    );
  };

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      onClick={(e) => e.target === ref.current && ref.current.close()}
      aria-labelledby="plans-title"
      // Список планов открывается окном, а оплата разворачивается на всю страницу.
      className={choice ? "m-0 h-dvh max-h-none w-screen max-w-none overflow-y-auto border-0 p-0" : "m-auto max-h-[calc(100dvh-24px)] w-[min(900px,calc(100vw-24px))] overflow-y-auto rounded-[22px] border-2 p-0 shadow-[0_30px_80px_-30px_rgba(1,20,8,0.45)] backdrop:bg-[rgba(1,20,8,0.35)] backdrop:backdrop-blur-[3px]"}
      style={{ ...hubSans, borderColor: FRAME, backgroundColor: SKIN.surface, color: SKIN.ink }}
    >
      {/* Шапка оплаты по ширине совпадает с содержимым: стрелка над левым краем, крестик над правым. */}
      {choice ? (
        <div className="mx-auto flex w-full max-w-[592px] items-center gap-2 px-4 pb-2 pt-3 sm:px-6 sm:pt-5 lg:max-w-[1040px]">
          <button type="button" onClick={() => setChoice(null)} aria-label="Назад к планам" className={`-ml-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[#F5F7F6] ${RING}`}>
            <ArrowLeft className="h-5 w-5" strokeWidth={1.8} aria-hidden />
          </button>
          <h2 id="plans-title" className="min-w-0 flex-1 text-[20px] font-semibold leading-7 tracking-[-0.02em] sm:text-[24px]">
            Оформление подписки
          </h2>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Закрыть" className={`-mr-3 flex h-11 w-11 shrink-0 items-center justify-center rounded-full hover:bg-[#F5F7F6] ${RING}`}>
            <X className="h-5 w-5" strokeWidth={1.7} aria-hidden />
          </button>
        </div>
      ) : (
        <div className="flex items-center gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
          <h2 id="plans-title" className="text-[30px] leading-9 tracking-[-0.02em]" style={hubSerif}>
            Планы
          </h2>
          <span className="ml-auto" />
          <span className="hidden sm:block">{open ? <Term value={interval} onChange={setInterval} /> : null}</span>
          <button type="button" onClick={() => ref.current?.close()} aria-label="Закрыть" className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full hover:bg-[#F5F7F6] ${RING}`}>
            <X className="h-5 w-5" strokeWidth={1.7} aria-hidden />
          </button>
        </div>
      )}

      {choice ? (
        <Checkout choice={choice} paying={paying} switching={Boolean(paying && !("trial" in choice) && choice.plan !== sub?.plan)} demo={demo} onClose={() => ref.current?.close()} />
      ) : (
        <>
          {open ? (
            <div className="flex justify-center px-4 pt-3 sm:hidden">
              <Term value={interval} onChange={setInterval} />
            </div>
          ) : null}
          {trialNote && (intent === "trial" || billing?.trial.reason === "no_cabinet") ? (
            <div role="status" className="mx-4 mt-4 rounded-xl border border-[#d9e3d5] bg-[#f3f8ed] px-4 py-3 text-[13px] sm:mx-6">
              <p>{trialNote}</p>
              {billing?.ready && billing.trial.reason === "no_cabinet" ? (
                <button type="button" className="mt-1 font-semibold underline underline-offset-2" onClick={() => {
                  ref.current?.close();
                  requestAccountSection("connect");
                }}>Подключить кабинет</button>
              ) : null}
            </div>
          ) : null}
          <ul className="hub-fade-in grid gap-3 p-4 sm:grid-cols-3 sm:p-6 sm:pt-5">
            {PLAN_ORDER.map((id) => {
              const p = PLANS[id];
              const main = id === "plus";
              const year = interval === "year" && p.priceRub > 0;
              return (
                <li key={id} aria-label={`Тариф «${p.name}»`} className={`relative flex min-w-0 flex-col rounded-[18px] p-4 ${main ? "max-sm:order-first" : ""}`} style={main ? { background: `linear-gradient(180deg, ${SKIN.fill.top}, #FFFFFF 58%)`, boxShadow: `inset 0 0 0 1.5px ${SKIN.accent}, 0 18px 36px -26px rgba(87,148,0,0.65)` } : { boxShadow: `inset 0 0 0 1px ${SKIN.line}` }}>
                  <div className="flex min-h-[24px] items-center justify-between gap-2">
                    <h3 className="text-[17px] font-semibold tracking-[-0.015em]">{p.name}</h3>
                    {id === current ? (
                      <span className="rounded-full bg-white px-2.5 py-0.5 text-[12px] font-semibold" style={{ boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }}>
                        Ваш тариф
                      </span>
                    ) : null}
                  </div>
                  <div className="mt-2">
                    <Price rub={year ? p.yearMonthRub : p.priceRub} />
                  </div>
                  <p className="min-h-[36px] text-[12.5px] leading-[18px] tabular-nums" style={{ color: SKIN.muted }}>
                    {!p.priceRub ? (
                      "бесплатно, без карты"
                    ) : year ? (
                      <>
                        в месяц, {formatInt(p.yearMonthRub * 12)} ₽ за год
                        <span className="block font-semibold" style={{ color: "#2F6B0C" }}>
                          выгода {formatInt((p.priceRub - p.yearMonthRub) * 12)} ₽
                        </span>
                      </>
                    ) : (
                      "в месяц"
                    )}
                  </p>
                  <div className="mt-3 sm:min-h-[80px]">{action(id)}</div>
                  <ul className="mt-2 space-y-2 border-t pt-3" style={{ borderColor: main ? "rgba(1,20,8,0.1)" : SKIN.line }}>
                    {features(p).map((f) => (
                      <li key={f.label} className="flex items-start gap-2 text-[13px] leading-[18px]" style={{ color: f.off ? SKIN.faint : SKIN.muted }}>
                        <span aria-hidden className="mt-px flex h-4 w-4 shrink-0 items-center justify-center rounded-full" style={{ backgroundColor: f.off ? SKIN.panel : SKIN.fill.top, color: f.off ? SKIN.faint : SKIN.ink }}>
                          {f.off ? <Minus className="h-2.5 w-2.5" strokeWidth={3} /> : <Check className="h-2.5 w-2.5" strokeWidth={3.5} />}
                        </span>
                        <span className="min-w-0">
                          {f.pre ? `${f.pre} ` : null}
                          {f.value ? (
                            <b className="font-semibold tabular-nums" style={{ color: SKIN.ink }}>
                              {f.value}{" "}
                            </b>
                          ) : null}
                          {f.off ? <span className="sr-only">Не входит: </span> : null}
                          {f.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                </li>
              );
            })}
          </ul>
          {open ? null : (
            <p className="px-4 pb-4 text-center text-[13px] sm:px-6" style={{ color: SKIN.muted }}>
              Сменить тариф можно будет, когда откроется оплата.
            </p>
          )}
        </>
      )}
    </dialog>
  );
}
