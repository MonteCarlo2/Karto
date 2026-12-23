"use client";

import { type FormEvent, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { CreditCard, Gauge, Layers, Mail, Pencil, RefreshCw, Trash2, UserRound } from "lucide-react";
import { useRouter } from "next/navigation";
import { requestAccountSection } from "@/components/seller-hub/hub-account-open";
import { ConfirmSheet, Sheet } from "@/components/seller-hub/hub-account-pay-ui";
import { HubButton, hubSerif } from "@/components/seller-hub/hub-ui";
import { SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import { setSellerHubActiveArea } from "@/lib/seller-hub/store";
import type { SubscriptionState } from "@/lib/subscription";
import { createBrowserClient } from "@/lib/supabase/client";
import { Action, Field, Row, Section, Tile } from "./parts";

/**
 * Разделы «Личные данные» и «Тариф». Старые пакеты показываем, только пока в них что-то осталось.
 * Автопродление пакета ответов должно отключаться и у тех, кому «Агент» не открыт, поэтому оно тоже здесь.
 */

/** Остатки разовых пакетов, купленных до тарифов. */
function oldPacks(sub: SubscriptionState | null): Array<[string, number]> {
  if (!sub) return [];
  const left = (limit: number, used: number, expired?: boolean) => (expired || limit <= 0 ? 0 : Math.max(0, limit - used));
  const packs: Array<[string, number]> = [
    ["Поток", left(sub.flowsLimit, sub.flowsUsed, sub.flowPackExpired || sub.servicesPeriodExpired)],
  ];
  return packs.filter(([, n]) => n > 0);
}

function NameSheet({ current, onClose, onSaved }: { current: string; onClose: () => void; onSaved: (user: User) => void }) {
  const [name, setName] = useState(current.slice(0, 16));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!name.trim() || busy) return;
    setBusy(true);
    try {
      const { data, error: failed } = await createBrowserClient().auth.updateUser({ data: { name: name.trim() } });
      if (failed || !data.user) {
        setError("Не получилось сохранить. Попробуйте ещё раз.");
        return;
      }
      onSaved(data.user);
      onClose();
    } catch {
      setError("Нет связи. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet onClose={onClose} label="Изменить имя">
      <form onSubmit={save} className="hub-fade-in space-y-4 p-6">
        <h3 className="pr-10 text-[26px] leading-8 tracking-[-0.02em]" style={hubSerif}>
          Изменить имя
        </h3>
        <Field label="Имя, до 16 знаков" autoFocus autoComplete="name" maxLength={16} value={name} onChange={(e) => setName(e.target.value)} />
        {error ? (
          <p role="alert" className="text-[13.5px] font-medium" style={{ color: SKIN.empty }}>
            {error}
          </p>
        ) : null}
        <HubButton type="submit" className="w-full !h-12 !text-[15px]" disabled={!name.trim() || busy}>
          {busy ? "Сохраняем…" : "Сохранить"}
        </HubButton>
      </form>
    </Sheet>
  );
}

export function ProfileSection({ user, name, onUser, notify }: { user: User; name: string; onUser: (user: User) => void; notify: (message: string, kind: "success" | "error") => void }) {
  const [editing, setEditing] = useState(false);
  return (
    <Section id="profile" title="Личные данные" sub="Как к вам обращаться и куда писать.">
      <Row tile={<Tile icon={UserRound} />} title={name} sub="Имя в KARTO">
        <Action icon={Pencil} onClick={() => setEditing(true)}>
          Изменить
        </Action>
      </Row>
      <Row tile={<Tile icon={Mail} />} title={user.email} sub="Почта для входа и писем" />
      {editing ? (
        <NameSheet
          current={name}
          onClose={() => setEditing(false)}
          onSaved={(next) => {
            onUser(next);
            notify("Имя изменено", "success");
          }}
        />
      ) : null}
    </Section>
  );
}

/** Автопродление разового пакета ответов: выключить, вернуть, удалить сохранённую карту. */
function PackRenewal({ sub, onChanged, notify }: { sub: SubscriptionState; onChanged: () => Promise<void>; notify: (message: string, kind: "success" | "error") => void }) {
  const [asking, setAsking] = useState<"off" | "card" | null>(null);
  const [busy, setBusy] = useState(false);
  const card = Boolean(sub.autoReplyHasSavedCard);
  const on = Boolean(sub.autoReplyAutoRenew);
  if (!card && !on) return null;

  const call = async (url: string, method: "PATCH" | "DELETE", body: object | null, done: string) => {
    setBusy(true);
    try {
      const res = await autoRepliesAuthorizedFetch(url, { method, ...(body ? { body: JSON.stringify(body) } : {}), timeoutMs: 20_000 });
      const data = (await res.json().catch(() => ({}))) as { success?: boolean; error?: string };
      notify(data.success ? done : (data.error ?? "Не получилось. Попробуйте ещё раз."), data.success ? "success" : "error");
      await onChanged();
    } catch {
      notify("Нет связи. Попробуйте ещё раз.", "error");
    } finally {
      setBusy(false);
    }
  };

  const price = sub.autoReplyMonthlyPriceRub;
  const next = sub.autoReplyNextRenewAt ? new Date(sub.autoReplyNextRenewAt).toLocaleDateString("ru-RU", { day: "numeric", month: "long" }) : "";
  return (
    <>
      <Row tile={<Tile icon={RefreshCw} />} title={on ? "Пакет ответов продлевается сам" : "Пакет ответов сам не продлится"} sub={on ? `Спишем${price ? ` ${price.toLocaleString("ru-RU")} ₽` : ""} ${next}`.trim() : "Списаний не будет"}>
        {on ? (
          <Action disabled={busy} onClick={() => setAsking("off")}>
            Отключить
          </Action>
        ) : card ? (
          <Action disabled={busy} onClick={() => void call("/api/auto-replies/billing/auto-renew", "PATCH", { autoRenew: true }, "Автопродление включено")}>
            Включить
          </Action>
        ) : null}
      </Row>
      {card ? (
        <Row tile={<Tile icon={CreditCard} />} title={sub.autoReplyCardLast4 ? `Карта •••• ${sub.autoReplyCardLast4}` : "Сохранённый способ оплаты"} sub="Для продления пакета ответов">
          <Action danger icon={Trash2} disabled={busy} onClick={() => setAsking("card")}>
            Удалить
          </Action>
        </Row>
      ) : null}
      {asking === "off" ? <ConfirmSheet title="Отключить автопродление?" lines={["Следующего списания не будет.", "Оставшиеся ответы сохранятся."]} keep="Оставить" act="Отключить" onAct={() => void call("/api/auto-replies/billing/auto-renew", "PATCH", { autoRenew: false }, "Автопродление выключено")} onClose={() => setAsking(null)} /> : null}
      {asking === "card" ? <ConfirmSheet title="Удалить способ оплаты?" lines={["Списаний с него больше не будет.", "Оставшиеся ответы сохранятся."]} keep="Оставить" act="Удалить" onAct={() => void call("/api/auto-replies/billing/saved-card", "DELETE", null, "Способ оплаты удалён")} onClose={() => setAsking(null)} /> : null}
    </>
  );
}

export function PlanSection({ userId, plan, subscription, onChanged, notify }: { userId: string; plan: string | null; subscription: SubscriptionState | null; onChanged: () => Promise<void>; notify: (message: string, kind: "success" | "error") => void }) {
  const router = useRouter();
  const packs = oldPacks(subscription);
  // Тарифа нет у тех, кому «Агент» не открыт: без пакетов и автопродления раздел им не нужен.
  if (!plan && packs.length === 0 && !subscription?.autoReplyHasSavedCard && !subscription?.autoReplyAutoRenew) return null;
  const openBilling = () => {
    requestAccountSection("billing");
    setSellerHubActiveArea(userId, "integration");
    router.push("/studio/seller-hub");
  };
  return (
    <Section id="plan" title="Тариф" sub="Расход, оплата и сохранённая карта.">
      {plan ? (
        <Row tile={<Tile icon={Gauge} />} title={`Тариф: ${plan}`} sub="Остатки, смена тарифа и отмена подписки">
          <HubButton variant="secondary" className="!h-11 min-w-[128px]" onClick={openBilling}>
            Управлять
          </HubButton>
        </Row>
      ) : null}
      {packs.map(([label, n]) => (
        <Row key={label} tile={<Tile icon={Layers} />} title={`${label}: осталось ${n}`} sub="Куплено до тарифов, можно использовать" />
      ))}
      {subscription ? <PackRenewal sub={subscription} onChanged={onChanged} notify={notify} /> : null}
    </Section>
  );
}
