"use client";

import { useEffect, useRef } from "react";
import { Trash2, X } from "lucide-react";
import { hubSans } from "./hub-ui";

export function ClearHistoryDialog({ busy, error, onClose, onConfirm }: { busy: boolean; error: string; onClose: () => void; onConfirm: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    dialog?.showModal();
    return () => { if (dialog?.open) dialog.close(); };
  }, []);
  return (
    <dialog ref={ref} aria-labelledby="clear-history-title" aria-describedby="clear-history-description" onCancel={(event) => { event.preventDefault(); if (!busy) onClose(); }} onClick={(event) => { if (event.target === event.currentTarget && !busy) onClose(); }} className="m-auto w-[min(440px,calc(100vw-32px))] rounded-[24px] border border-[#dce5dc] bg-white p-0 text-[#172b1f] shadow-[0_30px_90px_rgba(7,34,18,0.2)] backdrop:bg-[#07190c]/45" style={hubSans}>
      <div className="p-6 sm:p-7">
        <div className="flex items-start justify-between gap-4">
          <span className="grid h-11 w-11 place-items-center rounded-2xl bg-[#f2f5ed] text-[#315d46]"><Trash2 size={19} aria-hidden="true" /></span>
          <button type="button" aria-label="Закрыть" disabled={busy} onClick={onClose} className="grid h-9 w-9 place-items-center rounded-full hover:bg-[#f2f5ed] focus-visible:outline-2 focus-visible:outline-[#315d46]"><X size={19} /></button>
        </div>
        <h2 id="clear-history-title" className="mt-5 text-[22px] font-semibold leading-tight">Очистить историю чатов?</h2>
        <p id="clear-history-description" className="mt-2 text-[15px] leading-6 text-[#58685e]">Диалоги исчезнут из списка истории. Принятые планы и задачи сохранятся.</p>
        {error ? <p role="alert" className="mt-3 text-sm text-[#a3261b]">{error}</p> : null}
        <div className="mt-6 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button type="button" disabled={busy} onClick={onClose} className="min-h-11 rounded-full border border-[#d4dfd3] px-5 text-sm font-semibold hover:bg-[#f5f7f2]">Отмена</button>
          <button type="button" disabled={busy} onClick={onConfirm} className="min-h-11 rounded-full bg-[#173e2d] px-5 text-sm font-semibold text-white hover:bg-[#26583c] disabled:opacity-50">{busy ? "Очищаем…" : "Очистить историю"}</button>
        </div>
      </div>
    </dialog>
  );
}
