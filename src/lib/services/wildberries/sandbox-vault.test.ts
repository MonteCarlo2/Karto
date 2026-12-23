import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { openSandboxToken, saveSandboxToken, type SandboxSecretStore } from "./sandbox-vault";

const now = Date.parse("2026-12-18T00:00:00Z");
function token(acc: number, exp = Math.floor(now / 1000) + 3600) {
  return `${Buffer.from("{}").toString("base64url")}.${Buffer.from(JSON.stringify({ acc, exp })).toString("base64url")}.signature`;
}
function store() {
  const rows = new Map<string, { ciphertext: string; expiresAt: string }>();
  const db: SandboxSecretStore = {
    async read(id) { return rows.get(id) ?? null; },
    async write(id, row) { rows.set(id, row); },
  };
  return { rows, db };
}
describe("зашифрованный токен песочницы", () => {
  it("сохраняет только шифротекст и открывает его только с правильным ключом и владельцем", async () => {
    const { rows, db } = store();
    await saveSandboxToken("owner", token(2), "fake-secret", db, async () => {}, now);
    const row = rows.get("owner")!;
    assert.ok(!row.ciphertext.includes(token(2)));
    assert.equal(await openSandboxToken("owner", "fake-secret", db, now), token(2));
    await assert.rejects(openSandboxToken("owner", "wrong-key", db, now));
    rows.set("other", row);
    await assert.rejects(openSandboxToken("other", "fake-secret", db, now));
  });
  it("не сохраняет рабочие и просроченные токены и не заменяет ключ при ошибке WB", async () => {
    const { rows, db } = store();
    await saveSandboxToken("owner", token(2), "fake-secret", db, async () => {}, now);
    const original = rows.get("owner");
    await assert.rejects(saveSandboxToken("owner", token(1), "fake-secret", db, async () => {}, now));
    await assert.rejects(saveSandboxToken("owner", token(2, 1), "fake-secret", db, async () => {}, now));
    await assert.rejects(saveSandboxToken("owner", token(2), "fake-secret", db, async () => { throw new Error("WB unavailable"); }, now));
    assert.equal(rows.get("owner"), original);
    assert.equal(await openSandboxToken("owner", "fake-secret", db, now + 3601_000), null);
  });
  it("обнаруживает повреждение шифротекста", async () => {
    const { rows, db } = store();
    await saveSandboxToken("owner", token(2), "fake-secret", db, async () => {}, now);
    const row = rows.get("owner")!;
    const pieces = row.ciphertext.split(".");
    pieces[2] = Buffer.alloc(16).toString("base64");
    rows.set("owner", { ...row, ciphertext: pieces.join(".") });
    await assert.rejects(openSandboxToken("owner", "fake-secret", db, now));
  });
});
