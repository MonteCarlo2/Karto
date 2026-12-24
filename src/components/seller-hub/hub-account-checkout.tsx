"use client";

import { ArrowRight, Bell, Check, CreditCard, Image as ImageIcon, Lock, type LucideIcon, MessageSquareReply, Package, PenLine, Sparkles, Zap } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { addDays, addPeriod, chargeRub, type Interval, TRIAL_DAYS, TRIAL_PLAN, TRIAL_PRICE_RUB } from "@/lib/seller-hub/tariffs/checkout";
import { PLANS } from "@/lib/seller-hub/tariffs/plans";
import { formatInt, HubButton, hubSerif } from "./hub-ui";
import { startCheckout } from "./hub-account-billing-data";
import type { BuyRequest } from "@/lib/seller-hub/tariffs/buy-intent";
import { FRAME, PayLogos } from "./hub-account-pay-ui";
import { ResultBody } from "./hub-account-result";
import { dayMonth, plural } from "./hub-account-usage-hero";
import { RING, SKIN } from "./hub-account-usage-skin";

/**
 * Страница перед оплатой: слева что человек получает и когда спишутся деньги, справа крупная сумма,
 * согласие и одна кнопка. Способ оплаты и данные карты вводятся только на странице ЮKassa.
 */

export type Choice = BuyRequest;

/** Сумма не разрывается по строкам. */
const money = (n: number) => `${formatInt(n)} ₽`.replace(/ /g, " ");

type Step = { icon: LucideIcon; when: string; text: string };
type Gain = { icon: LucideIcon; title: string; sub: string; figure: number; unit: string };

/** Когда спишутся деньги: по строке на событие, в одну колонку со списком выше. */
function Charges({ steps }: { steps: Step[] }) {
  return (
    <section aria-label="Когда спишутся деньги" className="mt-3 border-t pt-7" style={{ borderColor: SKIN.line }}>
      <h3 className="text-[20px] font-semibold tracking-[-0.018em]">Когда спишутся деньги</h3>
      <ol className="mt-4 space-y-4">
        {steps.map(({ icon: Icon, when, text }) => (
          <li key={when} className="flex items-start gap-4">
            <span aria-hidden className="flex w-9 shrink-0 justify-center pt-0.5">
              <Icon className="h-6 w-6" strokeWidth={1.5} />
            </span>
            <p className="min-w-0 text-[14px] leading-[20px] [text-wrap:pretty]">
              <span className="block text-[15.5px] font-semibold">{when}</span>
              <span style={{ color: SKIN.muted }}>{text}</span>
            </p>
          </li>
        ))}
      </ol>
    </section>
  );
}

const Row = ({ name, value, good }: { name: string; value: string; good?: boolean }) => (
  <div className="flex items-baseline justify-between gap-4 text-[14.5px] tabular-nums">
    <dt style={{ color: SKIN.muted }}>{name}</dt>
    <dd className="shrink-0 font-medium" style={good ? { color: "#3C7A12" } : undefined}>
      {value}
    </dd>
  </div>
);

