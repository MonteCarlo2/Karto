"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { ArrowUpRight, ChevronDown, UserRound, LogOut, Bot } from "lucide-react";
import type { User } from "@supabase/supabase-js";
import { createBrowserClient } from "@/lib/supabase/client";
import s from "./site.module.css";

const DROPS = {
  agent: [
    { name: "Переписка", note: "Задачи своими словами", href: "/new/agent#agent-chat" },
    { name: "Задачи", note: "Важное в одном месте", href: "/new/agent#agent-tasks" },
    { name: "Стратегии", note: "Планы и следующие шаги", href: "/new/agent#agent-strategy" },
    { name: "Реклама", note: "Кампании и расходы", href: "/new/agent#agent-ads" },
    { name: "Отзывы", note: "Общение с покупателями", href: "/new/agent#agent-reviews" },
    { name: "Склад и поставки", note: "Остатки и пополнение", href: "/new/agent#agent-stock" },
    { name: "Деньги", note: "Прибыль и аналитика", href: "/new/agent#agent-money" },
  ],
  shop: [
    { name: "Поток", note: "Карточка шаг за шагом", href: "/new/workshop#flow" },
    { name: "Креатив", note: "Изображения и видео", href: "/new/workshop#creative" },
    { name: "Автоответы", note: "Ответы покупателям", href: "/new/workshop#replies" },
    { name: "Юнит-экономика", note: "Расчёт прибыли товара", href: "/new/workshop#unit" },
    { name: "SEO-описания", note: "Тексты для карточек", href: "/new/workshop#seo" },
    { name: "Создать бренд", note: "Название и визуальный стиль", href: "/new/workshop#brand" },
  ],
};
export function SiteHeader() {
  const [stuck, setStuck] = useState(false);
  const [auth, setAuth] = useState<{ ready: boolean; user: User | null }>({ ready: false, user: null });
  const router = useRouter();
  const [drop, setDrop] = useState<"agent" | "shop" | null>(null);
  const [sheet, setSheet] = useState(false);
  const [co, setCo] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const [signOutError, setSignOutError] = useState("");
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const sentinel = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let active = true;
    try {
      const client = createBrowserClient();
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        if (active) setAuth({ ready: true, user: session?.user ?? null });
      });
      return () => { active = false; data.subscription.unsubscribe(); };
    } catch {
      queueMicrotask(() => { if (active) setAuth({ ready: true, user: null }); });
    }
  }, []);

  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver(([e]) => setStuck(!e.isIntersecting));
    io.observe(el);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    document.body.style.overflow = sheet ? "hidden" : "";
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setDrop(null);
        setCo(false);
        setSheet(false);
        setProfileOpen(false);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = "";
      window.removeEventListener("keydown", onKey);
    };
  }, [sheet]);

  const signOut = async () => {
    setSignOutError("");
    try {
      const { error } = await createBrowserClient().auth.signOut();
      if (error) throw error;
      setProfileOpen(false);
      setSheet(false);
      router.refresh();
    } catch { setSignOutError("Не удалось выйти. Попробуйте ещё раз."); }
  };

  const open = (key: "agent" | "shop") => {
    clearTimeout(timer.current);
    setDrop(key);
  };
  const closeSoon = () => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setDrop(null), 180);
  };


  const trigger = (key: "agent" | "shop", label: string) => (
    <div className={s.navGroup} onPointerEnter={(event) => { if (event.pointerType === "mouse") { setCo(false); open(key); } }} onPointerLeave={closeSoon}>
      <button type="button" aria-expanded={drop === key} onFocus={() => { setCo(false); open(key); }} onClick={() => { setDrop(null); router.push(key === "agent" ? "/new/agent" : "/new/workshop"); }}>
        {label}<ChevronDown size={14} className={s.chev} aria-hidden />
      </button>
      <div className={[s.drop, drop === key ? s.dropOn : ""].join(" ")} inert={drop !== key}>
        <div className={s.dropHeading}>{key === "agent" ? "Возможности агента" : "Инструменты мастерской"}</div>
        <ul>
          {DROPS[key].map((item) => (
            <li key={item.name}>
              <Link href={item.href} onClick={() => setDrop(null)}>
                <span className={s.dropName}>{item.name}</span>
                <span className={s.dropNote}>{item.note}</span>
              </Link>
            </li>
          ))}
        </ul>
        <Link className={s.dropAll} href={key === "agent" ? "/new/agent" : "/new/workshop"} onClick={() => setDrop(null)}>
          {key === "agent" ? "Всё об агенте" : "Вся мастерская"} <span aria-hidden="true">→</span>
        </Link>
        {key === "agent" && <Link className={s.dropAll} href="/demo/agent" onClick={() => setDrop(null)}>Посмотреть демо <span aria-hidden="true">→</span></Link>}
      </div>
    </div>
  );
  return (
    <>
      <div ref={sentinel} className={s.sentinel} aria-hidden />
      <header className={`${s.top} ${stuck ? s.stuck : ""} ${sheet ? s.opened : ""}`}>
        <div className={s.bar} onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) { setDrop(null); setCo(false); setProfileOpen(false); } }} onPointerLeave={closeSoon} onPointerEnter={() => clearTimeout(timer.current)}>
          <Link className={s.brand} href="/#top" aria-label="KARTO, на главную" onClick={() => setSheet(false)}>
            <img src="/karto-assets/karto-logo-primary.svg" alt="KARTO" width={145} height={44} />
          </Link>
          <nav className={s.menu} aria-label="Разделы сайта">
            {trigger("agent", "Агент")}
            {trigger("shop", "Мастерская")}
            <Link href="/new/pricing">Тарифы</Link>
            <div className={s.co} onPointerLeave={() => setCo(false)}>
              <button type="button" aria-expanded={co} onPointerEnter={(e) => { if (e.pointerType === "mouse") { setDrop(null); setCo(true); } }} onFocus={() => { setDrop(null); setCo(true); }} onClick={() => setCo((v) => !v)}>
                Компания<ChevronDown size={14} className={s.chev} aria-hidden />
              </button>
              <div className={`${s.coMenu} ${co ? s.coOn : ""}`} inert={!co}>
                <Link className={s.coFeatured} href="/new/about" onClick={() => setCo(false)}><b>О нас</b></Link>
                <Link href="/new/faq" onClick={() => setCo(false)}><b>Вопросы и ответы</b></Link>
              </div>
            </div>
          </nav>
          <div className={s.acts}>
            {auth.ready && (auth.user ? (
              <>
                <div className={s.profileWrap}>
                  <button type="button" className={s.profileLink} aria-expanded={profileOpen} aria-controls="site-profile-menu" onClick={() => setProfileOpen((value) => !value)}><UserRound size={18} aria-hidden="true" /><span>Профиль</span><ChevronDown size={14} aria-hidden="true" /></button>
                  <div id="site-profile-menu" className={s.profileMenu} hidden={!profileOpen}>
                    <Link href="/profile" onClick={() => setProfileOpen(false)}><UserRound size={17} aria-hidden />Перейти в профиль</Link>
                    <button type="button" onClick={() => void signOut()}><LogOut size={17} aria-hidden />Выйти</button>
                    {signOutError ? <p role="alert">{signOutError}</p> : null}
                  </div>
                </div>
                <Link className={s.agentButton} href="/studio/seller-hub?entry=agent"><span className={s.agentOrb} aria-hidden="true"><i /><i /></span><span>Открыть агента</span><ArrowUpRight size={16} aria-hidden="true" /></Link>
              </>
            ) : (
              <>
                <Link className={s.login} href="/login">Войти</Link>
                <Link className={`${s.btn} ${s.sm} ${s.signupButton}`} href="/login?mode=register">Подключить бесплатно <ArrowUpRight size={15} aria-hidden="true" /></Link>
              </>
            ))}
            <button
              type="button"
              className={s.burger}
              aria-label="Меню"
              aria-expanded={sheet}
              onClick={() => setSheet((v) => !v)}
            >
              <i />
              <i />
            </button>
          </div>


        </div>
      </header>
      <div className={`${s.sheet} ${sheet ? s.sheetOn : ""}`} inert={!sheet} onClick={(e) => (e.target as HTMLElement).closest("a") && setSheet(false)}>
        {[
          <Link key="a" href="/new/agent">Агент</Link>,
          <Link key="demo" href="/demo/agent">Посмотреть демо</Link>,
          <Link key="c" href="/new/workshop">Мастерская</Link>,
          <Link key="d" href="/new/pricing">Тарифы</Link>,
          <Link key="f" href="/new/about">О нас</Link>,
          <Link key="e" href="/new/faq">Вопросы и ответы</Link>,
          ...(auth.ready ? auth.user ? [
            <Link key="profile" href="/profile">Перейти в профиль</Link>,
            <button key="logout" type="button" className={s.sheetLogout} onClick={() => void signOut()}>Выйти</button>,
            ...(signOutError ? [<p key="logout-error" role="alert">{signOutError}</p>] : []),
            <Link key="agent" className={`${s.btn} ${s.lg} ${s.solo}`} href="/studio/seller-hub?entry=agent">Открыть агента</Link>,
          ] : [
            <Link key="login" href="/login">Войти</Link>,
            <Link key="register" className={`${s.btn} ${s.lg} ${s.solo}`} href="/login?mode=register">Подключить бесплатно</Link>,
          ] : []),
        ].map((node, i) => (
          <div key={i} style={{ transitionDelay: sheet ? `${Math.min(i * 55, 400)}ms` : "0ms" }}>{node}</div>
        ))}
      </div>
    </>
  );
}
