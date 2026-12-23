"use client";

import { type FormEvent, useState } from "react";
import { ArrowRight, Check, Loader2, Lock } from "lucide-react";
import Link from "next/link";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import { AUTO_REPLY_PACKAGES } from "@/lib/auto-replies-pricing";
import { CREDIT_PACKAGES } from "@/lib/credits-pricing";
import { formatInt, HubButton, hubSerif } from "./hub-ui";
import { PayLogos, Sheet } from "./hub-account-pay-ui";
import { ResultBody } from "./hub-account-result";
import { RING, SKIN } from "./hub-account-usage-skin";

/**
 * Пополнить: разовый пакет кредитов или ответов на отзывы. Автосписаний здесь нет.
 * Оплата идёт той же дорогой, что и на сайте, а возвращаемся сюда же (?payment=pack).
 */

export type TopUpKind = "credits" | "auto_replies";

type Pack = { amount: number; priceRub: number; note: string };

const perOne = (rub: number, n: number) => (rub / n).toLocaleString("ru-RU", { maximumFractionDigits: 2 });

const PACKS: Record<TopUpKind, Pack[]> = {
  credits: CREDIT_PACKAGES.map((p) => ({ amount: p.credits, priceRub: p.priceRub, note: `около ${p.photosEquiv} фото 4K` })),
  auto_replies: AUTO_REPLY_PACKAGES.map((p) => ({ amount: p.replies, priceRub: p.priceRub, note: `${perOne(p.priceRub, p.replies)} ₽ за ответ` })),
};

const KIND: Record<TopUpKind, { tab: string; unit: string }> = {
  credits: { tab: "Кредиты", unit: "кредитов" },
  auto_replies: { tab: "Ответы на отзывы", unit: "ответов" },
};

type Promo = { code: string; finalRub: number; percent: number };

const NO_LINK = "Нет связи. Попробуйте ещё раз.";

