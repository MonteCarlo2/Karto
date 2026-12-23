"use client";

import { useEffect, useState } from "react";
import type { User } from "@supabase/supabase-js";
import { KeyRound, LogOut, Pencil, Send, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { DeleteAccountConfirmDialog } from "@/components/profile/delete-account-confirm-dialog";
import { ConfirmSheet } from "@/components/seller-hub/hub-account-pay-ui";
import { SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import { accountDeletionBlockedMessageRu, type AccountDeletionStatus } from "@/lib/account/deletion-policy";
import { clearUserLocalAppData } from "@/lib/clear-user-local-data";
import { createBrowserClient } from "@/lib/supabase/client";
import { PasswordSheet } from "./password-sheet";
import { Action, On, Row, Section, Tile } from "./parts";

/**
 * «Вход и безопасность» и «Выход и удаление».
 * Привязывать Яндекс отдельно нечем и не нужно: вход через него открывает аккаунт с той же почтой.
 * С другой почтой он завёл бы новый аккаунт, поэтому кнопки «Подключить» здесь нет.
 */

async function token(): Promise<string | null> {
  const { data } = await createBrowserClient().auth.getSession();
  return data.session?.access_token ?? null;
}

const isYandex = (user: User) => user.user_metadata?.provider === "yandex" || user.app_metadata?.provider === "yandex" || Boolean(user.identities?.some((i) => i.provider === "yandex"));

export function SecuritySection({ user, notify }: { user: User; notify: (message: string, kind: "success" | "error") => void }) {
  const [password, setPassword] = useState(false);
  const [sending, setSending] = useState(false);
  const email = user.email ?? "";
  const yandex = isYandex(user);

  // Аккаунт, заведённый через Яндекс, пароля не имеет: задать его можно по ссылке из письма.
  const sendLink = async () => {
    setSending(true);
    try {
      const { error } = await createBrowserClient().auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/reset-password` });
      notify(error ? "Не получилось отправить письмо. Попробуйте через минуту." : `Письмо со ссылкой отправили на ${email}`, error ? "error" : "success");
    } catch {
      notify("Нет связи. Попробуйте ещё раз.", "error");
    } finally {
      setSending(false);
    }
  };

  return (
    <Section id="security" title="Вход и безопасность" sub="Чем вы открываете свой аккаунт.">
      <Row tile={<Tile icon={KeyRound} />} title="Пароль" sub={yandex ? "Вы входите через Яндекс. Пароль можно задать по письму." : "Для входа по почте"}>
        {yandex ? (
          <Action icon={Send} disabled={sending} onClick={() => void sendLink()}>
            {sending ? "Отправляем…" : "Задать"}
          </Action>
        ) : (
          <Action icon={Pencil} onClick={() => setPassword(true)}>
            Изменить
          </Action>
        )}
      </Row>
      <Row
        // Только сам знак, без подложки: у картинки свои поля, поэтому она чуть больше соседних квадратов.
        // eslint-disable-next-line @next/next/no-img-element
        tile={<img src="/yandex-logo.png" alt="" width={56} height={56} className="-m-1 h-14 w-14 shrink-0" />}
        title="Яндекс ID"
        sub={yandex ? "Вход одной кнопкой" : `Кнопка «Яндекс» на входе откроет этот аккаунт, если почта в Яндексе ${email}`}
      >
        {yandex ? <On text="Подключён" /> : null}
      </Row>
      {password ? <PasswordSheet email={email} onClose={() => setPassword(false)} onDone={() => notify("Пароль изменён", "success")} /> : null}
    </Section>
  );
}

export function LeaveSection({ user, notify }: { user: User; notify: (message: string, kind: "success" | "error") => void }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);
  const [asking, setAsking] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [deletion, setDeletion] = useState<AccountDeletionStatus | null>(null);

  useEffect(() => {
    let off = false;
    void (async () => {
      try {
        const access = await token();
        if (!access) return;
        const res = await fetch("/api/profile/delete-account", { headers: { Authorization: `Bearer ${access}` } });
        const data = await res.json();
        if (off || !res.ok) return;
        setDeletion({ allowed: Boolean(data.allowed), daysRemaining: Number(data.daysRemaining ?? 0), unlockAt: typeof data.unlockAt === "string" ? data.unlockAt : null, accountCreatedAt: typeof data.accountCreatedAt === "string" ? data.accountCreatedAt : null, minAccountAgeDays: Number(data.minAccountAgeDays ?? 14) });
      } catch {
        /* срок проверит само окно удаления */
      }
    })();
    return () => {
      off = true;
    };
  }, []);

  const signOut = async () => {
    const { error } = await createBrowserClient().auth.signOut();
    if (error) {
      notify("Не получилось выйти. Попробуйте ещё раз.", "error");
      return;
    }
    router.push("/");
  };

  const remove = async (confirmPhrase: string) => {
    setDeleting(true);
    setDeleteError(null);
    try {
      const access = await token();
      if (!access) {
        setDeleteError("Сессия истекла. Войдите снова и повторите попытку.");
        return;
      }
      const res = await fetch("/api/profile/delete-account", { method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${access}` }, credentials: "include", body: JSON.stringify({ confirmPhrase }) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.success) {
        setDeleteError(data?.error || "Не удалось удалить профиль");
        return;
      }
      clearUserLocalAppData(user.id);
      await createBrowserClient().auth.signOut();
      setAsking(false);
      router.push("/");
    } catch {
      setDeleteError("Не удалось удалить профиль. Попробуйте позже.");
    } finally {
      setDeleting(false);
    }
  };

  const blocked = deletion != null && !deletion.allowed;

  return (
    <Section id="leave" title="Выход и удаление" sub="Выйти можно в любой момент, удаление не отменить.">
      <Row tile={<Tile icon={LogOut} />} title="Выйти из аккаунта" sub="Только на этом устройстве, данные останутся">
        <Action icon={LogOut} onClick={() => setLeaving(true)}>
          Выйти
        </Action>
      </Row>
      <Row
        tile={<Tile icon={Trash2} tone="danger" />}
        title="Удалить аккаунт"
        sub={blocked ? <span style={{ color: SKIN.low }}>{accountDeletionBlockedMessageRu(deletion.daysRemaining, deletion.unlockAt)}</span> : "Навсегда, вместе с брендом, проектами и подпиской"}
      >
        <Action
          danger
          icon={Trash2}
          onClick={() => {
            setDeleteError(null);
            setAsking(true);
          }}
        >
          Удалить
        </Action>
      </Row>

      {leaving ? <ConfirmSheet title="Выйти из аккаунта?" lines={["Данные и тариф останутся.", "Чтобы вернуться, войдите снова."]} keep="Остаться" act="Выйти" onAct={() => void signOut()} onClose={() => setLeaving(false)} /> : null}
      <DeleteAccountConfirmDialog
        open={asking}
        email={user.email ?? ""}
        deleting={deleting}
        error={deleteError}
        deletionStatus={deletion}
        onClose={() => {
          if (!deleting) setAsking(false);
        }}
        onConfirm={remove}
      />
    </Section>
  );
}
