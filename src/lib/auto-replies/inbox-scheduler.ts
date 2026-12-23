/**
 * Фоновый планировщик для TimeWebCloud и других VPS без Vercel Cron.
 * Запускается из instrumentation.ts при старте Node-сервера.
 */
const INTERVAL_MS = 60 * 1000;
const STARTUP_DELAY_MS = 5_000;

declare global {
  // eslint-disable-next-line no-var
  var __kartoAutoReplyCronStarted: boolean | undefined;
}

export function startAutoReplyBackgroundScheduler() {
  if (globalThis.__kartoAutoReplyCronStarted) return;
  globalThis.__kartoAutoReplyCronStarted = true;

  const isDev = process.env.NODE_ENV === "development";
  const explicitlyOff = process.env.AUTO_REPLY_CRON === "0" || process.env.AUTO_REPLY_CRON === "false";
  const hasServiceRole = Boolean(process.env.SUPABASE_SERVICE_ROLE_KEY?.trim());

  /**
   * Фоновый cron: в продакшене включён, в dev выключен по умолчанию (включить: AUTO_REPLY_CRON=1).
   * Локальный сервер смотрит в ту же боевую базу и стал бы вторым исполнителем: двойные попытки отправки и списания.
   */
  const devOptIn = process.env.AUTO_REPLY_CRON === "1" || process.env.AUTO_REPLY_CRON === "true";
  const enabled = hasServiceRole && !explicitlyOff && (!isDev || devOptIn);

  if (!enabled) {
    console.info(
      "[auto-reply] background scheduler off (нужен SUPABASE_SERVICE_ROLE_KEY; в dev он выключен, включить: AUTO_REPLY_CRON=1)"
    );
    return;
  }

  if (isDev) {
    console.info("[auto-reply] background scheduler on in dev (every 1 min)");
  }

  console.info("[auto-reply] background scheduler started (every 1 min, first tick in 5s)");

  let running = false;

  const tick = async () => {
    if (running) return;
    if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) return;
    if (!process.env.SUPABASE_URL?.trim() && !process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) {
      return;
    }
    running = true;
    try {
      const { createServerClient } = await import("@/lib/supabase/server");
      const { processAutoReplyInboxCron } = await import("@/lib/auto-replies/inbox-sync-cron");
      const { processDueAutoReplyRenewals } = await import("@/lib/auto-replies-billing");
      const supabase = createServerClient();
      const [inbox, renew] = await Promise.all([
        processAutoReplyInboxCron(supabase),
        processDueAutoReplyRenewals(supabase),
      ]);
      if (inbox.concurrentSkip) {
        console.info("[auto-reply] background tick skipped (previous run still active)");
        return;
      }
      const payload = { inbox, renew, at: new Date().toISOString() };
      console.info("[auto-reply] background tick", payload);
      await recordCronHeartbeat(payload);
      const { runTariffBilling } = await import("@/lib/seller-hub/tariffs/billing-server");
      await runTariffBilling(supabase);
    } catch (e) {
      console.error("[auto-reply] background tick failed", e);
    } finally {
      running = false;
    }
  };

  setTimeout(() => void tick(), STARTUP_DELAY_MS);
  setInterval(() => void tick(), INTERVAL_MS);
}

async function recordCronHeartbeat(payload: Record<string, unknown>) {
  try {
    const { createServerClient } = await import("@/lib/supabase/server");
    const supabase = createServerClient();
    const now = new Date().toISOString();
    await supabase.from("auto_reply_cron_heartbeats").upsert({
      id: "inbox",
      last_tick_at: now,
      last_result: payload,
      updated_at: now,
    });
  } catch (e) {
    console.warn("[auto-reply] heartbeat write failed (apply migration 20260603?)", e);
  }
}
