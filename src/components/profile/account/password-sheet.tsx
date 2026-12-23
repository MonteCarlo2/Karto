"use client";

import { type FormEvent, useState } from "react";
import { Check } from "lucide-react";
import { Sheet } from "@/components/seller-hub/hub-account-pay-ui";
import { HubButton, hubSerif } from "@/components/seller-hub/hub-ui";
import { SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import { createBrowserClient } from "@/lib/supabase/client";
import { Field } from "./parts";

/** Смена пароля одним окном: сначала проверяем текущий, потом ставим новый. */

/** Только латиница, цифры и знаки, без пробелов, не длиннее 128. */
const clean = (v: string) => v.replace(/[^a-zA-Z0-9!@#$%^&*()_+\-=[\]{};':"\\|,.<>/?]/g, "").slice(0, 128);

export function PasswordSheet({ email, onClose, onDone }: { email: string; onClose: () => void; onDone: () => void }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const rules: Array<[string, boolean]> = [
    ["8 символов и больше", next.length >= 8],
    ["Заглавная буква", /[A-Z]/.test(next)],
    ["Строчная буква", /[a-z]/.test(next)],
    ["Цифра", /\d/.test(next)],
    ["Пароли совпадают", next.length > 0 && next === again],
  ];
  const ready = current.length > 0 && rules.every(([, ok]) => ok);

  const save = async (event: FormEvent) => {
    event.preventDefault();
    if (!ready || busy) return;
    setBusy(true);
    setError(null);
    try {
      const supabase = createBrowserClient();
      const wrong = (await supabase.auth.signInWithPassword({ email, password: current })).error;
      if (wrong) {
        setError("Неверный текущий пароль.");
        return;
      }
      const failed = (await supabase.auth.updateUser({ password: next })).error;
      if (failed) {
        setError("Не получилось сменить пароль. Попробуйте другой.");
        return;
      }
      onDone();
      onClose();
    } catch {
      setError("Нет связи. Попробуйте ещё раз.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet onClose={onClose} label="Изменить пароль">
      <form onSubmit={save} className="hub-fade-in space-y-3.5 p-6">
        <h3 className="pr-10 text-[26px] leading-8 tracking-[-0.02em]" style={hubSerif}>
          Изменить пароль
        </h3>
        <Field label="Текущий пароль" secret autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} />
        <Field label="Новый пароль" secret autoComplete="new-password" value={next} onChange={(e) => setNext(clean(e.target.value))} />
        <Field label="Новый пароль ещё раз" secret autoComplete="new-password" value={again} onChange={(e) => setAgain(clean(e.target.value))} />
        <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-[12.5px]">
          {rules.map(([name, ok]) => (
            <li key={name} className="flex items-center gap-1.5" style={{ color: ok ? SKIN.ink : SKIN.faint }}>
              <Check aria-hidden className="h-3.5 w-3.5 shrink-0" strokeWidth={3} style={{ color: ok ? SKIN.accent : SKIN.lineStrong }} />
              {name}
              <span className="sr-only">{ok ? ": выполнено" : ": нет"}</span>
            </li>
          ))}
        </ul>
        {error ? (
          <p role="alert" className="text-[13.5px] font-medium" style={{ color: SKIN.empty }}>
            {error}
          </p>
        ) : null}
        <HubButton type="submit" className="w-full !h-12 !text-[15px]" disabled={!ready || busy}>
          {busy ? "Сохраняем…" : "Сохранить"}
        </HubButton>
      </form>
    </Sheet>
  );
}