export function TopUpSheet({ start, demo, onClose }: { start: TopUpKind; demo: boolean; onClose: () => void }) {
  const [kind, setKind] = useState<TopUpKind>(start);
  const [index, setIndex] = useState(1);
  const [promoOpen, setPromoOpen] = useState(false);
  const [code, setCode] = useState("");
  const [promo, setPromo] = useState<Promo | null>(null);
  const [checking, setChecking] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState(false);

  const pack = PACKS[kind][index]!;
  const price = promo?.finalRub ?? pack.priceRub;
  // Скидка считана для конкретного пакета: при смене выбора проверяем заново.
  const choose = (next: TopUpKind, i: number) => {
    setKind(next);
    setIndex(i);
    setPromo(null);
    setError(null);
  };

  const applyPromo = async (event: FormEvent) => {
    event.preventDefault();
    if (!code.trim() || checking) return;
    setChecking(true);
    setError(null);
    try {
      const res = await autoRepliesAuthorizedFetch("/api/payment/promo-preview", { method: "POST", body: JSON.stringify({ promoCode: code.trim(), paymentKind: kind, tariffIndex: index }), timeoutMs: 20_000 });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; finalRub?: number; discountPercent?: number; error?: string };
      if (data.success && typeof data.finalRub === "number") setPromo({ code: code.trim(), finalRub: data.finalRub, percent: data.discountPercent ?? 0 });
      else {
        setPromo(null);
        setError(data.error ?? "Такой промокод не подошёл.");
      }
    } catch {
      setError(NO_LINK);
    } finally {
      setChecking(false);
    }
  };

  const pay = async () => {
    setError(null);
    if (demo) {
      setShown(true);
      return;
    }
    setBusy(true);
    try {
      const res = await autoRepliesAuthorizedFetch("/api/payment/create", { method: "POST", body: JSON.stringify({ paymentKind: kind, tariffIndex: index, autoRenew: false, returnTo: "cabinet", ...(promo ? { promoCode: promo.code } : {}) }), timeoutMs: 30_000 });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; confirmation_url?: string; paymentId?: string; error?: string };
      if (data.confirmation_url) {
        if (data.paymentId) document.cookie = `karto_pending_payment_id=${encodeURIComponent(data.paymentId)}; path=/; max-age=600; SameSite=Lax`;
        window.location.assign(data.confirmation_url);
        return;
      }
      setError(data.error ?? "Не получилось начать оплату. Попробуйте ещё раз.");
    } catch {
      setError(NO_LINK);
    }
    setBusy(false);
  };

  if (shown) {
    return (
      <Sheet onClose={onClose} label="Оплата прошла" width={440}>
        <ResultBody kind="success" text="Пакет начислен." rows={[["Покупка", `${formatInt(pack.amount)} ${KIND[kind].unit}`], ["Оплачено", `${formatInt(price)} ₽`]]} demo onDone={onClose} />
      </Sheet>
    );
  }

  return (
    <Sheet onClose={onClose} label="Пополнить" width={480} locked={busy}>
      <div className="hub-fade-in p-5 sm:p-6">
        <h3 className="pr-10 text-[28px] leading-9 tracking-[-0.02em]" style={hubSerif}>
          Пополнить
        </h3>

        <div role="tablist" aria-label="Что пополнить" className="mt-4 grid grid-cols-2 gap-1 rounded-full p-1" style={{ backgroundColor: SKIN.panel }}>
          {(Object.keys(KIND) as TopUpKind[]).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={k === kind} disabled={busy} onClick={() => choose(k, 1)} className={`h-10 rounded-full text-[13.5px] font-semibold transition-[background-color,box-shadow] duration-150 ${RING}`} style={k === kind ? { backgroundColor: SKIN.surface, boxShadow: "0 1px 3px rgba(1,20,8,0.14)" } : { color: SKIN.muted }}>
              {KIND[k].tab}
            </button>
          ))}
        </div>

        <ul role="radiogroup" aria-label="Пакет" className="mt-3 max-h-[264px] space-y-1.5 overflow-y-auto pr-0.5">
          {PACKS[kind].map((p, i) => {
            const on = i === index;
            return (
              <li key={p.amount}>
                <button type="button" role="radio" aria-checked={on} disabled={busy} onClick={() => choose(kind, i)} className={`flex w-full items-center gap-3 rounded-[14px] px-3.5 py-2.5 text-left transition-[box-shadow,background-color] duration-150 ${RING}`} style={on ? { backgroundColor: SKIN.accentSoft, boxShadow: `inset 0 0 0 1.5px ${SKIN.ink}` } : { boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }}>
                  <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full" style={on ? { backgroundColor: SKIN.ink, color: "#fff" } : { boxShadow: `inset 0 0 0 1.5px ${SKIN.lineStrong}` }}>
                    {on ? <Check className="h-3 w-3" strokeWidth={3.5} /> : null}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[15px] font-semibold leading-5 tabular-nums">
                      {formatInt(p.amount)} {KIND[kind].unit}
                    </span>
                    <span className="block text-[12.5px] leading-4" style={{ color: SKIN.muted }}>
                      {p.note}
                    </span>
                  </span>
                  <span className="text-[15px] font-bold tabular-nums">{formatInt(p.priceRub)} ₽</span>
                </button>
              </li>
            );
          })}
        </ul>

        {promoOpen ? (
          <form onSubmit={applyPromo} className="mt-3 flex gap-2">
            <input autoFocus value={code} onChange={(e) => (setCode(e.target.value), setPromo(null))} aria-label="Промокод" placeholder="Промокод" className={`h-10 min-w-0 flex-1 rounded-full px-4 text-[14px] ${RING}`} style={{ boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }} />
            <HubButton type="submit" variant="secondary" disabled={!code.trim() || checking}>
              {checking ? "Проверяем…" : "Применить"}
            </HubButton>
          </form>
        ) : (
          <button type="button" onClick={() => setPromoOpen(true)} className={`mt-1.5 h-10 rounded-[8px] px-1 text-[13px] font-medium underline underline-offset-4 ${RING}`} style={{ color: SKIN.muted }}>
            Есть промокод
          </button>
        )}
        {promo ? (
          <p role="status" className="mt-2 text-[13px] font-semibold" style={{ color: SKIN.ink }}>
            Скидка {promo.percent}%: {formatInt(pack.priceRub)} ₽ → {formatInt(promo.finalRub)} ₽
          </p>
        ) : null}
        {error ? (
          <p role="alert" className="mt-2 text-[13.5px] font-medium" style={{ color: SKIN.empty }}>
            {error}
          </p>
        ) : null}

        <HubButton className="mt-3 w-full !h-[52px] !text-[16px]" onClick={() => void pay()} disabled={busy}>
          {busy ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Lock aria-hidden className="h-4 w-4" />}
          {busy ? "Открываем оплату…" : `Перейти к оплате ${formatInt(price)} ₽`}
          {busy ? null : <ArrowRight aria-hidden className="h-4 w-4" />}
        </HubButton>
        <p className="mt-2 text-center text-[12.5px] leading-[18px]" style={{ color: SKIN.muted }}>
          Разовый платёж без автосписаний, пакет действует 12 месяцев.{" "}
          <Link href="/payments-policy" target="_blank" className="underline underline-offset-2">
            Условия
          </Link>
        </p>
        <PayLogos className="mt-3" />
      </div>
    </Sheet>
  );
}
