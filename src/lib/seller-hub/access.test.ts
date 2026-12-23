import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { isSellerHubAllowed, sellerHubAllowedIds } from "./access";

describe("доступ к Агенту", () => {
  it("доступен авторизованным пользователям в любом окружении", () => {
    assert.equal(isSellerHubAllowed("u1", { NODE_ENV: "production" }), true);
    assert.equal(isSellerHubAllowed("u2", { NODE_ENV: "production", SELLER_HUB_ALLOWED_USER_IDS: "u1" }), true);
    assert.equal(isSellerHubAllowed("u3", { NODE_ENV: "development" }), true);
  });
  it("не считает пустой идентификатор авторизацией", () => {
    assert.equal(isSellerHubAllowed("", { NODE_ENV: "production" }), false);
  });
  it("сохраняет разбор ранее настроенного списка", () => {
    assert.deepEqual(sellerHubAllowedIds({ SELLER_HUB_ALLOWED_USER_IDS: " u1, u2,," }), ["u1", "u2"]);
  });
});
