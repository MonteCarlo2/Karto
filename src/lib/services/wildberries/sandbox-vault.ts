import { createCipheriv, createDecipheriv, randomBytes, scryptSync } from "node:crypto";
import { detectWildberriesTokenType } from "./token-meta";
import { wbTokenExpiresAt } from "@/lib/seller-hub/wb-token";

// Хранилище демо намеренно не использует таблицу и ключи кабинетов продавцов.
export type SandboxSecretStore = {
  read(ownerId: string): Promise<{ ciphertext: string; expiresAt: string } | null>;
  write(ownerId: string, row: { ciphertext: string; expiresAt: string }): Promise<void>;
};

function key(secret: string): Buffer {
  if (!secret.trim()) throw new Error("Ключ шифрования демо не настроен.");
  return scryptSync(secret, "karto-wb-sandbox-v1", 32);
}

/** Проверка подлинности токена выполняется WB до сохранения; локальный JWT ей не является. */
export async function saveSandboxToken(
  ownerId: string, token: string, secret: string, store: SandboxSecretStore,
  verify: (token: string) => Promise<void>, now = Date.now(),
): Promise<{ expiresAt: string }> {
  const clean = token.replace(/^Bearer\s+/i, "").trim();
  if (!ownerId || detectWildberriesTokenType(clean) !== "test") throw new Error("Нужен тестовый токен Wildberries.");
  const expiresAt = wbTokenExpiresAt(clean);
  if (!expiresAt || Date.parse(expiresAt) <= now) throw new Error("Срок тестового токена истёк или не указан.");
  // Проверка до записи: прежнее подключение остаётся при ошибке WB.
  await verify(clean);
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(secret), iv);
  cipher.setAAD(Buffer.from(`karto-wb-sandbox-v1:${ownerId}`));
  const encrypted = Buffer.concat([cipher.update(clean, "utf8"), cipher.final()]);
  const ciphertext = ["v1", iv.toString("base64"), cipher.getAuthTag().toString("base64"), encrypted.toString("base64")].join(".");
  await store.write(ownerId, { ciphertext, expiresAt });
  return { expiresAt };
}

/** Вызывается исключительно на сервере; полученный токен нельзя возвращать клиенту. */
export async function openSandboxToken(ownerId: string, secret: string, store: SandboxSecretStore, now = Date.now()): Promise<string | null> {
  const row = await store.read(ownerId);
  if (!row || !Number.isFinite(Date.parse(row.expiresAt)) || Date.parse(row.expiresAt) <= now) return null;
  const [version, iv, tag, data, extra] = row.ciphertext.split(".");
  if (version !== "v1" || !iv || !tag || !data || extra) throw new Error("Не удалось открыть тестовое подключение.");
  const decipher = createDecipheriv("aes-256-gcm", key(secret), Buffer.from(iv, "base64"));
  decipher.setAAD(Buffer.from(`karto-wb-sandbox-v1:${ownerId}`));
  decipher.setAuthTag(Buffer.from(tag, "base64"));
  const token = Buffer.concat([decipher.update(Buffer.from(data, "base64")), decipher.final()]).toString("utf8");
  const expiration = wbTokenExpiresAt(token);
  if (detectWildberriesTokenType(token) !== "test" || !expiration || Date.parse(expiration) <= now) return null;
  return token;
}
