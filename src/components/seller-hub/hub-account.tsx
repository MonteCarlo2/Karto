"use client";

import {jamMode} from "@/lib/seller-hub/jam";
import {JamStatus} from "./hub-jam";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { ExternalLink } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import type { SellerHubConnection } from "@/lib/seller-hub/types";
import { hub, HubButton, hubSans } from "./hub-ui";
import { HubAccountConnect } from "./hub-account-connect";
import { HubAccountUsage } from "./hub-account-usage";
import { ACCOUNT_OPEN_EVENT, takeAccountRequest } from "./hub-account-open";
import { HubAccountNotify } from "./hub-account-notify";
import { useSellerHubDemo } from "./demo-context";

/**
 * Настройки Seller Hub: разделы строкой сверху, под ней содержимое во всю ширину.
 * Подключения, использование и оплата, уведомления. Профиль и пароль живут в едином профиле KARTO, здесь только ссылка на него.
 */

export type AccountUser = { id: string; email: string; name: string };

/** Что отдаёт /api/subscription про автоответы (только нужные поля). */
export type AccountSub = {
  autoReplyBalance?: number;
  autoReplyWelcomeRemaining?: number;
  autoReplyPaidRemaining?: number;
  autoReplyPeriodEnd?: string;
  autoReplyPackExpired?: boolean;
  autoReplyAutoRenew?: boolean;
  autoReplyHasSavedCard?: boolean;
  autoReplyCardLast4?: string;
  autoReplyCardBrand?: string;
  autoReplyNextRenewAt?: string;
  autoReplyTariffIndex?: number;
  autoReplyMonthlyPriceRub?: number;
};

export type AccountCtx = {
  user: AccountUser | null;
  sub: AccountSub | null;
  credits: number | null;
  subReady: boolean;
  /** Последняя проверка пакетов и карты не удалась. */
  subFailed: boolean;
  reloadSub: () => Promise<void>;
};

export type AccountProps = {
  jamSnapshot?:import("@/lib/seller-hub/types").SellerCatalogSnapshot;
  connection: SellerHubConnection;
  wbTokenDraft: string;
  onWbTokenDraftChange: (value: string) => void;
  onPatch: (patch: Partial<SellerHubConnection>) => void;
  onVerify: (mode?: "connect" | "replace" | "recheck") => void;
  onSync: () => void;
  onDisconnect: () => void;
  verifying: boolean;
  syncing: boolean;
  error: string | null;
  notice: string | null;
  /** Этап подключения: проверка токена, загрузка каталога, готово, сбой. */
  phase: "idle" | "checking" | "loading" | "done" | "verified" | "error";
  /** Открыть товары после загрузки каталога. */
  onOpenCatalog: () => void;
};

type SectionId = "connect" | "billing" | "notify";

const SECTIONS: Array<{ id: SectionId; label: string }> = [
  { id: "connect", label: "Подключения" },
  { id: "billing", label: "Использование и оплата" },
  { id: "notify", label: "Уведомления" },
];

export function HubAccount(props: AccountProps) {
  const demo = useSellerHubDemo();
  const [section, setSection] = useState<SectionId>("connect");
  const [user, setUser] = useState<AccountUser | null>(null);
  const [sub, setSub] = useState<AccountSub | null>(null);
  const [credits, setCredits] = useState<number | null>(null);
  const [subReady, setSubReady] = useState(false);
  const [subFailed, setSubFailed] = useState(false);

  // Из меню профиля открывается сразу нужный раздел, и тогда, когда настройки уже открыты.
  useEffect(() => {
    if (demo) return;
    const open = () => {
      const wanted = takeAccountRequest();
      if (wanted) setSection(wanted);
    };
    open();
    window.addEventListener(ACCOUNT_OPEN_EVENT, open);
    return () => window.removeEventListener(ACCOUNT_OPEN_EVENT, open);
  }, [demo]);

  const still = useReducedMotion();
  // На узком экране выбранный раздел подтягиваем в видимую часть строки.
  const tabs = useRef<HTMLUListElement>(null);
  useEffect(() => {
    const list = tabs.current;
    const on = list?.querySelector<HTMLElement>('[aria-current="page"]');
    if (list && on) list.scrollTo({ left: on.offsetLeft - list.offsetLeft - (list.clientWidth - on.offsetWidth) / 2 });
  }, [section]);

  const reloadSub = useCallback(async () => {
    if (demo) return;
    try {
      const res = await autoRepliesAuthorizedFetch("/api/subscription", { method: "GET", timeoutMs: 20_000 });
      const data = (await res.json().catch(() => ({}))) as { subscription?: AccountSub | null; creditBalance?: number };
      setSubFailed(!res.ok);
      if (res.ok) {
        setSub(data.subscription ?? null);
        setCredits(typeof data.creditBalance === "number" ? data.creditBalance : null);
      }
    } catch {
      /* остаются прошлые значения */
      setSubFailed(true);
    } finally {
      setSubReady(true);
    }
  }, [demo]);

  useEffect(() => {
    if (demo) return;
    let off = false;
    void (async () => {
      try {
        const { data } = await createBrowserClient().auth.getUser();
        const u = data.user;
        if (!off && u) {
          const meta = (u.user_metadata ?? {}) as { name?: string; full_name?: string };
          setUser({ id: u.id, email: u.email ?? "", name: meta.name ?? meta.full_name ?? "" });
        }
      } catch {
        /* профиль не открылся: аккаунт покажет прочерки */
      }
    })();
    void reloadSub();
    return () => {
      off = true;
    };
  }, [reloadSub, demo]);

  const ctx: AccountCtx = { user, sub, credits, subReady, subFailed, reloadSub };

  return (
    <div className="min-w-0 space-y-6 pb-10">
      <nav aria-label="Разделы настроек" className="min-w-0">
        <ul ref={tabs} className="relative inline-flex max-w-full gap-1 overflow-x-auto rounded-full bg-[#F0F3F1] p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden" style={{ boxShadow: "inset 0 0 0 1px #E6EAE7" }}>
          {SECTIONS.map((s) => {
            const on = s.id === section;
            return (
              <li key={s.id} className="shrink-0">
                <button
                  type="button"
                  onClick={() => setSection(s.id)}
                  aria-current={on ? "page" : undefined}
                  className={`relative flex h-10 items-center whitespace-nowrap rounded-full px-4 text-[14.5px] font-semibold outline-none transition-colors duration-200 focus-visible:shadow-[inset_0_0_0_2px_#011408] ${on ? "text-[#011408]" : "text-[#5F6562] hover:text-[#011408]"}`}
                  style={hubSans}
                >
                  {on ? <motion.span layoutId="account-tab" aria-hidden className="absolute inset-0 rounded-full bg-white shadow-[0_1px_2px_rgba(1,20,8,0.10),0_6px_14px_-6px_rgba(1,20,8,0.20)]" transition={still ? { duration: 0 } : { type: "spring", duration: 0.4, bounce: 0.15 }} /> : null}
                  <span className="relative">{s.label}</span>
                </button>
              </li>
            );
          })}
        </ul>
      </nav>

      <div key={section} className="hub-fade-in min-w-0 max-w-[1240px] space-y-8">
        {section === "connect" ? <><JamStatus snapshot={props.jamSnapshot}/><HubAccountConnect {...props} /></> : null}
        {section === "billing" ? <HubAccountUsage ctx={ctx} /> : null}
        {section === "notify" ? <HubAccountNotify search={jamMode(props.jamSnapshot?.jam)==="active"} /> : null}
      </div>
    </div>
  );
}

