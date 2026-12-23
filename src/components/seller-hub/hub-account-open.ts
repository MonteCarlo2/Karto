/** Просьба открыть «Кабинет и API» сразу на нужном разделе: переживает переход между страницами агента. */
const KEY = "karto.hub.open-account";
export const ACCOUNT_OPEN_EVENT = "karto:open-account";

export type AccountEntry = "connect" | "billing" | "notify";

export function requestAccountSection(section: AccountEntry): void {
  try {
    window.sessionStorage.setItem(KEY, section);
  } catch {
    /* без хранилища откроются обычные настройки */
  }
  window.dispatchEvent(new Event(ACCOUNT_OPEN_EVENT));
}

export function takeAccountRequest(): AccountEntry | null {
  try {
    const section = window.sessionStorage.getItem(KEY);
    window.sessionStorage.removeItem(KEY);
    return section === "connect" || section === "billing" || section === "notify" ? section : null;
  } catch {
    return null;
  }
}
