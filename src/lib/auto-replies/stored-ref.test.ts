import assert from "node:assert/strict";
import { it } from "node:test";
import { referencedShop, storedRef } from "./stored-ref";
import { wbConnectionError } from "../seller-hub/wb-token-info";

it("references cannot change owner, marketplace or address the agent vault", () => {
  const ref = storedRef("a", "main", "ozon");
  assert.equal(referencedShop(ref, "a", "ozon"), "main");
  assert.equal(referencedShop(ref, "b", "ozon"), null);
  assert.equal(referencedShop(ref, "a", "wildberries"), null);
  assert.equal(referencedShop(storedRef("a", "seller-hub", "wildberries"), "a", "wildberries"), null);
});

it("KARTO accepts personal and base credentials for verification and rejects test credentials", () => {
  const mock = (acc: number) => "a." + Buffer.from(JSON.stringify({ acc })).toString("base64url") + ".b";
  assert.equal(wbConnectionError(mock(3)), null);
  assert.equal(wbConnectionError("Bearer " + mock(3)), null);
  assert.ok(wbConnectionError("Bearer " + mock(2)));
  assert.equal(wbConnectionError(mock(1)), null);
});

it("does not persist draft credentials and removes legacy plaintext from the account cache", async () => {
  const { readAutoReplySecrets, writeAutoReplySecrets } = await import("./secrets-store");
  const memory = new Map<string, string>();
  const store = { getItem: (k: string) => memory.get(k), setItem: (k: string, v: string) => memory.set(k, v) };
  const before = ["window", "localStorage"].map(k => Object.getOwnPropertyDescriptor(globalThis, k));
  try {
    Object.defineProperty(globalThis, "window", { value: {}, configurable: true });
    Object.defineProperty(globalThis, "localStorage", { value: store, configurable: true });
    const ref = storedRef("u", "main", "ozon");
    const data = { version: 1 as const, tokens: { a: "fake-plaintext", b: ref }, updatedAt: "" };
    writeAutoReplySecrets("u", data);
    assert.deepEqual(readAutoReplySecrets("u").tokens, { b: ref });
    assert.ok(![...memory.values()].join("").includes("fake-plaintext"));
    store.setItem("karto-auto-replies-secrets-v1:u", JSON.stringify(data));
    assert.deepEqual(readAutoReplySecrets("u").tokens, { b: ref });
    assert.ok(![...memory.values()].join("").includes("fake-plaintext"));
  } finally {
    ["window", "localStorage"].forEach((k, i) => {
      if (before[i]) Object.defineProperty(globalThis, k, before[i]!);
      else Reflect.deleteProperty(globalThis, k);
    });
  }
});
