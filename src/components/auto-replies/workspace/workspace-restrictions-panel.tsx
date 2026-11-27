"use client";

import { useCallback, useState, type KeyboardEvent } from "react";
import { Plus, X } from "lucide-react";
import type { AutoRepliesShopSettings } from "@/lib/auto-replies/settings-types";
import {
  RESTRICTION_LIMITS,
  addRestrictionWord,
  removeRestrictionWord,
} from "@/lib/auto-replies/restrictions-settings";
import { WsSwitch, wsSans } from "./settings-ui";

type WorkspaceRestrictionsPanelProps = {
  advanced: AutoRepliesShopSettings["advanced"];
  onPatchAdvanced: (patch: Partial<AutoRepliesShopSettings["advanced"]>) => void;
};

function WordsCard({
  title,
  hint,
  enabled,
  onToggle,
  words,
  onChange,
  max,
  placeholder,
  examples,
  tone,
}: {
  title: string;
  hint: string;
  enabled: boolean;
  onToggle: (v: boolean) => void;
  words: string[];
  onChange: (words: string[]) => void;
  max: number;
  placeholder: string;
  examples: string;
  tone: { bg: string; text: string };
}) {
  const [draft, setDraft] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);

  const tryAdd = useCallback(() => {
    if (!enabled) return;
    const result = addRestrictionWord(words, draft, max);
    if (result.added) {
      onChange(result.words);
      setDraft("");
      setFeedback(null);
      return;
    }
    if (result.reason === "limit") setFeedback(`Не больше ${max} слов`);
    else if (result.reason === "duplicate") setFeedback("Такое слово уже есть");
    else if (result.reason === "spaces") setFeedback("Только одно слово без пробелов");
    else if (result.reason === "too_long") setFeedback(`До ${RESTRICTION_LIMITS.wordMaxLength} символов`);
    else setFeedback("Введите слово");
  }, [enabled, draft, max, onChange, words]);

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Enter") {
      e.preventDefault();
      tryAdd();
    }
  };

  return (
    <section className="flex min-w-0 flex-col rounded-[26px] border border-[rgba(1,20,8,0.24)] p-5 sm:p-6">
      <div className="flex items-start justify-between gap-4">
        <h3 className="text-[19px] font-bold tracking-[-0.025em] text-[#011408]">{title}</h3>
        <WsSwitch label={title} checked={enabled} onChange={onToggle} />
      </div>
      <p className="mt-2 min-h-[44px] text-[14px] leading-relaxed text-[#5B6B62]">{hint}</p>

      <div className={`mt-4 transition-opacity ${enabled ? "" : "pointer-events-none opacity-45"}`}>
        <div className="flex h-[52px] items-center gap-2 rounded-[14px] border border-[rgba(1,20,8,0.14)] pl-4 pr-1.5 transition-[border-color,box-shadow] focus-within:border-[#2E5A43] focus-within:shadow-[0_0_0_3px_rgba(185,255,75,0.45)]">
          <input
            type="text"
            value={draft}
            maxLength={RESTRICTION_LIMITS.wordMaxLength}
            onChange={(e) => {
              setDraft(e.target.value.replace(/\s/g, ""));
              if (feedback) setFeedback(null);
            }}
            onKeyDown={onKeyDown}
            placeholder={placeholder}
            aria-label={placeholder}
            disabled={!enabled}
            className="min-w-0 flex-1 bg-transparent text-[15px] text-[#011408] outline-none placeholder:text-[#8B988F]"
          />
          <button
            type="button"
            onClick={tryAdd}
            disabled={!enabled || !draft.trim()}
            className="inline-flex h-10 shrink-0 items-center gap-1.5 rounded-[10px] bg-[#B9FF4B] px-3.5 text-[13.5px] font-bold text-[#011408] transition-opacity hover:bg-[#A8F032] disabled:opacity-40"
          >
            <Plus className="h-4 w-4" />
            Добавить
          </button>
        </div>
        <div className="mt-2 flex justify-between gap-3 text-[12.5px] text-[#5B6B62]">
          <span className={feedback ? "font-semibold text-[#8A5A00]" : ""}>{feedback ?? "Одно слово, затем Enter"}</span>
          <span className="tabular-nums">
            {words.length} из {max}
          </span>
        </div>

        {words.length ? (
          <ul className="mt-4 flex flex-wrap gap-2">
            {words.map((word) => (
              <li key={word.toLowerCase()} className="inline-flex max-w-full items-center gap-1 rounded-full py-1 pl-3.5 pr-1" style={{ backgroundColor: tone.bg, color: tone.text }}>
                <span className="truncate text-[14px] font-semibold">{word}</span>
                <button
                  type="button"
                  aria-label={`Удалить «${word}»`}
                  onClick={() => onChange(removeRestrictionWord(words, word))}
                  className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full transition-colors hover:bg-black/[0.08]"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <p className="mt-4 text-[13px] text-[#8B988F]">{examples}</p>
        )}
      </div>
    </section>
  );
}

export function WorkspaceRestrictionsPanel({ advanced, onPatchAdvanced }: WorkspaceRestrictionsPanelProps) {
  const patch = (next: Partial<AutoRepliesShopSettings["advanced"]>) => onPatchAdvanced(next);

  return (
    <div className="grid w-full max-w-[1320px] gap-4 pb-4 lg:grid-cols-2" style={wsSans}>
      <WordsCard
        title="Минус-слова"
        hint="ИИ не будет использовать эти слова в своих ответах."
        enabled={advanced.minusWordsEnabled}
        onToggle={(minusWordsEnabled) => patch({ minusWordsEnabled })}
        words={advanced.minusWords}
        onChange={(minusWords) => patch({ minusWords })}
        max={RESTRICTION_LIMITS.minusWordsMax}
        placeholder="Минус-слово"
        examples="Например: дешёвый, бесплатно, лучший"
        tone={{ bg: "#EAF1FD", text: "#2457A8" }}
      />
      <WordsCard
        title="Стоп-слова"
        hint="Если такое слово есть в отзыве, ответ не уйдёт сам: сначала вы его подтвердите."
        enabled={advanced.stopWordsEnabled}
        onToggle={(stopWordsEnabled) => patch({ stopWordsEnabled })}
        words={advanced.stopWords}
        onChange={(stopWords) => patch({ stopWords })}
        max={RESTRICTION_LIMITS.stopWordsMax}
        placeholder="Стоп-слово"
        examples="Например: скидка, конкурент, возврат"
        tone={{ bg: "#FFF1DB", text: "#8A5A00" }}
      />
    </div>
  );
}
