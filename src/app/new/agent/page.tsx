import type { Metadata } from "next";
import { AgentPage } from "@/components/site/agent-page";

export const metadata: Metadata = {
  title: "KARTO — что делает агент",
  description: "Цены, отзывы, реклама, склад, карточки и деньги: что агент берёт на себя шаг за шагом.",
  alternates: { canonical: "/new/agent" },
  robots: { index: true, follow: true },
};

export default function Page() {
  return <AgentPage />;
}
