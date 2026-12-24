import type { Metadata } from "next";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, AppWindow, FlaskConical, Layers3, PackageOpen } from "lucide-react";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/home";
import { AboutMark } from "@/components/site/about-mark";
import { SellerChart } from "@/components/site/seller-chart";
import { getRegistrationCount } from "@/lib/site-registration-count";
import site from "@/components/site/site.module.css";
import styles from "@/components/site/about.module.css";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "О компании KARTO",
  description: "История команды KARTO и наш взгляд на автоматизацию работы продавцов на маркетплейсах.",
  alternates: { canonical: "/new/about" },
  robots: { index: true, follow: true },
};

const principles = [
  { art: "signal", title: "Замечать важное", body: "Собирать сигналы из кабинета и объяснять, почему стоит обратить внимание на конкретный товар, кампанию или остаток." },
  { art: "workflow", title: "Помогать с рутиной", body: "Сокращать путь от фото до карточки, от отзыва до ответа, от найденной проблемы до понятного плана действий." },
  { art: "control", title: "Работать по вашим правилам", body: "Показывать, что агент собирается сделать, и оставлять продавцу возможность подтвердить важные изменения." },
];

export default async function AboutPage() {
  const registrations = await getRegistrationCount();
  return (
    <div className={site.root}>
      <SiteHeader />
      <div className={styles.about}>
        <section className={styles.hero} aria-labelledby="about-title">
          <div className={styles.heroStage}>
            <p className={styles.heroLabel}>О компании KARTO</p>
            <h1 id="about-title" className={styles.heroHeading}>
              <span>Больше времени</span>{" "}
              <span>на свой бизнес</span>
            </h1>

            <AboutMark />
          </div>
          <div className={styles.heroBand}>
            <p>Мы команда KARTO. Создаём инструменты для продавцов на маркетплейсах, чтобы они могли делегировать ежедневную рутину и заниматься развитием магазина.</p>
            <div className={styles.counter}>
              <strong data-source={registrations === null ? "fallback" : "supabase"}>
                {registrations === null ? "1 300+" : registrations.toLocaleString("ru-RU")}
              </strong>
              <span>зарегистрированных пользователей KARTO</span>
            </div>
          </div>
        </section>

        <section id="story" className={styles.story} aria-labelledby="story-title">
          <div className={styles.inner}>
            <div className={styles.storyIntro}>
              <h2 id="story-title">Наш путь</h2>
              <p>Всё началось с идеи сэкономить предпринимателю время. Сначала мы пробовали упростить создание сайтов, а затем взялись за повседневную работу продавца на маркетплейсе.</p>
            </div>
            <ol className={styles.storyGrid}>
              <li>
                <div className={styles.chapter}><time dateTime="2023">2023</time><AppWindow aria-hidden="true" /></div>
                <h3>Первый проект</h3>
                <p>Мы начали с конструктора сайтов для российской аудитории. Предприниматель описывал свой бизнес одним запросом, а платформа собирала первую версию сайта.</p>
              </li>
              <li>
                <div className={styles.chapter}><time dateTime="2024">2024</time><FlaskConical aria-hidden="true" /></div>
                <h3>Прототип KARTO</h3>
                <p>Мы начали собирать первый прототип KARTO и проверять, какие задачи продавцов на маркетплейсах можно упростить с помощью ИИ.</p>
              </li>
              <li>
                <div className={styles.chapter}><time dateTime="2025">2025</time><PackageOpen aria-hidden="true" /></div>
                <h3>Первый запуск KARTO</h3>
                <p>Впервые запустили KARTO для продавцов. В первой версии автоматизировали часть работы над карточкой товара, включая подготовку изображений и текстов.</p>
              </li>
              <li>
                <div className={styles.chapter}><time dateTime="2026">2026</time><Layers3 aria-hidden="true" /></div>
                <h3>Большое обновление</h3>
                <p>Мы почти с нуля пересобрали KARTO. В обновлённом продукте Мастерская помогает готовить карточки, а Агент следит за кабинетом Wildberries и предлагает следующие действия.</p>
              </li>
            </ol>
          </div>
        </section>

        <section className={styles.market} aria-labelledby="market-title">
          <div className={styles.inner}>
            <div className={styles.marketIntro}>
              <div>
                <p className={styles.label}>Почему маркетплейсы</p>
                <h2 id="market-title">Как меняется работа продавца</h2>
                <p>Покупатели оформляют больше онлайн-заказов, а новых магазинов на Wildberries в выборке Metric24 стало меньше. Для действующих продавцов особенно важно успевать обновлять карточки, следить за рекламой и отвечать покупателям.</p>
              </div>
              <aside className={styles.marketNote}>
                <span>Интернет-торговля · I полугодие 2026</span>
                <strong>4,51 млрд</strong>
                <p>онлайн-заказов в России</p>
                <span className={styles.growth}>+32% к I полугодию 2025 года</span>
                <a href="https://datainsight.ru/forecast2026">Исследование Data Insight <ArrowRight size={14} aria-hidden="true" /></a>
              </aside>
            </div>
            <SellerChart />
          </div>
        </section>

        <section className={styles.future} aria-labelledby="future-title">
          <div className={styles.inner}>
            <p className={styles.label}>Наше видение</p>
            <h2 id="future-title">Надёжный помощник для продавца</h2>
            <p className={styles.vision}>Автоматизация уже умеет создавать контент по запросу. Следующий шаг для нас — связать отдельные инструменты с ежедневной работой магазина. Мы хотим, чтобы продавец мог поручить KARTO повторяющиеся задачи и оставить себе время на ассортимент, покупателей и развитие команды.</p>
            <div className={styles.principles}>
              {principles.map(({ art, title, body }) => (
                <article key={art}>
                  <Image className={styles.principleArt} src={`/site/about-${art}.webp`} width={720} height={720} sizes="(max-width: 640px) 90vw, (max-width: 1000px) 30vw, 400px" alt="" />
                  <h3>{title}</h3>
                  <p>{body}</p>
                </article>
              ))}
            </div>
            <Link className={styles.cta} href="/new/agent">Посмотреть, как работает агент <ArrowRight size={17} aria-hidden="true" /></Link>
          </div>
        </section>
      </div>
      <SiteFooter attached />
    </div>
  );
}
