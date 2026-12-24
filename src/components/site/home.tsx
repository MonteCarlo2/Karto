"use client";
/* eslint-disable @next/next/no-img-element */

import Link from "next/link";
import { CookieSettingsButton } from "@/components/analytics/cookie-consent-banner";
import { Workshop } from "./workshop";
import { ToTop } from "./to-top";
import { SiteHeader } from "./header";
import { Hero } from "./hero";
import { Finale } from "./sections";
import { Price, Trust } from "./pricing";
import { Abilities } from "./abilities";
import { Problems } from "./problems";
import { Night } from "./night";
import { TelegramBand } from "./telegram";
import b from "./blocks.module.css";
import s from "./site.module.css";

const FOOTER: { title: string; links: [string, string][] }[] = [
  { title: "Агент", links: [["Как он работает", "/#how"], ["Telegram", "/#telegram"], ["Деньги и прибыль", "/new/agent#agent-money"]] },
  { title: "Мастерская", links: [["Фото и видео", "/new/workshop"], ["Тарифы", "/new/pricing"], ["Вопросы и ответы", "/new/faq"]] },
  { title: "Документы", links: [["Политика и условия", "/policy-and-terms"], ["Условия использования", "/terms"], ["Конфиденциальность", "/privacy"]] },
];

/** Низ страницы. На главной он вплотную продолжает финальный блок (attached), на остальных страницах стоит отдельной плашкой. */
export function SiteFooter({ attached = false }: { attached?: boolean }) {
  return (
    <footer className={`${b.footer} ${attached ? b.footerAttached : ""}`}>
      <div className={b.footTop}>
        <div className={b.footBrand}>
          <img src="/karto-assets/karto-logo-ondark.svg" alt="KARTO" width={150} height={45} />
          <p>Второй пилот вашего магазина на Wildberries: находит, где вы теряете деньги, и исправляет после вашего «да».</p>
        </div>
        {FOOTER.map((c) => (
          <nav key={c.title} aria-label={c.title}>
            <b>{c.title}</b>
            {c.links.map(([name, href]) => <Link key={name} href={href}>{name}</Link>)}
          </nav>
        ))}
      </div>
      <div className={b.footBottom}>
        <span>© {new Date().getFullYear()} KARTO</span>
        <CookieSettingsButton />
      </div>
    </footer>
  );
}

export function SiteHome() {
  return (
    <div className={s.root}>
      <SiteHeader />
      <Hero />
      <Problems />
      <Abilities />
      <Night />
      <TelegramBand />
      <Workshop />
      <Trust />
      <Price />
      <Finale />
      <SiteFooter attached />
      <ToTop />
    </div>
  );
}
