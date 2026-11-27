"use client";

import { useEffect, useState, type ReactNode } from "react";
import { motion } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ArrowRight, Loader2 } from "lucide-react";
import { StudioLoginCta } from "@/components/auth/studio-login-cta";
import { KartoServicesExplainer } from "@/components/ui/karto-services-explainer";
import { useStudioAuth } from "@/hooks/use-studio-auth";
import { createBrowserClient } from "@/lib/supabase/client";
import { availableFlowStarts } from "@/lib/subscription";
import { clearFlowSessionClient } from "@/lib/flow/clear-flow-session-client";

interface IntroAnimationProps {
  onComplete: () => void;
}

export function IntroAnimation({ onComplete }: IntroAnimationProps) {
  const router = useRouter();
  const { isLoggedIn, loading: authLoading, loginHref } = useStudioAuth("/studio");
  const [showContent, setShowContent] = useState(false);
  const [flowError, setFlowError] = useState<ReactNode | null>(null);
  const [checking, setChecking] = useState(false);
  const [ctaIsDemo, setCtaIsDemo] = useState(false);

  const handleOpenFlow = async () => {
    setFlowError(null);
    setChecking(true);
    try {
      // Только локальная разработка: тестовый режим без проверки пакета (NEXT_PUBLIC_FLOW_DEV_BYPASS=1 в .env.development.local).
      // В боевой сборке NODE_ENV = production, эта ветка не выполняется.
      if (process.env.NODE_ENV === "development" && process.env.NEXT_PUBLIC_FLOW_DEV_BYPASS === "1") {
        clearFlowSessionClient();
        router.push("/studio/understanding");
        return;
      }
      const supabase = createBrowserClient();
      const { data: { session } } = await supabase.auth.getSession();
      if (!session?.access_token) {
        return;
      }
      const res = await fetch("/api/subscription", {
        headers: { Authorization: `Bearer ${session.access_token}` },
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.subscription) {
        setFlowError(
          <>
            Поток — отдельная услуга: его нужно приобрести. Откройте{" "}
            <Link href="/#pricing" className="font-semibold underline underline-offset-2 hover:text-[#070907]">
              раздел с ценами
            </Link>
            .
          </>
        );
        return;
      }
      const sub = data.subscription;
      const { paidLeft, demoLeft, totalLeft } = availableFlowStarts({
        flowsLimit: Number(sub.flowsLimit ?? 0),
        flowsUsed: Number(sub.flowsUsed ?? 0),
        demoFlowsLimit: Number(sub.demoFlowsLimit ?? 0),
        demoFlowsUsed: Number(sub.demoFlowsUsed ?? 0),
      });
      setCtaIsDemo(paidLeft <= 0 && demoLeft > 0);

      if (totalLeft <= 0) {
        if (sub.flowPackExpired && !demoLeft) {
          setFlowError(
            <>
              Пакет «Поток» истёк (30 дней). Оформите новый пакет в{" "}
              <Link href="/#pricing" className="font-semibold underline underline-offset-2 hover:text-[#070907]">
                разделе «Цена»
              </Link>
              .
            </>
          );
          return;
        }
        if (sub.demoFlowPackExpired && paidLeft <= 0) {
          setFlowError(
            <>
              Демо-поток истёк или уже использован. Оформите полный «Поток» в{" "}
              <Link href="/#pricing" className="font-semibold underline underline-offset-2 hover:text-[#070907]">
                разделе «Цена»
              </Link>
              .
            </>
          );
          return;
        }
        setFlowError(
          <>
            Нет доступных потоков. Оформите пакет в{" "}
            <Link href="/#pricing" className="font-semibold underline underline-offset-2 hover:text-[#070907]">
              разделе «Цена»
            </Link>
            .
          </>
        );
        return;
      }

      // Новый запуск Потока должен начинаться с чистой сессии.
      // Иначе могут подтягиваться старые этапы/описания и пропускаться экран 1.
      clearFlowSessionClient();
      router.push("/studio/understanding");
    } catch {
      setFlowError(<>Не удалось проверить подписку. Попробуйте ещё раз.</>);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    // Небольшая задержка перед появлением контента
    const timer = setTimeout(() => {
      setShowContent(true);
    }, 300);

    return () => clearTimeout(timer);
  }, []);

  // Подпись кнопки: демо vs обычный Поток
  useEffect(() => {
    let cancelled = false;
    (async () => {
      try {
        const supabase = createBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token || cancelled) return;
        const res = await fetch("/api/subscription", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!res.ok || cancelled) return;
        const data = await res.json().catch(() => ({}));
        const sub = data.subscription;
        if (!sub || cancelled) return;
        const { paidLeft, demoLeft } = availableFlowStarts({
          flowsLimit: Number(sub.flowsLimit ?? 0),
          flowsUsed: Number(sub.flowsUsed ?? 0),
          demoFlowsLimit: Number(sub.demoFlowsLimit ?? 0),
          demoFlowsUsed: Number(sub.demoFlowsUsed ?? 0),
        });
        if (!cancelled) setCtaIsDemo(paidLeft <= 0 && demoLeft > 0);
      } catch {
        /* ignore */
      }
    })();
    return () => { cancelled = true; };
  }, []);


  useEffect(() => {
    // Блокируем скролл когда интро показывается
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
    };
  }, []);

  const STEPS = [
    ["Понимание", "Определим товар по фото и подберём точное название."],
    ["Описание", "Соберём продающий текст с запросами, которые ищут покупатели."],
    ["Визуал", "Нарисуем карточки, доработаем лучшую и добавим серию фото и видео."],
    ["Цена", "Сравним площадки и назовём цену, которая даст продажи и маржу."],
  ] as const;

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-[9999] flex flex-col overflow-y-auto"
      style={{ backgroundColor: "var(--hub-canvas)", fontFamily: "Inter, system-ui, sans-serif" }}
    >
      <header className="flex items-center gap-4 px-6 pt-4 sm:px-8">
        <button
          type="button"
          onClick={() => router.push("/studio/workshop")}
          className="flex h-10 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-4 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
          aria-label="Вернуться в мастерскую"
        >
          <ArrowLeft className="h-4 w-4" />
          Вернуться в мастерскую
        </button>
      </header>

      <div className="flex flex-1 flex-col justify-center px-6 pb-32 pt-10 sm:px-12 lg:px-20">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={showContent ? { opacity: 1, y: 0 } : { opacity: 0, y: 20 }}
          transition={{ duration: 0.7, ease: [0.16, 1, 0.3, 1] }}
          className="mx-auto w-full max-w-[1280px]"
        >
          <p className="mb-5 text-[14px] font-medium uppercase tracking-[0.16em] text-[var(--hub-text-subtle)]">Мастерская</p>
          <h1
            className="font-semibold leading-[0.98] tracking-[-0.055em] text-[var(--hub-text)]"
            style={{ fontSize: "clamp(48px, 7.5vw, 112px)", fontFamily: "var(--font-sans), Inter, sans-serif" }}
          >
            Запустим Поток
          </h1>
          <p className="mt-6 max-w-[640px] text-[clamp(18px,1.6vw,24px)] leading-snug text-[var(--hub-text-muted)]">От идеи до готовой карточки товара: за четыре шага и без лишних настроек.</p>

          <ol className="mt-14 grid gap-x-8 gap-y-8 border-t border-[var(--hub-border-card)] pt-8 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(([title, text], i) => (
              <motion.li
                key={title}
                initial={{ opacity: 0, y: 14 }}
                animate={showContent ? { opacity: 1, y: 0 } : { opacity: 0, y: 14 }}
                transition={{ duration: 0.6, delay: 0.25 + i * 0.08, ease: [0.16, 1, 0.3, 1] }}
              >
                <span className="text-[14px] font-semibold tabular-nums text-[var(--hub-text-subtle)]">0{i + 1}</span>
                <p className="mt-2 text-[24px] font-semibold tracking-[-0.035em] text-[var(--hub-text)]">{title}</p>
                <p className="mt-2 text-[15.5px] leading-snug text-[var(--hub-text-muted)]">{text}</p>
              </motion.li>
            ))}
          </ol>
        </motion.div>
      </div>

      <motion.div
        initial={{ y: 30, opacity: 0 }}
        animate={showContent ? { y: 0, opacity: 1 } : { y: 30, opacity: 0 }}
        transition={{ duration: 0.7, delay: 0.4, ease: [0.16, 1, 0.3, 1] }}
        className="fixed bottom-6 right-6 flex max-w-[calc(100vw-48px)] flex-col items-end gap-3 sm:bottom-8 sm:right-10"
      >
        {flowError && (
          <div className="max-w-md rounded-[18px] border border-[var(--hub-border-strong)] px-4 py-3 text-right text-[14px] leading-snug text-[var(--hub-text)]" style={{ backgroundColor: "var(--hub-canvas)" }} role="alert">
            {flowError}
          </div>
        )}
        {!authLoading && !isLoggedIn ? (
          <Link href={loginHref} className="flex h-14 items-center gap-3 rounded-full bg-[var(--hub-lime)] px-9 text-[18px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)]">
            Войти, чтобы начать
            <ArrowRight className="h-5 w-5" />
          </Link>
        ) : (
          <button
            type="button"
            onClick={handleOpenFlow}
            disabled={checking || authLoading}
            className="flex h-14 items-center gap-3 rounded-full bg-[var(--hub-lime)] px-9 text-[18px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)] disabled:pointer-events-none disabled:opacity-70"
          >
            {checking ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
            <span>{ctaIsDemo ? "Запустить демо-поток" : "Запустить Поток"}</span>
            {!checking ? <ArrowRight className="h-5 w-5" /> : null}
          </button>
        )}
        <KartoServicesExplainer variant="link" className="text-[12.5px] !font-medium !text-[var(--hub-text-muted)] hover:!text-[var(--hub-text)]" />
      </motion.div>
    </motion.div>
  );
}
