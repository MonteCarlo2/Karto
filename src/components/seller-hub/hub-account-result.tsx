"use client";

import { motion, useReducedMotion } from "framer-motion";
import { Clock, X } from "lucide-react";
import type { BillingView } from "@/lib/seller-hub/tariffs/checkout";
import { PLANS } from "@/lib/seller-hub/tariffs/plans";
import { formatInt, HubButton, hubSerif } from "./hub-ui";
import type { PaymentReturn } from "./hub-account-billing-data";
import { Sheet } from "./hub-account-pay-ui";
import { dayMonth } from "./hub-account-usage-hero";
import { SKIN } from "./hub-account-usage-skin";

/** Чем кончилась оплата: проверяем, прошла, отменена или ещё идёт. Строки чека берём из того, что уже записано. */

export type ReceiptRow = [string, string];

const TITLE: Record<PaymentReturn["kind"], string> = {
  checking: "Проверяем оплату",
  success: "Оплата прошла",
  canceled: "Оплата отменена",
  trial_used: "Проба уже была",
  waiting: "Оплата ещё идёт",
};

function Badge({ kind }: { kind: PaymentReturn["kind"] }) {
  const still = useReducedMotion();
  const ok = kind === "success";
  const bad = kind === "canceled" || kind === "trial_used";
  return (
    <span aria-hidden className="relative mx-auto flex h-[76px] w-[76px] items-center justify-center">
      {ok && !still ? <motion.span className="absolute inset-0 rounded-full" style={{ backgroundColor: SKIN.fill.bottom }} initial={{ scale: 0.6, opacity: 0.9 }} animate={{ scale: 1.7, opacity: 0 }} transition={{ duration: 0.9, ease: "easeOut", delay: 0.15 }} /> : null}
      {kind === "checking" ? <span className="absolute inset-0 animate-spin rounded-full motion-reduce:animate-none" style={{ border: `4px solid ${SKIN.line}`, borderTopColor: SKIN.accent }} /> : null}
      <motion.span className="relative flex h-full w-full items-center justify-center rounded-full" style={{ backgroundColor: ok ? SKIN.fill.top : bad ? SKIN.emptyWash : kind === "waiting" ? SKIN.lowWash : "transparent", color: bad ? SKIN.empty : kind === "waiting" ? SKIN.low : SKIN.ink }} initial={still ? false : { scale: 0.7, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", duration: 0.45, bounce: 0.3 }}>
        {ok ? (
          <svg viewBox="0 0 24 24" className="h-9 w-9" fill="none" stroke="currentColor" strokeWidth={2.6} strokeLinecap="round" strokeLinejoin="round">
            <motion.path d="M5 12.5l4.5 4.5L19 7.5" initial={still ? false : { pathLength: 0 }} animate={{ pathLength: 1 }} transition={{ duration: 0.45, ease: "easeOut", delay: 0.2 }} />
          </svg>
        ) : bad ? (
          <X className="h-8 w-8" strokeWidth={2.4} />
        ) : kind === "waiting" ? (
          <Clock className="h-8 w-8" strokeWidth={2} />
        ) : null}
      </motion.span>
    </span>
  );
}

export function ResultBody({ kind, text, rows, demo, onDone }: { kind: PaymentReturn["kind"]; text?: string; rows?: ReceiptRow[]; demo?: boolean; onDone: () => void }) {
  return (
    <div role="status" className="px-5 pb-5 pt-7 text-center sm:px-7">
      <Badge kind={kind} />
      <h3 className="mt-4 text-[28px] leading-9 tracking-[-0.02em]" style={hubSerif}>
        {TITLE[kind]}
      </h3>
      {text ? (
        <p className="mx-auto mt-1 max-w-[34ch] text-[14px] leading-5 [text-wrap:balance]" style={{ color: SKIN.muted }}>
          {text}
        </p>
      ) : null}
      {rows?.length ? (
        <dl className="mx-auto mt-5 max-w-[360px] border-t border-dashed text-left tabular-nums" style={{ borderColor: SKIN.lineStrong }}>
          {rows.map(([name, value]) => (
            <div key={name} className="flex items-baseline justify-between gap-4 border-b border-dashed py-2.5 text-[14px]" style={{ borderColor: SKIN.lineStrong }}>
              <dt style={{ color: SKIN.muted }}>{name}</dt>
              <dd className="text-right font-semibold">{value}</dd>
            </div>
          ))}
        </dl>
      ) : null}
      {demo ? (
        <p className="mt-3 text-[12.5px]" style={{ color: SKIN.faint }}>
          Пробный показ: деньги не списывались.
        </p>
      ) : null}
      {kind === "checking" ? null : (
        <HubButton className="mx-auto mt-5 w-full max-w-[360px] !h-11" onClick={onDone}>
          {kind === "success" ? "Отлично" : "Понятно"}
        </HubButton>
      )}
    </div>
  );
}

/** Что записано о только что оплаченном. */
function receipt(billing: BillingView | null, pack?: boolean): ReceiptRow[] {
  if (!billing) return [];
  if (pack) {
    const bought = billing.payments?.[0];
    return bought ? [["Покупка", bought.title], ["Оплачено", `${formatInt(bought.amountRub)} ₽`]] : [];
  }
  const sub = billing.subscription;
  const paid = billing.payments?.[0];
  const rows: ReceiptRow[] = [["Тариф", sub.state === "trial" ? `Проба «${PLANS[sub.plan].name}»` : PLANS[sub.plan].name]];
  if (paid) rows.push(["Оплачено", `${formatInt(paid.amountRub)} ₽`]);
  if (sub.periodEnd) rows.push([sub.autoRenew ? "Следующее списание" : "Действует до", dayMonth(sub.periodEnd)]);
  return rows;
}

/** Окно после возвращения со страницы оплаты. */
export function PaymentResult({ result, billing, onClose }: { result: PaymentReturn; billing: BillingView | null; onClose: () => void }) {
  return (
    <Sheet onClose={onClose} label={TITLE[result.kind]} width={440}>
      <ResultBody kind={result.kind} text={result.message} rows={result.kind === "success" ? receipt(billing, result.pack) : undefined} onDone={onClose} />
    </Sheet>
  );
}
