"use client";

import { type ReactNode, useEffect, useState } from "react";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import type { BillingView } from "@/lib/seller-hub/tariffs/checkout";
import { PLANS } from "@/lib/seller-hub/tariffs/plans";
import type { CardInfo, PayMethod, TrialInfo, UsageReport } from "@/lib/seller-hub/tariffs/usage";
import { AgentSwitch } from "./hub-agents-ui";
import { formatInt, HubButton, hubSans, hubSerif } from "./hub-ui";
import type { BillingAction } from "./hub-account-billing-data";
import { dayMonth, FRAMED, FRAMED_STYLE, plural } from "./hub-account-usage-hero";
import { Help } from "./hub-account-usage-bits";
import { PlansDialog } from "./hub-account-usage-plans";
import { parseBuy, type BuyIntent } from "@/lib/seller-hub/tariffs/buy-intent";
import { ConfirmSheet, type MethodId, PayLogos, SavedCard } from "./hub-account-pay-ui";
import { RING, SKIN } from "./hub-account-usage-skin";
import type { AccountCtx } from "./hub-account";

/**
 * Правая колонка экрана расхода: карточка тарифа и под ней способ оплаты списком,
 * с автопродлением пакета ответов. Способ оплаты любой из тех, что сохраняет ЮKassa.
 * Покупку пакетов отсюда убрали по решению владельца (04.12.2026).
 */

const fmtDate = (iso?: string | null) => (iso ? dayMonth(iso) : "—");
const days = (n: number) => `${n} ${plural(n, "день", "дня", "дней")}`;

function describe(card: CardInfo): { id: MethodId; title: string; sub: string; mark?: string } {
  const method: PayMethod = card.method ?? "card";
  if (method === "sbp") return { id: "sbp", title: "СБП", sub: card.bank ?? "Привязан счёт в банке" };
  if (method === "sberpay") return { id: "sberpay", title: "SberPay", sub: "Списание через Сбер" };
  if (method === "tpay") return { id: "tpay", title: "T-Pay", sub: "Списание через Т-Банк" };
  if (method === "yoomoney") return { id: "yoomoney", title: "Кошелёк ЮMoney", sub: "Списание из кошелька" };
  if (method === "alfa") return { id: "alfa", title: "Alfa Pay", sub: "Списание через Альфа-Банк" };
  const b = (card.brand ?? "").toLowerCase();
  const mir = b === "mir" || b === "мир";
  const mark = mir ? "МИР" : b.includes("visa") ? "VISA" : b.includes("master") ? "Mastercard" : undefined;
  const name = mark === "МИР" ? "Карта МИР" : mark === "VISA" ? "Карта Visa" : mark ? "Карта Mastercard" : "Банковская карта";
  return { id: "card", mark: mir ? undefined : (mark ?? "Карта"), title: card.last4 ? `${name} ·· ${card.last4}` : name, sub: card.bank ?? "Сохранена для следующих списаний" };
}

function Quiet({ children, onClick, disabled, danger }: { children: ReactNode; onClick: () => void; disabled?: boolean; danger?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`inline-flex h-10 items-center rounded-[8px] px-1 text-[13px] font-medium underline decoration-[rgba(1,20,8,0.22)] underline-offset-4 hover:decoration-current disabled:opacity-50 ${RING}`} style={{ color: danger ? SKIN.empty : SKIN.muted }}>
      {children}
    </button>
  );
}

/** Сколько срока ещё впереди: дни и их доля. */
type Left = { days: number; share: number };

