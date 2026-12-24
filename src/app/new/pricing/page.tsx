import type { Metadata } from "next";
import { SiteHeader } from "@/components/site/header";
import { SiteFooter } from "@/components/site/home";
import { Price } from "@/components/site/pricing";
import { ToTop } from "@/components/site/to-top";
import styles from "@/components/site/site.module.css";

export const metadata: Metadata = {
  title: "Тарифы KARTO",
  description: "Тарифы агента KARTO, условия подписки и ответы на вопросы об оплате.",
  alternates: { canonical: "/new/pricing" },
  robots: { index: true, follow: true },
};

export default function PricingPage() {
  return (
    <div className={styles.root}>
      <SiteHeader />
      <Price standalone />
      <SiteFooter />
      <ToTop />
    </div>
  );
}
