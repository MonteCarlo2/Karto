"use client";

import Link from "next/link";
import { Fragment } from "react";
import { demoFlowCreditsLabelRu } from "@/lib/demo-flow";

const STUDIO_HREF: Record<
  "understanding" | "description" | "visual" | "price",
  string
> = {
  understanding: "/studio/understanding",
  description: "/studio/description",
  visual: "/studio/visual",
  price: "/studio/price",
};

interface StageMenuProps {
  currentStage: "understanding" | "description" | "visual" | "price";
  position?: "left" | "right"; // Позиция: left для visual, right для остальных
  visualQuota?: {
    used: number;
    remaining: number;
    limit: number;
  } | null;
  /** Остаток кредитов Потока (приоритет над visualQuota для подписи) */
  creditsRemaining?: number | null;
  /** Компактная метка демо-сессии */
  isDemo?: boolean;
}

export function StageMenu({
  currentStage,
  position = "right",
  visualQuota = null,
  creditsRemaining = null,
  isDemo = false,
}: StageMenuProps) {
  const stages = [
    { id: "understanding" as const, label: "Понимание" },
    { id: "description" as const, label: "Описание" },
    { id: "visual" as const, label: "Визуал" },
    { id: "price" as const, label: "Цена" },
  ];

  const positionClass = position === "left" ? "left-6" : "right-6";
  const currentIndex = stages.findIndex((st) => st.id === currentStage);
  const fillPercent = visualQuota
    ? Math.max(0, Math.min(100, (visualQuota.remaining / Math.max(1, visualQuota.limit)) * 100))
    : 0;

  return (
    <div className={`fixed top-5 ${positionClass} z-50`} suppressHydrationWarning>
      <div className="relative w-fit">
        <nav aria-label="Этапы Потока" className="flex items-center gap-1" suppressHydrationWarning>
          {isDemo ? (
            <span
              className="mr-2 shrink-0 rounded-full border border-[var(--hub-forest)]/30 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[var(--hub-forest)]"
              title="Демо-поток"
            >
              Демо
            </span>
          ) : null}
          {stages.map((stage, index) => {
            const isActive = currentStage === stage.id;
            const isDone = index < currentIndex;
            return (
              <Fragment key={stage.id}>
                <Link
                  href={STUDIO_HREF[stage.id]}
                  aria-current={isActive ? "step" : undefined}
                  title={stage.label}
                  suppressHydrationWarning
                  className={`group relative flex h-9 items-center gap-2 px-2.5 text-[14px] outline-none transition-colors focus-visible:rounded-md focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/50 ${
                    isActive
                      ? "font-semibold text-[var(--hub-text)]"
                      : "font-medium text-[var(--hub-text-subtle)] hover:text-[var(--hub-text)]"
                  }`}
                >
                  <span
                    className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] font-semibold leading-none transition-colors ${
                      isActive
                        ? "bg-[var(--hub-lime)] text-[var(--hub-on-lime)]"
                        : isDone
                          ? "bg-[#070907] text-[var(--hub-lime)]"
                          : "border border-[var(--hub-border-strong)]"
                    }`}
                  >
                    {isDone ? "✓" : index + 1}
                  </span>
                  <span className={isActive ? "" : "hidden lg:inline"}>{stage.label}</span>
                  {isActive ? <span className="absolute inset-x-2.5 -bottom-px h-[2px] rounded-full bg-[var(--hub-forest)]" aria-hidden /> : null}
                </Link>
                {index < stages.length - 1 ? <span className="h-px w-3 shrink-0 bg-[var(--hub-border-strong)] lg:w-5" aria-hidden /> : null}
              </Fragment>
            );
          })}
        </nav>
        {isDemo && currentStage === "visual" ? (
          <div className="absolute left-0 top-full mt-2 whitespace-nowrap rounded-full border border-black/10 bg-white/90 px-4 py-2 text-xs font-medium text-gray-600">
            Демо: {demoFlowCreditsLabelRu()} · Полный Поток: 1 250 кред. и видео
          </div>
        ) : null}
        {visualQuota && currentStage === "visual" && (
          <div
            className="fixed w-fit px-1 py-1"
            style={{
              top: 180,
              right: 10,
              background: "transparent",
              border: "none",
              boxShadow: "none",
            }}
          >
            <div className="flex flex-col items-center gap-2">
              <span className="text-[10px] font-semibold tracking-wide uppercase" style={{ color: "rgba(0, 0, 0, 0.55)" }}>
                {isDemo ? "Демо" : "Поток"}
              </span>
              <div
                className="relative w-6 h-20 rounded-full overflow-hidden"
                style={{
                  background: "rgba(0,0,0,0.05)",
                  border: "1px solid rgba(0,0,0,0.14)",
                  boxShadow: "none",
                }}
              >
                <div
                  className="absolute inset-x-0 bottom-0 transition-all duration-500"
                  style={{
                    height: `${fillPercent}%`,
                    background: visualQuota.remaining > 0 ? "#B9FF4B" : "#E5534B",
                    boxShadow: "none",
                  }}
                />
                <div
                  className="absolute inset-x-0 rounded-full"
                  style={{
                    bottom: `${Math.max(0, fillPercent - 3)}%`,
                    height: "4px",
                    background: "rgba(255,255,255,0.45)",
                    opacity: fillPercent > 2 ? 1 : 0,
                    transition: "bottom 0.5s ease, opacity 0.3s ease",
                  }}
                />
              </div>
              <span className="text-[11px] font-semibold leading-none text-center" style={{ color: "#141413" }}>
                {creditsRemaining != null
                  ? `${creditsRemaining} кр.`
                  : visualQuota
                    ? `${visualQuota.remaining}/${visualQuota.limit}`
                    : "—"}
              </span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
