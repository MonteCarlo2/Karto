import { createServerClient } from "@/lib/supabase/server";
import { sellerHubSecretsKey } from "@/lib/seller-hub/wb-token";
import { openSandboxToken } from "@/lib/services/wildberries/sandbox-vault";
import { supabaseSandboxSecretStore } from "@/lib/services/wildberries/sandbox-vault-store";
import { createWildberriesSandboxFetch } from "@/lib/services/wildberries/sandbox-transport";
import { loadSandboxCatalog } from "@/lib/services/wildberries/sandbox-catalog";

let cache: { until: number; snapshot: Awaited<ReturnType<typeof loadSandboxCatalog>> } | null = null;
let pending: Promise<Awaited<ReturnType<typeof loadSandboxCatalog>>> | null = null;

export async function getDemoWbCatalog() {
  if (process.env.NODE_ENV === "production") throw new Error("Sandbox preview disabled");
  if (cache && cache.until > Date.now()) return cache.snapshot;
  if (!pending) pending = (async () => {
    const client = createServerClient();
    const { data, error } = await client.from("seller_hub_demo_secrets").select("owner_id").order("updated_at", { ascending: false }).limit(1).maybeSingle();
    if (error || !data?.owner_id) throw new Error("missing");
    const secret = sellerHubSecretsKey();
    if (!secret) throw new Error("missing");
    const token = await openSandboxToken(data.owner_id, secret, supabaseSandboxSecretStore(client));
    if (!token) throw new Error("missing");
    const snapshot = await loadSandboxCatalog(createWildberriesSandboxFetch(token));
    cache = { until: Date.now() + 60_000, snapshot };
    return snapshot;
  })().finally(() => { pending = null; });
  return pending;
}
