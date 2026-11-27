import Link from "next/link";
import { ArrowLeft, LayoutGrid } from "lucide-react";

/** Одна и та же кнопка во всех инструментах: всегда ведёт в Мастерскую. */
export function BackToWorkshop({ className = "", compact }: { className?: string; /** Только значок и короткая подпись: для узких боковых панелей. */ compact?: boolean }) {
  if (compact) {
    return (
      <Link href="/studio/workshop" aria-label="Вернуться в мастерскую" title="Вернуться в мастерскую" className={`flex w-[68px] flex-col items-center gap-1 rounded-2xl py-2 text-[#33433A] outline-none transition-colors hover:bg-black/[0.05] focus-visible:ring-2 focus-visible:ring-[#579400] ${className}`}>
        <LayoutGrid className="h-[20px] w-[20px]" strokeWidth={1.9} />
        <span className="text-[10.5px] font-semibold leading-none">Мастерская</span>
      </Link>
    );
  }
  return (
    <Link
      href="/studio/workshop"
      className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-full border border-[rgba(1,20,8,0.18)] bg-white px-4 text-[13.5px] font-semibold text-[#011408] outline-none transition-colors hover:border-[#011408] focus-visible:ring-2 focus-visible:ring-[#579400] ${className}`}
    >
      <ArrowLeft className="h-4 w-4" />
      <span className="hidden sm:inline">Вернуться в мастерскую</span>
      <span className="sm:hidden">Мастерская</span>
    </Link>
  );
}
