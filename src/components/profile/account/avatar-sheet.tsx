"use client";

import { type ChangeEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { ImageUp, Loader2, Trash2, ZoomIn } from "lucide-react";
import { Sheet } from "@/components/seller-hub/hub-account-pay-ui";
import { HubButton, hubSerif } from "@/components/seller-hub/hub-ui";
import { RING, SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import { createBrowserClient } from "@/lib/supabase/client";

/**
 * Окно фото профиля: выбрать файл, подвинуть и приблизить в круге, сохранить или убрать.
 * Обрезаем здесь же, на сервер уходит маленький квадрат 400×400.
 */

const VIEW = 240;
const SAVED = 400;
const MAX_SOURCE = 15 * 1024 * 1024;

type Picked = { img: HTMLImageElement; url: string };

export function AvatarSheet({ current, onClose, onSaved }: { current: string | null; onClose: () => void; onSaved: (user: User, message: string) => void }) {
  const [picked, setPicked] = useState<Picked | null>(null);
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [busy, setBusy] = useState<"save" | "remove" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const input = useRef<HTMLInputElement>(null);
  const grab = useRef<{ x: number; y: number } | null>(null);

  useEffect(
    () => () => {
      if (picked) URL.revokeObjectURL(picked.url);
    },
    [picked],
  );

  const scale = picked ? (VIEW / Math.min(picked.img.naturalWidth, picked.img.naturalHeight)) * zoom : 1;
  const width = picked ? picked.img.naturalWidth * scale : VIEW;
  const height = picked ? picked.img.naturalHeight * scale : VIEW;
  // Фото всегда закрывает круг целиком, пустых краёв не остаётся.
  const clamp = (v: number, side: number) => Math.max(-(side - VIEW) / 2, Math.min((side - VIEW) / 2, v));
  const x = clamp(pos.x, width);
  const y = clamp(pos.y, height);

  const choose = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setError(null);
    if (file.size > MAX_SOURCE) {
      setError("Файл больше 15 МБ, выберите поменьше.");
      return;
    }
    const url = URL.createObjectURL(file);
    const img = new window.Image();
    img.onload = () => {
      setPicked({ img, url });
      setZoom(1);
      setPos({ x: 0, y: 0 });
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      setError("Этот файл не открывается. Подойдут JPG, PNG или WebP.");
    };
    img.src = url;
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    grab.current = { x: e.clientX - x, y: e.clientY - y };
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (grab.current) setPos({ x: e.clientX - grab.current.x, y: e.clientY - grab.current.y });
  };

  const send = async (kind: "save" | "remove") => {
    setBusy(kind);
    setError(null);
    try {
      let body: FormData | undefined;
      if (kind === "save") {
        if (!picked) return;
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = SAVED;
        const paint = canvas.getContext("2d");
        if (!paint) throw new Error("canvas");
        const k = SAVED / VIEW;
        paint.fillStyle = "#fff";
        paint.fillRect(0, 0, SAVED, SAVED);
        paint.drawImage(picked.img, (VIEW / 2 + x - width / 2) * k, (VIEW / 2 + y - height / 2) * k, width * k, height * k);
        const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, "image/jpeg", 0.9));
        if (!blob) throw new Error("blob");
        body = new FormData();
        body.append("file", blob, "avatar.jpg");
      }
      const supabase = createBrowserClient();
      const token = (await supabase.auth.getSession()).data.session?.access_token;
      if (!token) {
        setError("Сессия истекла. Войдите снова.");
        return;
      }
      const res = await fetch("/api/profile/avatar", { method: kind === "save" ? "POST" : "DELETE", headers: { Authorization: `Bearer ${token}` }, body });
      if (!res.ok) {
        setError((await res.json().catch(() => null))?.error ?? "Не получилось. Попробуйте ещё раз.");
        return;
      }
      // Новое фото записано на сервере: обновляем вход, чтобы его увидели страница и меню.
      const { data } = await supabase.auth.refreshSession();
      if (data.user) onSaved(data.user, kind === "save" ? "Фото обновлено" : "Фото убрано");
      onClose();
    } catch {
      setError("Не получилось. Проверьте связь и попробуйте ещё раз.");
    } finally {
      setBusy(null);
    }
  };

  return (
    <Sheet onClose={onClose} label="Фото профиля" locked={busy !== null}>
      <div className="hub-fade-in p-6">
        <h3 className="pr-10 text-[26px] leading-8 tracking-[-0.02em]" style={hubSerif}>
          Фото профиля
        </h3>
        <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-hidden onChange={choose} />

        <div className="mx-auto mt-5" style={{ width: VIEW, height: VIEW }}>
          {picked ? (
            <div onPointerDown={down} onPointerMove={move} onPointerUp={() => (grab.current = null)} onPointerCancel={() => (grab.current = null)} className="relative h-full w-full cursor-grab touch-none select-none overflow-hidden rounded-full active:cursor-grabbing" style={{ boxShadow: `0 0 0 1px ${SKIN.lineStrong}` }}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={picked.url} alt="Предпросмотр" draggable={false} className="absolute max-w-none" style={{ width, height, left: VIEW / 2 + x - width / 2, top: VIEW / 2 + y - height / 2 }} />
            </div>
          ) : (
            <button type="button" onClick={() => input.current?.click()} className={`flex h-full w-full flex-col items-center justify-center gap-2 overflow-hidden rounded-full transition-colors hover:bg-[#EEF1EF] ${RING}`} style={{ backgroundColor: SKIN.panel, boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }}>
              {current ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={current} alt="Нынешнее фото" referrerPolicy="no-referrer" className="h-full w-full object-cover" />
              ) : (
                <>
                  <ImageUp aria-hidden className="h-8 w-8" strokeWidth={1.4} />
                  <span className="text-[14px] font-semibold">Выбрать фото</span>
                </>
              )}
            </button>
          )}
        </div>

        {picked ? (
          <label className="mx-auto mt-4 flex max-w-[240px] items-center gap-3">
            <ZoomIn aria-hidden className="h-4 w-4 shrink-0" style={{ color: SKIN.muted }} />
            <input type="range" min={1} max={3} step={0.01} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} aria-label="Приблизить" className="w-full accent-[#6CC21F]" />
          </label>
        ) : null}

        {error ? (
          <p role="alert" className="mt-3 text-center text-[13.5px] font-medium" style={{ color: SKIN.empty }}>
            {error}
          </p>
        ) : null}

        {picked ? (
          <HubButton className="mt-5 w-full !h-12 !text-[15px]" onClick={() => void send("save")} disabled={busy !== null}>
            {busy === "save" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : null}
            {busy === "save" ? "Сохраняем…" : "Сохранить"}
          </HubButton>
        ) : (
          <HubButton className="mt-5 w-full !h-12 !text-[15px]" onClick={() => input.current?.click()}>
            <ImageUp aria-hidden className="h-4 w-4" />
            {current ? "Заменить фото" : "Выбрать файл"}
          </HubButton>
        )}
        {picked ? (
          <button type="button" onClick={() => input.current?.click()} disabled={busy !== null} className={`mt-1.5 flex h-10 w-full items-center justify-center rounded-full text-[13.5px] font-semibold hover:bg-[#F5F7F6] ${RING}`}>
            Другое фото
          </button>
        ) : current ? (
          <button type="button" onClick={() => void send("remove")} disabled={busy !== null} className={`mt-1.5 flex h-10 w-full items-center justify-center gap-2 rounded-full text-[13.5px] font-semibold hover:bg-[#FDEDEB] ${RING}`} style={{ color: SKIN.empty }}>
            {busy === "remove" ? <Loader2 aria-hidden className="h-4 w-4 animate-spin" /> : <Trash2 aria-hidden className="h-4 w-4" />}
            Убрать фото
          </button>
        ) : null}
      </div>
    </Sheet>
  );
}
