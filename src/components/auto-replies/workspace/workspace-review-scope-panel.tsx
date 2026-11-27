"use client";

import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronDown, SlidersHorizontal } from "lucide-react";
import type { AutoRepliesReviewScopeSettings, ReviewScopeMode } from "@/lib/auto-replies/review-scope-settings";
import { reviewScopeModeLabel } from "@/lib/auto-replies/review-scope-settings";
import { WsGlassPanel, WsWorkspaceSegment, glass, panel, wsSans } from "./settings-ui";

type WorkspaceReviewScopePanelProps = {
  reviewScope: AutoRepliesReviewScopeSettings;
  onPatch: (patch: Partial<AutoRepliesReviewScopeSettings>) => void;
};

const MODE_OPTIONS: { value: ReviewScopeMode; label: string }[] = [
  { value: "all", label: "Все" },
  { value: "new_only", label: "Новые" },
  { value: "limited", label: "Лимит" },
];

export function WorkspaceReviewScopePanel({
  reviewScope,
  onPatch,
}: WorkspaceReviewScopePanelProps) {
  const [open, setOpen] = useState(false);
  const [limitDraft, setLimitDraft] = useState<string | null>(null);
  const remaining = Math.max(0, reviewScope.limit - reviewScope.limitConsumed);
  const showRemaining = reviewScope.mode === "limited";

  return (
    <WsGlassPanel className="w-full">
      <div
        className="px-4 pt-4 sm:px-5 sm:pt-5"
      >
        <div className="flex items-start gap-3">
          <span
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-[0.85rem]"
            style={{
              backgroundColor: "rgba(185,255,75,0.28)",
              boxShadow: "inset 0 0 0 1px rgba(46,90,67,0.12)",
            }}
          >
            <SlidersHorizontal className="h-[1.1rem] w-[1.1rem]" style={{ color: panel.green }} strokeWidth={2.2} />
          </span>
          <div className="min-w-0 flex-1">
            <p
              className="text-[15px] font-bold tracking-[-0.01em]"
              style={{ ...wsSans, color: panel.text }}
            >
              Объём ответов
            </p>
            <p
              className="mt-1.5 text-[12px] leading-[1.55]"
              style={{ ...wsSans, color: panel.textMuted }}
            >
              Сколько неотвеченных отзывов подтягивать с маркетплейса
            </p>
            <p
              className="mt-2 text-[16px] font-semibold tracking-[-0.025em]"
              style={{ ...wsSans, color: panel.text }}
            >
              {reviewScopeModeLabel(reviewScope.mode)}
            </p>
          </div>
        </div>

        {showRemaining ? (
          <div className="mt-3.5 flex flex-wrap gap-2">
            <StatChip label="Осталось" value={String(remaining)} accent />
          </div>
        ) : null}
      </div>

      <div className="px-4 py-4 sm:px-5">
        <button
          type="button"
          aria-expanded={open}
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center justify-center gap-2 rounded-full border border-[rgba(1,20,8,0.22)] bg-white px-4 py-2.5 text-[14px] font-semibold text-[#011408] transition hover:border-[#579400] hover:bg-[#F3FBE4]"
          style={wsSans}
        >
          Настроить
          <ChevronDown
            className={`h-4 w-4 transition-transform duration-200 ${open ? "rotate-180" : ""}`}
            strokeWidth={2.2}
            aria-hidden
          />
        </button>

        <AnimatePresence initial={false}>
          {open ? (
            <motion.div
              initial={{ height: 0, opacity: 0 }}
              animate={{ height: "auto", opacity: 1 }}
              exit={{ height: 0, opacity: 0 }}
              transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
              className="overflow-hidden"
            >
              <div className="space-y-3.5 pt-4">
                <WsWorkspaceSegment
                  value={reviewScope.mode}
                  onChange={(mode) => onPatch({ mode })}
                  tone="brand"
                  accentValue="limited"
                  options={MODE_OPTIONS}
                />

                {reviewScope.mode === "new_only" ? (
                  <div
                    className="rounded-[0.9rem] border px-3.5 py-3"
                    style={{
                      borderColor: glass.borderSoft,
                      backgroundColor: glass.surfaceStrong,
                    }}
                  >
                    <label
                      htmlFor="review-new-since"
                      className="text-[12px] font-medium"
                      style={{ ...wsSans, color: panel.textMuted }}
                    >
                      С какого числа
                    </label>
                    <input
                      id="review-new-since"
                      type="date"
                      value={reviewScope.newSince}
                      max={new Date().toISOString().slice(0, 10)}
                      onChange={(e) => {
                        // Пустое поле даты не сохраняем: иначе под «новые» попали бы все отзывы.
                        if (e.target.value) onPatch({ newSince: e.target.value });
                      }}
                      className="mt-2 w-full rounded-lg border px-3 py-2 text-[13px] outline-none transition focus:ring-2 focus:ring-[rgba(46,90,67,0.14)]"
                      style={{
                        ...wsSans,
                        borderColor: glass.borderSoft,
                        backgroundColor: panel.inputBg,
                        color: panel.text,
                      }}
                    />
                  </div>
                ) : null}

                {reviewScope.mode === "limited" ? (
                  <div
                    className="rounded-[0.9rem] border px-3.5 py-3"
                    style={{
                      borderColor: glass.borderSoft,
                      backgroundColor: glass.surfaceStrong,
                    }}
                  >
                    <label
                      htmlFor="review-limit-count"
                      className="text-[12px] font-medium"
                      style={{ ...wsSans, color: panel.textMuted }}
                    >
                      Сколько ответов
                    </label>
                    <input
                      id="review-limit-count"
                      type="number"
                      min={1}
                      max={10000}
                      value={limitDraft ?? String(reviewScope.limit)}
                      onBlur={() => setLimitDraft(null)}
                      onChange={(e) => {
                        // Пока человек печатает, поле можно стереть: сохраняем только целое число от 1.
                        setLimitDraft(e.target.value);
                        const next = Number(e.target.value);
                        if (!e.target.value || !Number.isFinite(next) || next < 1) return;
                        const limit = Math.min(10_000, Math.max(1, Math.round(next)));
                        onPatch({
                          limit,
                          limitConsumed: Math.min(reviewScope.limitConsumed, limit),
                        });
                      }}
                      className="mt-2 w-full rounded-lg border px-3 py-2 text-[13px] tabular-nums outline-none transition focus:ring-2 focus:ring-[rgba(46,90,67,0.14)]"
                      style={{
                        ...wsSans,
                        borderColor: glass.borderSoft,
                        backgroundColor: panel.inputBg,
                        color: panel.text,
                      }}
                    />
                    {reviewScope.limitConsumed > 0 ? (
                      <button
                        type="button"
                        onClick={() => onPatch({ limitConsumed: 0 })}
                        className="mt-2.5 w-full rounded-full border border-[rgba(1,20,8,0.18)] bg-white px-3 py-2 text-[12.5px] font-semibold text-[#011408] transition-colors hover:border-[#579400] hover:bg-[#F3FBE4]"
                      >
                        Использовано {reviewScope.limitConsumed}. Начать счёт заново
                      </button>
                    ) : null}
                  </div>
                ) : null}
                <p className="text-[12px] leading-snug" style={{ ...wsSans, color: panel.textMuted }}>
                  {reviewScope.mode === "all"
                    ? "Берём все отзывы без ответа, включая старые."
                    : reviewScope.mode === "new_only"
                      ? "Берём только отзывы, оставленные начиная с этой даты."
                      : "Ответим не больше чем на это число отзывов, начиная с самых свежих."}
                </p>
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>
      </div>
    </WsGlassPanel>
  );
}

function StatChip({
  label,
  value,
  accent,
}: {
  label: string;
  value: string;
  accent?: boolean;
}) {
  return (
    <div
      className="inline-flex min-w-[7.5rem] flex-1 items-center justify-between gap-2 rounded-[0.8rem] border px-3 py-2"
      style={{
        borderColor: accent ? "rgba(46,90,67,0.16)" : glass.borderSoft,
        backgroundColor: accent ? "rgba(185,255,75,0.16)" : "rgba(255,255,255,0.42)",
      }}
    >
      <span className="text-[11px] font-medium" style={{ ...wsSans, color: panel.textMuted }}>
        {label}
      </span>
      <span
        className="text-[17px] font-bold tabular-nums leading-none"
        style={{ ...wsSans, color: accent ? panel.greenDark : panel.text }}
      >
        {value}
      </span>
    </div>
  );
}
