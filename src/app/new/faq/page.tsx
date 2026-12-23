import type { Metadata } from "next";
import { FaqPage } from "@/components/site/faq-page";

export const metadata: Metadata = {
  title: "KARTO — вопросы и ответы",
  description: "Подключение, безопасность, тарифы и возможности агента: ответы на частые вопросы.",
  robots: { index: false, follow: false },
};

export default function Page() {
  return <FaqPage />;
}
