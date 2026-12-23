"use client";

import { type FormEvent, useState } from "react";
import { Loader2, Lock, Trash2, X } from "lucide-react";
import { Field, Tile } from "@/components/profile/account/parts";
import { Sheet } from "@/components/seller-hub/hub-account-pay-ui";
import { HubButton, hubSerif } from "@/components/seller-hub/hub-ui";
import { RING, SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import type { AccountDeletionStatus } from "@/lib/account/deletion-policy";
import { accountDeletionBlockedMessageRu, daysLabelRu } from "@/lib/account/deletion-policy";

type DeleteAccountConfirmDialogProps = {
  open: boolean;
  email: string;
  deleting: boolean;
  error: string | null;
  deletionStatus: AccountDeletionStatus | null;
  onClose: () => void;
  onConfirm: (confirmPhrase: string) => void | Promise<void>;
};

const CONFIRM_PHRASE = "УДАЛИТЬ";

const LOST = ["Бренд, проекты и история", "Подписка, остатки и баланс ответов", "Настройки автоответов и подключения"];

export function DeleteAccountConfirmDialog({ open, ...props }: DeleteAccountConfirmDialogProps) {
  // Окно создаётся заново на каждое открытие, поэтому поле всегда пустое.
  return open ? <Body {...props} /> : null;
}

function Body({ email, deleting, error, deletionStatus, onClose, onConfirm }: Omit<DeleteAccountConfirmDialogProps, "open">) {
  const [phrase, setPhrase] = useState("");
  const blocked = deletionStatus != null && !deletionStatus.allowed;
  const ready = phrase.trim().toUpperCase() === CONFIRM_PHRASE;
  const title = blocked ? "Удаление пока недоступно" : "Удалить аккаунт навсегда?";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (ready && !deleting) void onConfirm(CONFIRM_PHRASE);
  };

  return (
    <Sheet onClose={onClose} label={title} width={440} locked={deleting}>
      <form onSubmit={submit} className="hub-fade-in p-6">
        <Tile icon={blocked ? Lock : Trash2} tone={blocked ? "plain" : "danger"} />
        <h3 className="mt-4 text-[27px] leading-8 tracking-[-0.022em] [text-wrap:balance]" style={hubSerif}>
          {title}
        </h3>

        {blocked ? (
          <>
            <p className="mt-2 text-[14.5px] leading-[21px]" style={{ color: SKIN.muted }}>
              {accountDeletionBlockedMessageRu(deletionStatus.daysRemaining, deletionStatus.unlockAt)}
            </p>
            {deletionStatus.daysRemaining > 0 ? (
              <p className="mt-3 text-[14px] font-semibold">
                Осталось: {deletionStatus.daysRemaining} {daysLabelRu(deletionStatus.daysRemaining)}
              </p>
            ) : null}
            <HubButton className="mt-5 w-full !h-12 !text-[15px]" onClick={onClose}>
              Понятно
            </HubButton>
          </>
        ) : (
          <>
            <p className="mt-1 break-words text-[14px]" style={{ color: SKIN.muted }}>
              {email}
            </p>
            <ul className="mt-4 space-y-2.5 rounded-[16px] p-4" style={{ backgroundColor: SKIN.panel }}>
              {LOST.map((line) => (
                <li key={line} className="flex items-start gap-2.5 text-[14px] leading-5">
                  <X aria-hidden className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2.6} style={{ color: SKIN.empty }} />
                  {line}
                </li>
              ))}
            </ul>
            <p className="mt-3 text-[12.5px] leading-[18px]" style={{ color: SKIN.muted }}>
              Новая регистрация с той же почтой не вернёт стартовые бонусы.
            </p>
            <div className="mt-4">
              <Field label={`Чтобы подтвердить, напишите ${CONFIRM_PHRASE}`} value={phrase} disabled={deleting} autoComplete="off" spellCheck={false} placeholder={CONFIRM_PHRASE} onChange={(e) => setPhrase(e.target.value)} />
            </div>
            {error ? (
              <p role="alert" className="mt-3 text-[13.5px] font-medium" style={{ color: SKIN.empty }}>
                {error}
              </p>
            ) : null}
            <HubButton className="mt-5 w-full !h-12 !text-[15px]" onClick={onClose} disabled={deleting}>
              Оставить аккаунт
            </HubButton>
            <button type="submit" disabled={!ready || deleting} className={`mt-2 flex h-12 w-full items-center justify-center gap-2 rounded-full text-[14.5px] font-semibold transition-[background-color,color,box-shadow] duration-150 disabled:cursor-not-allowed ${ready ? "bg-[#B3261E] text-white hover:bg-[#9C1F18]" : "bg-white text-[#B3261E]/45 shadow-[inset_0_0_0_1px_#F0C3BE]"} ${RING}`}>
              {deleting ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden /> : <Trash2 className="h-4 w-4" aria-hidden />}
              {deleting ? "Удаляем…" : "Удалить навсегда"}
            </button>
          </>
        )}
      </form>
    </Sheet>
  );
}
