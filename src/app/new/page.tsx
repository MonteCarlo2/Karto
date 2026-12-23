import type { Metadata } from "next";
import { SiteHome } from "@/components/site/home";

// Черновик новой главной. В поиск не попадает, пока не заменит текущую.
export const metadata: Metadata = {
  title: "KARTO — второй пилот вашего магазина на Wildberries",
  description:
    "Агент смотрит кабинет Wildberries, находит, где уходят деньги, и исправляет после вашего согласия.",
  robots: { index: false, follow: false },
};

export default function NewHomePage() {
  return (
    <>
      <SiteHome />
    </>
  );
}