export function Checkout({ choice, paying, switching, demo, onClose }: { choice: Choice; paying: boolean; switching: boolean; demo: boolean; onClose: () => void }) {
  const [autoRenew, setAutoRenew] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);
  const [now] = useState(() => Date.now());

  const trial = "trial" in choice;
  const plan = trial ? PLANS.plus : PLANS[choice.plan];
  const interval: Interval = trial ? "month" : choice.interval;
  const sum = chargeRub(trial ? "plus" : choice.plan, interval);
  const today = trial ? TRIAL_PRICE_RUB : sum;
  const every = interval === "year" ? "в год" : "в месяц";
  const date = (ms: number) => dayMonth(new Date(ms).toISOString());
  const nextDate = date(trial ? addDays(now, TRIAL_DAYS) : addPeriod(now, interval));
  // У уже оплаченного тарифа дата сдвигается на остаток, поэтому её не называем.
  const nextWhen = paying && !trial ? "Дальше" : `С ${nextDate}`;

  // У пробы свой запас, меньше месячного: показываем ровно то, что включится.
  const gives = trial ? TRIAL_PLAN : plan;
  const per = trial ? `Всё это на ${TRIAL_DAYS} дней пробы` : "Каждый месяц, пока действует тариф";
  const agent = gives.agentPerMonth ?? 0;
  const credits = gives.creditsPerMonth ?? 0;
  const gains: Gain[] = [
    { icon: Sparkles, title: "Агент подскажет, что делать", sub: "Смотрит продажи, остатки и рекламу вашего магазина и отвечает на вопросы", figure: agent, unit: plural(agent, "сообщение", "сообщения", "сообщений") },
    { icon: MessageSquareReply, title: "Ответы на отзывы без вас", sub: "Новые отзывы на Wildberries получают ответ сами", figure: gives.replies, unit: plural(gives.replies, "ответ", "ответа", "ответов") },
    { icon: ImageIcon, title: "Фото и видео для карточек", sub: "Снимки товара и короткие ролики без фотостудии", figure: credits, unit: plural(credits, "кредит", "кредита", "кредитов") },
    { icon: PenLine, title: "Описания для поиска", sub: "Текст карточки со словами, по которым ищут покупатели", figure: gives.seoPerMonth, unit: plural(gives.seoPerMonth, "описание", "описания", "описаний") },
    { icon: Package, title: "Товары под присмотром", sub: "Агент замечает, где кончается остаток и падают продажи", figure: gives.products, unit: plural(gives.products, "товар", "товара", "товаров") },
  ];
  // Сколько экономит год по сравнению с двенадцатью помесячными оплатами.
  const saved = interval === "year" ? plan.priceRub * 12 - sum : 0;

  const steps: Step[] = [
    {
      icon: Zap,
      when: "Сегодня",
      text: switching ? `Спишется ${money(today)}. Остаток прошлого тарифа добавим днями.` : `Спишется ${money(today)}, доступ откроется сразу.`,
    },
  ];
  if (trial && autoRenew) {
    steps.push({ icon: Bell, when: "За два дня до конца", text: "Напомним письмом и в Telegram. За подключённый Telegram и первый ответ на отзыв добавим по дню пробы." });
  }
  if (autoRenew) {
    steps.push({
      icon: CreditCard,
      when: paying && !trial ? "Дальше" : nextDate,
      text: `Продление ${money(sum)} ${every}, пока не отмените.`,
    });
  }

  const pay = async () => {
    if (demo) {
      setShown(true);
      return;
    }
    setBusy(true);
    setError(null);
    const request: BuyRequest = trial ? { trial: true } : { plan: choice.plan, interval };
    const failed = await startCheckout(request, autoRenew);
    if (failed) {
      setError(failed);
      setBusy(false);
    }
  };

  if (shown) {
    return (
      <div className="mx-auto w-full max-w-[460px] pt-8">
        <ResultBody
          kind="success"
          demo
          rows={[
            ["Тариф", trial ? "Проба «Плюса»" : plan.name],
            ["Оплачено", money(today)],
            ...(autoRenew ? [[paying && !trial ? "Дальше" : "Следующее списание", paying && !trial ? money(sum) : nextDate] as [string, string]] : []),
          ]}
          onDone={onClose}
        />
      </div>
    );
  }

  return (
    <div className="hub-fade-in mx-auto grid w-full max-w-[1040px] items-start gap-x-14 gap-y-8 px-4 pb-10 pt-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,408px)] lg:pt-8">
      <div className="min-w-0 max-lg:order-last max-lg:mx-auto max-lg:w-full max-lg:max-w-[560px]">
        <h3 className="text-[34px] leading-10 tracking-[-0.028em] [text-wrap:balance]" style={hubSerif}>
          Что вы получите
        </h3>
        <p className="mt-1 text-[15px]" style={{ color: SKIN.muted }}>
          {per}
        </p>
        <ul className="mt-5">
          {gains.map(({ icon: Icon, title, sub, figure, unit }) => (
            <li key={title} className="flex items-center gap-4 border-t py-4 first:border-t-0" style={{ borderColor: SKIN.line }}>
              <span aria-hidden className="flex w-9 shrink-0 justify-center">
                <Icon className="h-7 w-7" strokeWidth={1.4} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-[16.5px] font-semibold leading-[22px] tracking-[-0.012em]">{title}</span>
                <span className="mt-0.5 block text-[13.5px] leading-[19px] [text-wrap:pretty]" style={{ color: SKIN.muted }}>
                  {sub}
                </span>
              </span>
              <span className="w-[84px] shrink-0 text-right">
                <span className="block text-[24px] font-semibold leading-7 tracking-[-0.025em] tabular-nums">{formatInt(figure)}</span>
                <span className="block text-[12px] leading-4" style={{ color: SKIN.muted }}>
                  {unit}
                </span>
              </span>
            </li>
          ))}
        </ul>
        <Charges steps={steps} />
      </div>

      <div className="min-w-0 max-lg:mx-auto max-lg:w-full max-lg:max-w-[460px] lg:sticky lg:top-2">
        <section aria-label="Ваш заказ" className="rounded-[26px] bg-white p-6 sm:p-7" style={{ boxShadow: `inset 0 0 0 1.5px ${FRAME}, 0 28px 56px -36px rgba(1,20,8,0.4)` }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-[32px] leading-10 tracking-[-0.025em]" style={hubSerif}>
              KARTO {plan.name}
            </h3>
            <span className="rounded-full px-3 py-1 text-[12.5px] font-semibold" style={{ backgroundColor: SKIN.accentSoft }}>
              {trial ? `Проба ${TRIAL_DAYS} дней` : interval === "year" ? "На год" : "На месяц"}
            </span>
          </div>
          <dl className="mt-4 space-y-2.5 border-t pt-4" style={{ borderColor: SKIN.line }}>
            <Row name={trial ? `Проба на ${TRIAL_DAYS} дней` : interval === "year" ? "Подписка на год" : "Подписка на месяц"} value={money(today)} />
            {autoRenew ? <Row name={`${nextWhen}, ${every}`} value={money(sum)} /> : null}
            {saved > 0 ? <Row name="Выгода против помесячной оплаты" value={money(saved)} good /> : null}
          </dl>
          <dl className="mt-5 rounded-[18px] px-5 py-4" style={{ backgroundColor: SKIN.panel }}>
            <dt className="text-[14px] font-semibold" style={{ color: SKIN.muted }}>
              К оплате сегодня
            </dt>
            <dd className="mt-0.5 whitespace-nowrap text-[58px] leading-[62px] tracking-[-0.035em] tabular-nums" style={hubSerif}>
              {money(today)}
            </dd>
          </dl>

          <label className="-mx-2 mt-4 flex cursor-pointer items-start gap-3 rounded-[12px] p-2 text-[13px] leading-[18px]" style={{ color: SKIN.muted }}>
            <span className="relative mt-px h-[22px] w-[22px] shrink-0">
              <input type="checkbox" checked={autoRenew} disabled={busy} onChange={(e) => setAutoRenew(e.target.checked)} className={`peer h-[22px] w-[22px] cursor-pointer appearance-none rounded-[7px] bg-white shadow-[inset_0_0_0_1.5px_#8B958E] transition-[background-color,box-shadow] checked:bg-[#0D120F] checked:shadow-none ${RING}`} />
              <Check aria-hidden className="pointer-events-none absolute left-1 top-1 h-3.5 w-3.5 text-white opacity-0 transition-opacity peer-checked:opacity-100" strokeWidth={3.5} />
            </span>
            <span>
              <strong className="block font-semibold" style={{ color: SKIN.ink }}>Автопродление</strong>
              {autoRenew ? `Будем списывать ${money(sum)} ${every} с того же способа оплаты, пока вы не отключите продление.` : "Оплата за один период. Следующего списания не будет."}
            </span>
          </label>

          <HubButton className="mt-3 w-full !h-[58px] !text-[16px]" onClick={() => void pay()} disabled={busy}>
            <Lock aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
            <span className="min-w-0 leading-tight">
              {busy ? "Открываем ЮKassa…" : `Оплатить ${money(today)}`}
              {autoRenew && !busy ? <span className="block text-[12px]">и включить автопродление</span> : null}
            </span>
            <ArrowRight aria-hidden className="h-[18px] w-[18px] shrink-0" strokeWidth={2.2} />
          </HubButton>
          <p className="mt-2 text-center text-[12px] leading-4" style={{ color: SKIN.muted }}>
            Нажимая кнопку, вы принимаете <Link href="/terms" target="_blank" className="underline underline-offset-2">оферту</Link>.
          </p>
          {error ? (
            <p role="alert" className="mt-2.5 text-center text-[13.5px] font-medium">
              {error}
            </p>
          ) : null}
          <p className="mt-3 text-center text-[12.5px] leading-[18px] [text-wrap:balance]" style={{ color: SKIN.muted }}>
            Способ оплаты выберете на защищённой странице ЮKassa
          </p>
          <PayLogos boxed className="mt-3" />
        </section>
        <p className="mt-4 px-2 text-center text-[12.5px] leading-[18px] [text-wrap:balance]" style={{ color: SKIN.muted }}>
          Отменить можно в любой момент в разделе «Использование и оплата».{" "}
          <Link href="/payments-policy" target="_blank" className="underline underline-offset-2">
            Возвраты
          </Link>
        </p>
        {demo ? (
          <p className="mt-2 text-center text-[12px]" style={{ color: SKIN.faint }}>
            Пробный показ, деньги не спишутся
          </p>
        ) : null}
      </div>
    </div>
  );
}
