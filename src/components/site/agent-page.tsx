"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { SiteHeader } from "./header";
import { SiteFooter } from "./home";
import { AgentTour } from "./agent-tour";
import { ToTop } from "./to-top";
import t from "./agent-tour.module.css";
import s from "./site.module.css";

export function AgentPage() {
  return (
    <div className={s.root}>
      <SiteHeader />
      <header className={t.hero}>
        <div className={t.heroCopy}>
          <p className={t.heroProof}>Более 1 300 зарегистрированных пользователей KARTO</p>
          <h1><span>Помощник, который</span><br />работает сам<br /><span>и слушает вас</span></h1>
          <div className={t.heroAside}>
            <p>Агент следит за магазином на Wildberries, находит, что можно улучшить, и выполняет поручения. Вы можете подтверждать изменения или доверить агенту рутинные действия в рамках ваших правил.</p>
            <Link className={t.heroAction} href="/login?mode=register">Подключить агента <ArrowRight size={17} aria-hidden /></Link>
            <Link href="/demo/agent" style={{ display: "inline-flex", marginLeft: 18, marginTop: 12, textDecoration: "underline", textUnderlineOffset: 4 }}>Посмотреть демо</Link>
          </div>
        </div>
        <div className={t.heroArt} aria-hidden="true">
          <span /><span /><span /><span />
        </div>
        <a className={t.jump} href="#tour" aria-label="Посмотреть возможности агента"><ArrowDown size={20} aria-hidden /></a>
      </header>
      <section id="tour" className={t.tourSection} aria-label="Возможности агента">
        <AgentTour />
      </section>
      <section className={t.summary} aria-label="Как помогает агент">
        <article><h2>Видит важное</h2><p>Проверяет цены, рекламу и остатки, чтобы показать, что требует внимания.</p></article>
        <article><h2>Помогает действовать</h2><p>Объясняет находки, готовит решения и выполняет ваши поручения.</p></article>
        <article><h2>Работает по вашим правилам</h2><p>Вы выбираете, какие изменения подтверждать и какую рутину доверить агенту.</p></article>
      </section>
      <div className={t.agentFooter}><SiteFooter attached /></div>
      <ToTop />
    </div>
  );
}
