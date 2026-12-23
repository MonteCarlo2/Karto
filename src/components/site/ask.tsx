"use client";

import { useRef, useState, type ReactNode } from "react";
import { ArrowRight, Check, Loader2, Mail, X } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import { Mark } from "./ui";
import a from "./ask.module.css";

export function AskButton({ children, className }: { children: ReactNode; className?: string }) {
  const ref = useRef<HTMLDialogElement>(null);
  const [open, setOpen] = useState(false);
  const [question, setQuestion] = useState("");
  const [email, setEmail] = useState("");
  const [token, setToken] = useState<string | null>(null);
  const [account, setAccount] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [error, setError] = useState("");
  const [trap, setTrap] = useState("");

  const show = async () => {
    setOpen(true);
    try {
      const { data } = await createBrowserClient().auth.getSession();
      setToken(data.session?.access_token ?? null);
      setAccount(data.session?.user?.email ?? "");
    } catch { setToken(null); }
    requestAnimationFrame(() => ref.current?.showModal());
  };
  const close = () => ref.current?.close();
  const submit = async () => {
    if (!token && !/^\S+@\S+\.\S+$/.test(email.trim())) {
      setError("Проверьте адрес почты, чтобы мы могли ответить.");
      return;
    }
    if (!question.trim()) { setError("Напишите ваш вопрос."); return; }
    setBusy(true);
    setError("");
    try {
      const response = await fetch(token ? "/api/contact-question" : "/api/site-question", {
        method: "POST",
        headers: { "Content-Type": "application/json", ...(token ? { Authorization: `Bearer ${token}` } : {}) },
        body: JSON.stringify(token ? { question: question.trim() } : { action: "send", email: email.trim(), question: question.trim(), hp: trap }),
      });
      const result = await response.json().catch(() => ({}));
      if (!response.ok || !result.success) throw new Error(result.error || "Не получилось отправить вопрос. Попробуйте ещё раз.");
      setDone(true);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не получилось отправить вопрос.");
    } finally { setBusy(false); }
  };

  return (
    <>
      <button type="button" className={className} onClick={show}>{children}</button>
      {open && (
        <dialog ref={ref} className={a.dlg} onClose={() => { setOpen(false); setError(""); if (done) { setDone(false); setQuestion(""); } }} onClick={(event) => event.target === ref.current && close()} aria-labelledby="ask-t">
          <div className={a.card}>
            <header className={a.head}>
              <button type="button" className={a.x} onClick={close} aria-label="Закрыть"><X size={18} /></button>
              <Mark size={84} />
              <h2 id="ask-t">{done ? "Готово" : "Задать вопрос"}</h2>
              <p>{done ? "Вопрос у нас" : token ? `Ответим на почту аккаунта ${account}` : "Оставьте почту, чтобы мы могли вам ответить"}</p>
            </header>
            {done ? (
              <div className={`${a.body} ${a.done}`}>
                <span className={a.ok}><Check size={30} /></span>
                <p>Ответим на {token ? "почту вашего аккаунта" : email}.</p>
                <button type="button" className={a.go} onClick={close}>Хорошо</button>
              </div>
            ) : (
              <form noValidate className={a.body} onSubmit={(event) => { event.preventDefault(); void submit(); }}>
                {!token && <label className={a.field}><span>Ваша почта</span><div className={a.mail}><Mail size={20} aria-hidden="true" /><input type="email" autoComplete="email" value={email} placeholder="name@company.ru" onChange={(event) => setEmail(event.target.value)} autoFocus /></div></label>}
                <label className={a.field}><span>Что хотите узнать?</span><textarea value={question} maxLength={2000} rows={4} placeholder="Напишите ваш вопрос" onChange={(event) => setQuestion(event.target.value)} /></label>
                <input className={a.trap} tabIndex={-1} autoComplete="off" aria-hidden="true" value={trap} onChange={(event) => setTrap(event.target.value)} />
                {error && <p className={a.err} role="alert">{error}</p>}
                <button type="submit" className={a.go} disabled={busy}>{busy && <Loader2 size={18} className={a.spin} />}Отправить вопрос<ArrowRight size={18} aria-hidden="true" /></button>
              </form>
            )}
          </div>
        </dialog>
      )}
    </>
  );
}
