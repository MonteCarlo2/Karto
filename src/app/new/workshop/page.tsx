import type { Metadata } from "next";
import { WorkshopPage } from "@/components/site/workshop-page";

export const metadata: Metadata = {
  title: "Мастерская KARTO — инструменты для товаров и магазина",
  description: "Поток, Креатив, автоответы, юнит-экономика, описания и создание бренда в Мастерской KARTO.",
  alternates: { canonical: "/new/workshop" },
  robots: { index: true, follow: true },
};

export default function Page() {
  return <WorkshopPage />;
}
