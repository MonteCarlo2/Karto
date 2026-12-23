"use client";

import Link from "next/link";
import { ArrowDown, ArrowRight } from "lucide-react";
import { SiteHeader } from "./header";
import { SiteFooter } from "./home";
import { ToTop } from "./to-top";
import { WorkshopScene } from "./workshop-scenes";
import s from "./site.module.css";
import p from "./workshop-page.module.css";

const features = [
  { id: "flow", name: "Поток", title: "Карточка собирается шаг за шагом", description: "Начните с фотографии или названия. Поток поможет разобраться в товаре, подготовить описание и визуал, а затем перейти к цене.", src: "/site/workshop-real-flow.webp", alt: "Первый экран Потока с выбором способа начать", link: "/studio?intro=true", action: "Запустить Поток", kind: "flow" },
  { id: "creative", name: "Креатив", title: "Ваши идеи — в кадре", description: "Опишите сцену словами или добавьте фото. Создавайте отдельные изображения и видео для товара, рекламы и социальных сетей.", src: "/site/workshop-real-creative.webp", alt: "Экран Креатива с библиотекой работ и полем описания", link: "/studio/free", action: "Открыть Креатив", kind: "creative" },
  { id: "replies", name: "Автоответы", title: "Покупателям отвечают вовремя", description: "Подключите площадку, задайте правила и тон общения. KARTO поможет готовить и отправлять ответы на отзывы.", src: "/site/workshop-real-replies.webp", alt: "Экран выбора маркетплейса для автоответов", link: "/studio/auto-replies", action: "Настроить автоответы", kind: "replies" },
  { id: "unit", name: "Юнит-экономика", title: "Посчитайте товар до закупки", description: "Цена, комиссии, логистика и другие расходы складываются в расчёт прибыли для Ozon и Wildberries.", src: "/site/workshop-real-unit.webp", alt: "Калькулятор юнит-экономики KARTO", link: "/studio/unit-economics", action: "Открыть калькулятор", kind: "unit" },
  { id: "seo", name: "SEO-описания", title: "Найдите слова для карточки", description: "Добавьте название и детали товара, чтобы подготовить варианты названия, поисковые запросы и описание.", src: "/site/workshop-real-seo.webp", alt: "Экран создания SEO-описания KARTO", link: "/studio/descriptions", action: "Создать описание", kind: "seo" },
];

export function WorkshopPage() {
  return (
    <div className={s.root}>
      <SiteHeader />
      <header className={p.hero}>
        <div className={p.heroInner}>
          <div className={p.heroCopy}>
            <h1>Мастерская</h1>
            <p>От идеи товара до готовой карточки. Инструменты для фото, видео, текстов и ежедневной работы с покупателями.</p>
            <a href="#tools" className={p.down} aria-label="Посмотреть инструменты Мастерской"><ArrowDown size={20} aria-hidden /></a>
          </div>
          <div className={p.heroVisual} aria-hidden="true">
            <div className={p.heroArt}><img src="/site/workshop-palette.webp" alt="" /></div>
          </div>
        </div>
      </header>
      <main id="tools" className={p.content}>
        {features.map((tool) => (
          <section key={tool.id} id={tool.id} className={`${p.feature} ${p[tool.kind]}`}>
            <div className={p.featureCopy}>
              <span className={p.name}>{tool.name}</span>
              <h2>{tool.title}</h2>
              <p>{tool.description}</p>
              <Link href={tool.link}>{tool.action}<ArrowRight size={17} aria-hidden /></Link>
            </div>
            <div className={p.visual}>
              <WorkshopScene kind={tool.kind as "flow" | "creative" | "replies" | "unit" | "seo"} />
            </div>
          </section>
        ))}
        <section id="brand" className={p.brand}>
          <div><span className={p.name}>Создать бренд</span><h2>У товара появляется свой характер</h2></div>
          <div className={p.brandCopy}><p>Расскажите о вашей идее и подберите название и визуальный стиль для бренда.</p><Link href="/brand">Создать бренд<ArrowRight size={17} aria-hidden /></Link></div><div className={p.brandDemo}><WorkshopScene kind="brand" /></div>
        </section>
      </main>
      <div className={p.footer}><SiteFooter attached /></div>
      <ToTop />
    </div>
  );
}
