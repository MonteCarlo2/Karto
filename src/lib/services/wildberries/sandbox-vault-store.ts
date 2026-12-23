import type { SupabaseClient } from "@supabase/supabase-js";
import type { SandboxSecretStore } from "./sandbox-vault";

/** Только серверный клиент service_role; ownerId должен определяться сервером. */
export function supabaseSandboxSecretStore(client: SupabaseClient): SandboxSecretStore {
  return {
    async read(ownerId) {
      const { data, error } = await client.from("seller_hub_demo_secrets")
        .select("token_ciphertext,expires_at").eq("owner_id", ownerId).maybeSingle();
      if (error) throw new Error("Не удалось прочитать тестовое подключение.");
      if (!data) return null;
      return { ciphertext: data.token_ciphertext, expiresAt: data.expires_at };
    },
    async write(ownerId, row) {
      const { error } = await client.from("seller_hub_demo_secrets").upsert({
        owner_id: ownerId, token_ciphertext: row.ciphertext, expires_at: row.expiresAt,
        updated_at: new Date().toISOString(),
      }, { onConflict: "owner_id" });
      if (error) throw new Error("Не удалось сохранить тестовое подключение.");
    },
  };
}
