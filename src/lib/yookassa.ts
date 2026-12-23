/** Запросы к ЮKassa с сервера. Ключи только из окружения. */

const API = "https://api.yookassa.ru/v3";

export type YooPayment = {
  id: string;
  status: string;
  test?: boolean;
  captured_at?: string;
  amount?: { value?: string; currency?: string };
  metadata?: Record<string, unknown>;
  payment_method?: {
    id?: string;
    type?: string;
    saved?: boolean;
    card?: { first6?: string; last4?: string; expiry_month?: string; expiry_year?: string; card_type?: string; issuer_name?: string };
    account_number?: string;
    phone?: string;
  };
  confirmation?: { confirmation_url?: string };
  created_at?: string;
  /** Сколько по платежу уже вернули. */
  refunded_amount?: { value?: string; currency?: string };
};

/** Вернули ли всю сумму платежа. */
export const refundedInFull = (p: Pick<YooPayment, "amount" | "refunded_amount">) => {
  const paid = Number(p.amount?.value ?? 0);
  return paid > 0 && Number(p.refunded_amount?.value ?? 0) >= paid;
};

function authHeader(): string | null {
  const shop = process.env.YOOKASSA_SHOP_ID?.trim();
  const key = process.env.YOOKASSA_SECRET_KEY?.trim();
  return shop && key ? `Basic ${Buffer.from(`${shop}:${key}`).toString("base64")}` : null;
}

export const yooConfigured = () => authHeader() != null;
export const yooTestMode = () => process.env.YOOKASSA_TEST_MODE === "1" || Boolean(process.env.YOOKASSA_SECRET_KEY?.trim().startsWith("test_"));

async function call<T>(path: string, init: { method: "GET" | "POST"; body?: unknown; idempotenceKey?: string }): Promise<{ ok: true; data: T } | { ok: false; error: string }> {
  const auth = authHeader();
  if (!auth) return { ok: false, error: "not_configured" };
  try {
    const res = await fetch(`${API}${path}`, {
      method: init.method,
      headers: { Authorization: auth, ...(init.body ? { "Content-Type": "application/json" } : {}), ...(init.idempotenceKey ? { "Idempotence-Key": init.idempotenceKey } : {}) },
      ...(init.body ? { body: JSON.stringify(init.body) } : {}),
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      const text = (await res.text()).slice(0, 300);
      console.error("[yookassa]", path, res.status, text);
      return { ok: false, error: text || String(res.status) };
    }
    return { ok: true, data: (await res.json()) as T };
  } catch (e) {
    console.error("[yookassa]", path, e);
    return { ok: false, error: "network" };
  }
}

export const getPayment = (id: string) => call<YooPayment>(`/payments/${encodeURIComponent(id)}`, { method: "GET" });
export const capturePayment = (id: string, amount: { value?: string; currency?: string } | undefined) => call<YooPayment>(`/payments/${encodeURIComponent(id)}/capture`, { method: "POST", body: { amount: { value: amount?.value ?? "0", currency: amount?.currency ?? "RUB" } }, idempotenceKey: `cap-${id}`.slice(0, 64) });
export const createPayment = (body: unknown, idempotenceKey: string) => call<YooPayment>("/payments", { method: "POST", body, idempotenceKey });
export const refundPayment = (paymentId: string, amountRub: number) => call<{ id: string }>("/refunds", { method: "POST", body: { payment_id: paymentId, amount: { value: amountRub.toFixed(2), currency: "RUB" } }, idempotenceKey: `refund-${paymentId}`.slice(0, 64) });
