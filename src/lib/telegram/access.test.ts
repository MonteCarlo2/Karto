import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { assistantAllowed } from "./access";

describe("помощник в Telegram открыт только тем, кому открыт Seller Hub", () => {
  it("доступен связанному аккаунту KARTO", () => {
    assert.equal(assistantAllowed("customer-9"), true);
  });
  it("требует связанного аккаунта", () => {
    assert.equal(assistantAllowed(""), false);
  });
});
