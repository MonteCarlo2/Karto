"use client";

import { useEffect, useState, type FormEvent } from "react";
import Link from "next/link";
import { createBrowserClient } from "@/lib/supabase/client";

export default function DemoWbSetup() {
  const [token, setToken] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [error, setError] = useState("");
  const [access, setAccess] = useState("Проверяем доступ…");

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data: { session } } = await createBrowserClient().auth.getSession();
        if (!session?.access_token) { if (active) setAccess("Войдите в аккаунт администратора в этом браузере."); return; }
        const response = await fetch("/api/admin/demo-wb", { headers: { Authorization: `Bearer ${session.access_token}` }, cache: "no-store" });
        const result = await response.json();
        if (active) setAccess(response.ok ? "Доступ администратора подтверждён." : (result.error || "Не удалось проверить доступ."));
      } catch { if (active) setAccess("Не удалось проверить доступ. Обновите страницу."); }
    })();
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError(""); setNotice("");
    try {
      const { data: { session } } = await createBrowserClient().auth.getSession();
      if (!session?.access_token) throw new Error("Войдите в аккаунт администратора и откройте эту страницу снова.");
      const response = await fetch("/api/admin/demo-wb", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` }, body: JSON.stringify({ token }), cache: "no-store" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Не удалось подключить токен.");
      setToken("");
      setNotice(`Тестовый токен подключён. Действует до ${new Date(result.expiresAt).toLocaleDateString("ru-RU")}.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Не удалось подключить токен. Попробуйте снова.");
    } finally { setBusy(false); }
  }

  return <main className="min-h-screen bg-[#f5f6f1] px-5 py-16 text-[#16261c]">
    <div className="mx-auto max-w-xl rounded-2xl border border-[#dce4d9] bg-white p-7 shadow-sm sm:p-10">
      <p className="text-sm font-medium text-[#477451]">KARTO · настройка демо</p>
      <h1 className="mt-3 text-2xl font-semibold">Тестовый токен Wildberries</h1>
      <p className="mt-3 text-sm leading-6 text-[#526459]">Токен будет проверен в песочнице WB и сохранён отдельно от подключений продавцов в зашифрованном виде. Для настройки нужен вход администратора.</p>
      <p role="status" className="mt-3 text-sm text-[#526459]">{access}</p>
      <form onSubmit={submit} className="mt-7 space-y-4">
        <label className="block text-sm font-medium" htmlFor="test-token">Тестовый токен WB</label>
        <input id="test-token" type="password" autoComplete="off" spellCheck={false} required maxLength={8192} value={token} onChange={event => setToken(event.target.value)} className="ym-disable-keys w-full rounded-xl border border-[#c9d5c9] bg-white px-4 py-3 text-sm outline-none focus-visible:ring-2 focus-visible:ring-[#39854c]" />
        {error && <p role="alert" className="text-sm text-[#a32323]">{error}</p>}
        {notice && <p role="status" className="text-sm text-[#28733e]">{notice}</p>}
        <button disabled={busy || !token.trim()} className="rounded-xl bg-[#175735] px-5 py-3 text-sm font-semibold text-white hover:bg-[#10482b] disabled:opacity-50 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#175735]">{busy ? "Проверяем…" : "Подключить тестовый токен"}</button>
      </form>
      <Link href="/demo/agent" className="mt-6 inline-block text-sm text-[#28683d] underline underline-offset-4">Открыть демо агента</Link>
    </div>
  </main>;
}