function Plate({ over, name, price, per, chip, left, help, children }: { over: string; name: string; price: string; per: string; chip: string; left?: Left | null; help: string[]; children: ReactNode }) {
  return (
    <section aria-label="Тариф" className={`relative min-w-0 p-5 ${FRAMED}`} style={{ ...hubSans, borderColor: FRAMED_STYLE.borderColor, backgroundColor: SKIN.surface }}>
      <div className="flex items-center justify-between gap-3">
        <p className="text-[13px] font-medium" style={{ color: SKIN.muted }}>
          {over}
        </p>
        <Help about={over} lines={help} />
      </div>
      <h2 className="mt-1 text-[60px] leading-[68px] tracking-[-0.025em]" style={{ ...hubSerif, color: SKIN.ink }}>
        {name}
      </h2>
      <p className="flex items-baseline gap-1" style={{ color: SKIN.muted }}>
        <span className="text-[15px] font-semibold leading-5 tabular-nums" style={{ color: SKIN.ink }}>
          {price}
        </span>
        <span className="text-[13px]">{per}</span>
      </p>
      <div className="mt-4 rounded-[14px] px-3.5 py-3" style={{ boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }}>
        <p className="flex items-center gap-2.5 text-[14.5px] font-semibold leading-5" style={{ color: SKIN.ink }}>
          <span aria-hidden className="h-2.5 w-2.5 shrink-0 rounded-[3px]" style={{ backgroundColor: SKIN.accent }} />
          {chip}
        </p>
        {left ? (
          <>
            <span aria-hidden className="mt-2.5 block h-2 overflow-hidden rounded-full" style={{ backgroundColor: SKIN.panel }}>
              <span className="block h-full rounded-full transition-[width] duration-700 ease-out" style={{ width: `${Math.round(left.share * 100)}%`, backgroundColor: SKIN.accent }} />
            </span>
            <p className="mt-1.5 text-[12px] leading-4 tabular-nums" style={{ color: SKIN.muted }}>
              {plural(left.days, "Остался", "Осталось", "Осталось")} {days(left.days)}
            </p>
          </>
        ) : null}
      </div>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function TrialPlate({ trial, onPlans, onCancel, onResume }: { trial: TrialInfo; onPlans: () => void; onCancel?: () => void; onResume: () => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <Plate over="Идёт проба" name="Плюс" price="1 ₽" per={`за ${days(trial.days)}`} chip={trial.cancelled ? `Отменена, действует до ${dayMonth(trial.endsOn)}` : `Действует до ${dayMonth(trial.endsOn)}`} left={{ days: trial.daysLeft, share: Math.min(1, trial.daysLeft / Math.max(1, trial.days)) }} help={trial.cancelled ? ["Деньги не спишутся.", "После пробы останетесь на бесплатном «Старте»."] : ["Напомним письмом и в Telegram за два дня и за сутки.", "Отменить можно в одно нажатие."]}>
      {trial.cancelled ? null : (
        <p className="mb-3 text-[13.5px] font-medium" style={{ color: SKIN.ink }}>
          Потом {formatInt(trial.nextPriceRub)} ₽ в месяц
        </p>
      )}
      <HubButton className="w-full" onClick={onPlans}>
        Посмотреть планы
      </HubButton>
      {trial.cancelled ? (
        <div className="mt-1 text-center">
          <Quiet onClick={onResume}>Включить автопродление</Quiet>
        </div>
      ) : null}
      {!trial.cancelled && onCancel ? (
        <div className="mt-1 text-center">
          <Quiet onClick={() => setAsking(true)}>Отменить пробу</Quiet>
        </div>
      ) : null}
      {asking && onCancel ? <ConfirmSheet title="Отменить пробу?" lines={[`«Плюс» будет работать до ${dayMonth(trial.endsOn)}.`, "Деньги не спишутся.", "Потом останетесь на бесплатном «Старте»."]} keep="Оставить пробу" act="Отменить пробу" onAct={onCancel} onClose={() => setAsking(false)} /> : null}
    </Plate>
  );
}

/** Что написать о сроке оплаченного тарифа и можно ли его отменить. */
function term(billing: BillingView | null, renewsOn: string): { chip: string; auto: boolean | null } {
  const sub = billing?.subscription;
  if (!sub?.periodEnd || sub.state === "free" || sub.state === "manual") return { chip: `Обновится ${dayMonth(renewsOn)}`, auto: null };
  if (sub.state === "ended") return { chip: `Тариф закончился ${dayMonth(sub.periodEnd)}`, auto: null };
  if (sub.state === "grace") return { chip: "Списание не прошло, повторим", auto: sub.autoRenew };
  return { chip: sub.autoRenew ? `Следующее списание ${dayMonth(sub.periodEnd)}` : `Оплачен до ${dayMonth(sub.periodEnd)}`, auto: sub.method ? sub.autoRenew : null };
}

/** «Отменить» с переспросом или «включить снова». */
function Renewal({ on, until, onAction }: { on: boolean; until: string | null; onAction: (a: BillingAction) => void }) {
  const [asking, setAsking] = useState(false);
  return (
    <div className="mt-1 flex items-center justify-center">
      {on ? <Quiet onClick={() => setAsking(true)}>Отменить автопродление</Quiet> : <Quiet onClick={() => onAction("resume")}>Включить автопродление</Quiet>}
      {asking ? <ConfirmSheet title="Отменить автопродление?" lines={[until ? `Тариф будет работать до ${dayMonth(until)}.` : "Оплаченный срок останется.", "Больше ничего не спишется.", "Включить снова можно здесь же."]} keep="Оставить" act="Отменить автопродление" onAct={() => onAction("cancel")} onClose={() => setAsking(false)} /> : null}
    </div>
  );
}

/** Остаток оплаченного срока: показываем только там, где срок настоящий. */
function paidLeft(billing: BillingView | null, nowMs: number): Left | null {
  const sub = billing?.subscription;
  if (!sub?.periodEnd || sub.state !== "paid") return null;
  const n = Math.max(1, Math.ceil((Date.parse(sub.periodEnd) - nowMs) / 86_400_000));
  return { days: n, share: Math.min(1, n / (sub.interval === "year" ? 365 : 31)) };
}

/** Карточка тарифа: название, цена, срок, посмотреть планы. */
export function HubAccountPlan({ report, billing, demo, onAction, onCancelTrial }: { report: UsageReport; billing: BillingView | null; demo: boolean; onAction: (a: BillingAction) => void; onCancelTrial?: () => void }) {
  const [plans, setPlans] = useState(false);
  const [intent, setIntent] = useState<BuyIntent | null>(null);
  // Ссылка с сайта (?buy=…): после входа сразу открываем нужный шаг оплаты и убираем параметр из адреса.
  useEffect(() => {
    const url = new URL(window.location.href);
    const want = parseBuy(url.searchParams.get("buy"));
    if (!want || !billing) return;
    url.searchParams.delete("buy");
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
    // Адрес читается один раз после загрузки данных, поэтому состояние выставляем здесь.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setIntent(want);
    setPlans(true);
  }, [billing]);
  const [openedAt] = useState(() => Date.now());
  const tariff = PLANS[report.plan];
  const start = report.plan === "start";
  const now = term(billing, report.renewsOn);
  const yearly = !start && billing?.subscription.interval === "year";
  return (
    <>
      {report.trial ? (
        <TrialPlate trial={report.trial} onPlans={() => setPlans(true)} onCancel={onCancelTrial} onResume={() => onAction("resume")} />
      ) : (
        <Plate over="Ваш тариф" name={tariff.name} price={tariff.priceRub ? `${formatInt(yearly ? tariff.yearMonthRub * 12 : tariff.priceRub)} ₽` : "0 ₽"} per={tariff.priceRub ? (yearly ? "в год" : "в месяц") : "без карты"} chip={start ? (billing?.subscription.state === "ended" ? now.chip : "Без срока") : now.chip} left={start ? null : paidLeft(billing, openedAt)} help={start ? ["Бесплатно и без срока.", "Сообщения агенту обновляются каждый день."] : ["Каждый месяц в тарифе:", `${formatInt(tariff.replies)} ответов на отзывы`, `${formatInt(tariff.creditsPerMonth ?? 0)} кредитов`]}>
          <HubButton className="w-full" variant={start ? "primary" : "secondary"} onClick={() => setPlans(true)}>
            Посмотреть планы
          </HubButton>
          {!start && now.auto != null ? <Renewal on={now.auto} until={billing?.subscription.periodEnd ?? null} onAction={onAction} /> : null}
        </Plate>
      )}
      {plans ? <PlansDialog current={report.plan} billing={billing} demo={demo} intent={intent} onClose={() => { setPlans(false); setIntent(null); }} /> : null}
    </>
  );
}

export function HubAccountPayment({ ctx, card: fast, reload, demo, billing, onAction }: { ctx: AccountCtx; card: CardInfo | null; reload: () => Promise<void>; demo?: (card: CardInfo) => void; billing: BillingView | null; onAction: (a: BillingAction) => void }) {
  const { sub, subReady, reloadSub } = ctx;
  const [busy, setBusy] = useState(false);
  const [confirmCard, setConfirmCard] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  const card: CardInfo | null = fast ?? (sub ? { hasSavedCard: Boolean(sub.autoReplyHasSavedCard), autoRenew: Boolean(sub.autoReplyAutoRenew), last4: sub.autoReplyCardLast4 ?? null, brand: sub.autoReplyCardBrand ?? null, nextRenewAt: sub.autoReplyNextRenewAt ?? null, monthlyPriceRub: sub.autoReplyMonthlyPriceRub ?? null } : null);

  const call = async (url: string, method: "PATCH" | "DELETE", body: unknown, okText: string, next: CardInfo) => {
    setMsg(null);
    if (demo) {
      demo(next);
      setConfirmCard(false);
      setMsg(okText);
      return;
    }
    setBusy(true);
    try {
      const res = await autoRepliesAuthorizedFetch(url, { method, ...(body ? { body: JSON.stringify(body) } : {}), timeoutMs: 20_000 });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string; message?: string };
      setMsg(data.success ? (data.message ?? okText) : (data.error ?? "Не получилось. Попробуйте ещё раз."));
      setConfirmCard(false);
      // Быстрый ответ о карте приходит вместе с расходом, полную подписку обновляем следом.
      await reload();
      void reloadSub();
    } catch {
      setMsg("Нет связи. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  const linked = Boolean(card?.hasSavedCard);
  // Способ, которым платят тариф, и способ пакета ответов хранятся отдельно: показываем тот, что есть.
  const method = billing?.subscription.method ?? null;
  const tariffCard: CardInfo | null = method ? { hasSavedCard: true, autoRenew: Boolean(billing?.subscription.autoRenew), last4: method.last4, brand: method.brand, bank: method.bank, nextRenewAt: null, monthlyPriceRub: null, method: method.type === "sbp" ? "sbp" : method.type === "sberbank" ? "sberpay" : method.type === "tinkoff_bank" ? "tpay" : method.type === "yoo_money" ? "yoomoney" : method.type === "alfa_pay" ? "alfa" : "card" } : null;
  const saved = tariffCard ? describe(tariffCard) : card && linked ? describe(card) : null;

  return (
    <aside aria-label="Оплата" className={`min-w-0 ${FRAMED}`} style={{ ...hubSans, ...FRAMED_STYLE }}>
      <div className="p-5">
        <h2 className="text-[17px] font-semibold leading-6 tracking-[-0.015em]" style={{ color: SKIN.ink }}>
          Способ оплаты
        </h2>
        {!card ? (
          <p role="status" className="mt-2 animate-pulse text-[13px] motion-reduce:animate-none" style={{ color: SKIN.muted }}>
            {subReady ? "Проверяем способ оплаты, это займёт чуть дольше" : "Проверяем способ оплаты"}
          </p>
        ) : null}

        {card && saved ? (
          <>
            <SavedCard id={saved.id} mark={saved.mark} title={saved.title} sub={saved.sub} />
            <div className="flex justify-end">
              <Quiet disabled={busy} onClick={() => setConfirmCard(true)}>
                {busy ? "Удаляем…" : "Удалить"}
              </Quiet>
            </div>
            {confirmCard ? (
              <ConfirmSheet
                title="Удалить способ оплаты?"
                lines={[saved.title, "Списаний с него больше не будет.", "Оплаченный срок останется."]}
                keep="Оставить"
                act="Удалить"
                onAct={() => {
                  if (tariffCard) onAction("forget");
                  else void call("/api/auto-replies/billing/saved-card", "DELETE", null, "Способ оплаты удалён.", { ...card, hasSavedCard: false, autoRenew: false, last4: null, brand: null, bank: null });
                }}
                onClose={() => setConfirmCard(false)}
              />
            ) : null}
          </>
        ) : null}

        {card && !saved ? (
          <p className="mt-2 text-[13px] leading-[18px]" style={{ color: SKIN.muted }}>
            Пока не привязан. Сохранится при первой оплате.
          </p>
        ) : null}
        {card ? <PayLogos className="mt-4" /> : null}
      </div>

      {card && (linked || card.autoRenew) ? (
        <div className="flex items-center justify-between gap-4 border-t px-5 py-4" style={{ borderColor: SKIN.line }}>
          <div className="min-w-0">
            <p className="text-[14px] font-semibold" style={{ color: SKIN.ink }}>
              Автопродление ответов
            </p>
            <p className="text-[12px] leading-4" style={{ color: SKIN.muted }}>
              {card.autoRenew ? `Спишем ${card.monthlyPriceRub ? `${formatInt(card.monthlyPriceRub)} ₽ ` : ""}${fmtDate(card.nextRenewAt)}` : "Пакет сам не продлится"}
            </p>
          </div>
          <AgentSwitch label="Продлевать пакет ответов автоматически" checked={card.autoRenew} disabled={busy || !linked} onChange={(v) => void call("/api/auto-replies/billing/auto-renew", "PATCH", { autoRenew: v }, v ? "Автопродление включено." : "Автопродление выключено.", { ...card, autoRenew: v })} />
        </div>
      ) : null}

      {msg ? (
        <p className="border-t px-5 py-3 text-[13px]" style={{ borderColor: SKIN.line, color: SKIN.muted }} role="status">
          {msg}
        </p>
      ) : null}
    </aside>
  );
}
