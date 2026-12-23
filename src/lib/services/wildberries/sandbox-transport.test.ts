import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { createWildberriesSandboxFetch, wildberriesSandboxUrl } from "./sandbox-transport";

function token(acc: number) {
  return `${Buffer.from('{}').toString('base64url')}.${Buffer.from(JSON.stringify({ acc })).toString('base64url')}.signature`;
}

describe("WB sandbox transport", () => {
  it("направляет запросы только на официальную песочницу с тем же путём", () => {
    assert.equal(wildberriesSandboxUrl("https://content-api.wildberries.ru/content/v2/get/cards/list?limit=10").href, "https://content-api-sandbox.wildberries.ru/content/v2/get/cards/list?limit=10");
  });
  it("блокирует категории без песочницы, посторонние адреса и небезопасный протокол", () => {
    for (const url of ["https://seller-analytics-api.wildberries.ru/api", "https://example.com", "http://content-api.wildberries.ru/path", "https://content-api.wildberries.ru:444/path", "https://content-api.wildberries.ru.evil.example/"]) assert.throws(() => wildberriesSandboxUrl(url));
  });
  it("отклоняет боевой токен до отправки запроса", () => {
    assert.throws(() => createWildberriesSandboxFetch(token(1)));
    assert.throws(() => createWildberriesSandboxFetch(token(3)));
  });
  it("не пересылает куки, заменяет заголовок авторизации и запрещает перенаправления", async () => {
    let called = false;
    const fake: typeof fetch = async (input, init) => {
      called = true;
      assert.equal(String(input), "https://advert-api-sandbox.wildberries.ru/adv/v1/promotion/count");
      assert.equal(new Headers(init?.headers).get("cookie"), null);
      assert.equal(new Headers(init?.headers).get("authorization"), `Bearer ${token(2)}`);
      assert.equal(init?.redirect, "error");
      assert.equal(init?.credentials, "omit");
      return new Response("{}");
    };
    const sandbox = createWildberriesSandboxFetch(token(2), fake);
    await sandbox("https://advert-api.wildberries.ru/adv/v1/promotion/count", { headers: { Cookie: "private", Authorization: "wrong" } });
    assert.equal(called, true);
  });
});
