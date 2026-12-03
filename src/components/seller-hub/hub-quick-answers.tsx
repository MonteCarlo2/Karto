"use client";

import { motion } from "framer-motion";
import { ArrowUp, Check } from "lucide-react";
import { quickAnswers } from "@/lib/seller-hub/agent/chat";
import { composeAnswers } from "@/lib/seller-hub/agent/quick-answers";
import { chartColors } from "./hub-analytics-ui";
import { hub, hubSans } from "./hub-ui";

/**
 * Быстрые ответы под вопросами агента. Вопрос один: нажатие сразу отправляет. Вопросов несколько: варианты
 * отмечаются, и всё уходит одним сообщением по кнопке. note: то, что человек дописал в поле ввода, уходит вместе с ответами.
 */
export function QuickAnswers({ questions, options, picked, onPicked, note, onSend }: { questions: string[]; options?: string[][]; picked: Record<number, string>; onPicked: (next: Record<number, string>) => void; note: string; onSend: (reply: string) => void }) {
  const rows = questions.map((q, i) => ({ q, i, opts: options?.[i]?.length ? options[i]! : options ? [] : quickAnswers(q) }));
  const withOptions = rows.filter((r) => r.opts.length > 0);
  if (withOptions.length === 0) return null;
  const many = questions.length > 1;
  const chosen = Object.keys(picked).length;
  const left = withOptions.filter((r) => !picked[r.i]).length;
  // Можно отправить, когда отмечены все вопросы с вариантами, либо часть отмечена, а остальное дописано словами.
  const ready = chosen > 0 && (left === 0 || note.trim().length > 0);

  return (
    <div className="-mt-5 space-y-3 pl-[56px]" aria-label="Быстрые ответы">
      {withOptions.map((r, n) => (
        <motion.div key={r.q} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 + n * 0.08, duration: 0.35, ease: [0.22, 1, 0.36, 1] }}>
          {many ? <p className="mb-1.5 max-w-[62ch] text-pretty text-[13.5px] leading-[1.45]" style={{ ...hubSans, color: hub.textMuted }}>{r.i + 1}. {r.q}</p> : null}
          <div className="flex flex-wrap items-center gap-2" role={many ? "radiogroup" : undefined} aria-label={r.q}>
            {r.opts.map((o) => {
              const on = picked[r.i] === o;
              return (
                <button
                  key={o}
                  type="button"
                  role={many ? "radio" : undefined}
                  aria-checked={many ? on : undefined}
                  onClick={() => {
                    if (!many) {
                      onSend(composeAnswers(questions, { [r.i]: o }, note));
                      return;
                    }
                    const next = { ...picked };
                    if (on) delete next[r.i];
                    else next[r.i] = o;
                    onPicked(next);
                  }}
                  className="inline-flex min-h-9 items-center gap-1.5 rounded-full border px-4 py-1.5 text-left text-[14px] font-semibold outline-none transition-[background-color,color,transform] duration-150 hover:-translate-y-px focus-visible:shadow-[0_0_0_2px_var(--hub-canvas),0_0_0_4px_var(--hub-lime-ring)]"
                  style={{ ...hubSans, borderColor: on ? hub.ink : "rgba(1, 20, 8, 0.2)", backgroundColor: on ? hub.ink : "transparent", color: on ? "#fff" : hub.text }}
                >
                  {on ? <Check className="h-3.5 w-3.5" strokeWidth={3} aria-hidden /> : null}
                  {o}
                </button>
              );
            })}
          </div>
        </motion.div>
      ))}
      {many ? (
        <div className="flex flex-wrap items-center gap-3 pt-1">
          <button
            type="button"
            disabled={!ready}
            onClick={() => onSend(composeAnswers(questions, picked, note))}
            className="inline-flex h-10 items-center gap-2 rounded-full px-5 text-[14px] font-semibold outline-none transition-[filter,opacity] hover:brightness-95 focus-visible:shadow-[0_0_0_2px_var(--hub-canvas),0_0_0_4px_var(--hub-lime-ring)] disabled:opacity-45"
            style={{ ...hubSans, backgroundColor: chartColors.lime, color: "#011408" }}
          >
            Отправить ответы
            <ArrowUp className="h-4 w-4" strokeWidth={2.75} aria-hidden />
          </button>
          <span className="text-[13px]" role="status" style={{ ...hubSans, color: hub.textSubtle }}>
            {left === 0 ? "Все ответы выбраны" : `Выбрано ${withOptions.length - left} из ${withOptions.length}. Свой ответ можно дописать в поле ниже.`}
          </span>
        </div>
      ) : null}
    </div>
  );
}
