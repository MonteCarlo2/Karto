"use client";

import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { Camera } from "lucide-react";
import { useRouter, useSearchParams } from "next/navigation";
import { AgentShell } from "@/components/agent/agent-shell";
import { AvatarSheet } from "@/components/profile/account/avatar-sheet";
import { BrandSection } from "@/components/profile/account/brand-section";
import { PlanSection, ProfileSection } from "@/components/profile/account/profile-section";
import { LeaveSection, SecuritySection } from "@/components/profile/account/security-section";
import { RING, SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import { hubSans, hubSerif } from "@/components/seller-hub/hub-ui";
import { useNotification } from "@/components/ui/notification";
import { acknowledgeProfileUpdate } from "@/hooks/use-profile-update-badge";
import type { SubscriptionState } from "@/lib/subscription";
import { createBrowserClient } from "@/lib/supabase/client";
import { WELCOME_PERKS_NOTICE_STORAGE_KEY, WELCOME_PERKS_NOTICE_TOAST_SHOWN_KEY } from "@/lib/welcome-perks/constants";

/** Название тарифа для шапки и раздела «Тариф». */
async function fetchPlanName(): Promise<string | null> {
  try {
    const { data } = await createBrowserClient().auth.getSession();
    if (!data.session) return null;
    const res = await fetch("/api/seller-hub/billing", { headers: { Authorization: `Bearer ${data.session.access_token}` } });
    const state = (await res.json())?.billing?.subscription;
    if (!state) return null;
    const names: Record<string, string> = { start: "Старт", plus: "Плюс", pro: "Про" };
    return state.state === "trial" ? "Проба «Плюса»" : state.state === "free" || state.state === "ended" ? "Старт" : (names[state.plan] ?? null);
  } catch {
    return null;
  }
}

async function fetchSubscription(): Promise<{ subscription: SubscriptionState | null; notice: string | null }> {
  const empty = { subscription: null, notice: null };
  try {
    const { data } = await createBrowserClient().auth.getSession();
    if (!data.session) return empty;
    const res = await fetch("/api/subscription", { headers: { Authorization: `Bearer ${data.session.access_token}` } });
    if (!res.ok) return empty;
    const body = await res.json();
    const perks = body.welcomePerks as { message?: string | null; eligible?: boolean } | undefined;
    return { subscription: body.subscription ?? null, notice: perks?.eligible === false && typeof perks.message === "string" ? perks.message : null };
  } catch {
    return empty;
  }
}

function Account() {
  const router = useRouter();
  const params = useSearchParams();
  const { showNotification, NotificationComponent } = useNotification();
  const [user, setUser] = useState<User | null>(null);
  const [subscription, setSubscription] = useState<SubscriptionState | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [plan, setPlan] = useState<string | null>(null);
  const [photo, setPhoto] = useState(false);
  const paid = params.get("payment") === "success";
  const brandUpdated = params.get("brandUpdated") === "1";
  // Старые ссылки вида ?tab=security ведут к нужному разделу той же страницы.
  const wanted = brandUpdated ? "brand" : params.get("tab");
  const notify = useCallback((message: string, kind: "success" | "error") => showNotification(message, kind), [showNotification]);

  useEffect(() => {
    let off = false;
    void (async () => {
      const supabase = createBrowserClient();
      const { data } = await supabase.auth.getSession();
      if (!data.session) {
        router.push("/login");
        return;
      }
      const fresh = (await supabase.auth.getUser()).data.user;
      if (!off) setUser(fresh ?? data.session.user);
    })().catch(() => router.push("/login"));
    return () => {
      off = true;
    };
  }, [router]);

  useEffect(() => {
    if (!user?.id) return;
    acknowledgeProfileUpdate();
    let off = false;
    const stored = window.sessionStorage.getItem(WELCOME_PERKS_NOTICE_STORAGE_KEY);
    if (stored) {
      window.sessionStorage.removeItem(WELCOME_PERKS_NOTICE_STORAGE_KEY);
      window.sessionStorage.removeItem(WELCOME_PERKS_NOTICE_TOAST_SHOWN_KEY);
    }
    void fetchPlanName().then((next) => {
      if (!off) setPlan(next);
    });
    void fetchSubscription().then((data) => {
      if (off) return;
      setSubscription(data.subscription);
      setNotice(stored ?? data.notice);
    });
    return () => {
      off = true;
    };
  }, [user?.id]);

  // Возврат после оплаты разового пакета: подтверждаем платёж и несколько раз обновляем остатки.
  useEffect(() => {
    if (!user?.id || !paid) return;
    void (async () => {
      try {
        const { data } = await createBrowserClient().auth.getSession();
        if (!data.session) return;
        // Номер платежа берём из cookie: при возврате с ЮKassa она может не уйти с запросом.
        const found = document.cookie.match(/karto_pending_payment_id=([^;]+)/);
        const paymentId = found ? decodeURIComponent(found[1].trim()) : null;
        await fetch("/api/payment/confirm", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${data.session.access_token}` }, body: JSON.stringify(paymentId ? { payment_id: paymentId } : {}), credentials: "include" });
      } catch {
        /* платёж подтвердит уведомление от ЮKassa */
      }
    })();
    let attempts = 0;
    const timer = window.setInterval(() => {
      attempts += 1;
      void fetchSubscription().then((data) => setSubscription(data.subscription));
      if (attempts >= 12) {
        window.clearInterval(timer);
        window.history.replaceState(null, "", "/profile");
      }
    }, 2000);
    return () => window.clearInterval(timer);
  }, [user?.id, paid]);

  useEffect(() => {
    if (!user?.id || !wanted) return;
    const timer = window.setTimeout(() => document.getElementById(wanted)?.scrollIntoView({ block: "start" }), 350);
    return () => window.clearTimeout(timer);
  }, [user?.id, wanted]);

  const told = useRef(false);
  useEffect(() => {
    if (!brandUpdated || told.current) return;
    told.current = true;
    notify("Изменено", "success");
    window.history.replaceState(null, "", "/profile");
  }, [brandUpdated, notify]);

  const name: string = user?.user_metadata?.name || user?.user_metadata?.full_name || user?.email?.split("@")[0] || "Пользователь";

  const avatar: string | undefined = user?.user_metadata?.avatar_url || undefined;

  return (
    <AgentShell>
      {NotificationComponent}
      {photo ? (
        <AvatarSheet
          current={avatar ?? null}
          onClose={() => setPhoto(false)}
          onSaved={(next, message) => {
            setUser(next);
            notify(message, "success");
          }}
        />
      ) : null}
      <div className="min-h-0 flex-1 overflow-y-auto" style={{ ...hubSans, color: SKIN.ink }}>
        <div className="mx-auto w-full max-w-[960px] px-4 pb-16 pt-4 sm:px-8 lg:pt-10">
          <header className="flex flex-wrap items-center gap-x-5 gap-y-4 rounded-[26px] p-5 sm:p-7" style={{ background: `linear-gradient(120deg, ${SKIN.accentSoft} 0%, ${SKIN.panel} 55%)` }}>
            <button type="button" onClick={() => setPhoto(true)} disabled={!user} aria-label={avatar ? "Изменить фото" : "Добавить фото"} className={`group relative shrink-0 rounded-full transition-transform duration-150 active:scale-[0.96] ${RING}`}>
              <span aria-hidden className="flex h-20 w-20 items-center justify-center overflow-hidden rounded-full bg-white text-[34px]" style={{ ...hubSerif, boxShadow: `0 0 0 3px #fff, 0 0 0 4.5px ${SKIN.accent}` }}>
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={avatar} alt="" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
                ) : (
                  name.trim().charAt(0).toUpperCase()
                )}
              </span>
              <span aria-hidden className="absolute -bottom-1 -right-1 flex h-8 w-8 items-center justify-center rounded-full bg-white shadow-[0_0_0_1px_#D3DAD5,0_4px_10px_-4px_rgba(1,20,8,0.4)] group-hover:bg-[#F5F7F6]">
                <Camera className="h-4 w-4" strokeWidth={1.8} />
              </span>
            </button>
            <div className="min-w-0 flex-1 basis-[200px]">
              <h1 className="break-words text-[34px] leading-10 tracking-[-0.028em]" style={hubSerif}>
                {user ? name : "Аккаунт"}
              </h1>
              <p className="truncate text-[14.5px]" style={{ color: SKIN.muted }}>
                {user?.email ?? " "}
              </p>
            </div>
            {plan ? (
              <a href="#plan" className="inline-flex h-10 items-center gap-2 rounded-full bg-white px-4 text-[13.5px] font-semibold shadow-[inset_0_0_0_1px_#D3DAD5]">
                <span aria-hidden className="h-2 w-2 rounded-full" style={{ backgroundColor: SKIN.accent }} />
                Тариф «{plan.replace("Проба «Плюса»", "Плюс, проба")}»
              </a>
            ) : null}
          </header>

          {paid ? (
            <p role="status" className="mt-5 rounded-[14px] px-4 py-3 text-[14px]" style={{ backgroundColor: SKIN.accentSoft }}>
              Оплата прошла. Обновляем данные.
            </p>
          ) : null}
          {notice ? (
            <p className="mt-5 rounded-[14px] px-4 py-3 text-[14px] leading-5" style={{ backgroundColor: SKIN.panel }}>
              {notice}
            </p>
          ) : null}

          {!user ? (
            <p role="status" className="mt-8 animate-pulse text-[14px] motion-reduce:animate-none" style={{ color: SKIN.muted }}>
              Загружаем аккаунт
            </p>
          ) : (
            <div className="hub-fade-in mt-4 [&>section:first-child]:border-t-0">
              <ProfileSection user={user} name={name} onUser={setUser} notify={notify} />
              <PlanSection userId={user.id} plan={plan} subscription={subscription} onChanged={async () => setSubscription((await fetchSubscription()).subscription)} notify={notify} />
              <SecuritySection user={user} notify={notify} />
              <BrandSection userId={user.id} notify={notify} />
              <LeaveSection user={user} notify={notify} />
            </div>
          )}
        </div>
      </div>
    </AgentShell>
  );
}

export default function ProfilePage() {
  return (
    <Suspense fallback={null}>
      <Account />
    </Suspense>
  );
}