function AccountSection({ ctx, connection }: { ctx: AccountCtx; connection: SellerHubConnection }) {
  const { user } = ctx;
  const signOut = async () => {
    try {
      await createBrowserClient().auth.signOut();
    } finally {
      window.location.href = "/new";
    }
  };
  return (
    <>
      <section className="flex flex-wrap items-center gap-5 rounded-[22px] border bg-white/60 p-5 sm:p-6" style={{ borderColor: "rgba(1,20,8,0.16)" }}>
        <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full text-[28px] font-extrabold" style={{ ...hubSans, backgroundColor: hub.ink, color: "#fff" }} aria-hidden>
          {(user?.name || user?.email || "?").trim().charAt(0).toUpperCase()}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-[22px] font-semibold leading-tight tracking-[-0.02em]" style={{ ...hubSans, color: hub.text }}>
            {user?.name || "Без имени"}
          </p>
          <p className="mt-0.5 truncate text-[15px]" style={{ ...hubSans, color: hub.textMuted }}>
            {user?.email || "—"}
          </p>
          <p className="mt-0.5 truncate text-[13.5px]" style={{ ...hubSans, color: hub.textSubtle }}>
            {connection.sellerName?.trim() ? `Магазин: ${connection.sellerName.trim()}` : "Магазин появится после подключения Wildberries"}
          </p>
        </div>
        <a href="/profile" className="inline-flex h-11 items-center gap-2 rounded-full border bg-white px-5 text-[14.5px] font-semibold transition-colors hover:bg-[rgba(1,20,8,0.04)]" style={{ ...hubSans, borderColor: "rgba(1,20,8,0.2)", color: hub.text }}>
          Открыть профиль
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </section>
      <Group title="Аккаунт" hint="Имя, пароль и удаление аккаунта общие для всей платформы KARTO и меняются в едином профиле.">
        <Row title="Выйти из аккаунта" hint="Вы выйдете на этом устройстве. Данные кабинета и настройки сохранятся.">
          <HubButton variant="secondary" size="sm" onClick={() => void signOut()}>
            Выйти
          </HubButton>
        </Row>
      </Group>
    </>
  );
}

/** Группа настроек: заголовок, короткое пояснение и рамка со строками. */
export function Group({ title, hint, children, action }: { title: string; hint?: string; children: ReactNode; action?: ReactNode }) {
  return (
    <section className="min-w-0">
      <div className="mb-3 flex flex-wrap items-end justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 className="text-[20px] font-semibold leading-7 tracking-[-0.02em]" style={{ ...hubSans, color: hub.text }}>
            {title}
          </h2>
          {hint ? (
            <p className="mt-0.5 max-w-[68ch] text-[14px] leading-[1.5]" style={{ ...hubSans, color: hub.textMuted }}>
              {hint}
            </p>
          ) : null}
        </div>
        {action}
      </div>
      <div className="divide-y rounded-[20px] border bg-white/60" style={{ borderColor: "rgba(1,20,8,0.16)" }}>
        {children}
      </div>
    </section>
  );
}

/** Строка настройки: название и пояснение слева, управление справа. */
export function Row({ title, hint, children, className = "" }: { title: string; hint?: ReactNode; children?: ReactNode; className?: string }) {
  return (
    <div className={`flex flex-wrap items-center justify-between gap-x-6 gap-y-3 px-5 py-4 ${className}`} style={{ borderColor: "rgba(1,20,8,0.1)" }}>
      <div className="min-w-0 flex-1 basis-[240px]">
        <p className="text-[15.5px] font-semibold leading-tight" style={{ ...hubSans, color: hub.text }}>
          {title}
        </p>
        {hint ? (
          <div className="mt-1 max-w-[62ch] text-[14px] leading-[1.5]" style={{ ...hubSans, color: hub.textMuted }}>
            {hint}
          </div>
        ) : null}
      </div>
      {children ? <div className="shrink-0">{children}</div> : null}
    </div>
  );
}
