import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { loadSandboxCatalog } from "./sandbox-catalog";

describe("каталог песочницы WB", () => {
  it("преобразует тестовые карточки в настоящий формат каталога", async () => {
    const result = await loadSandboxCatalog(async (url, init) => {
      assert.equal(String(url), "https://content-api.wildberries.ru/content/v2/get/cards/list");
      assert.equal(init?.method, "POST");
      return Response.json({ cards: [{ nmID: 123, vendorCode: "demo-1", title: "Тестовый товар", brand: "Тест" }] });
    });
    assert.equal(result.items[0]?.externalId, "123");
    assert.equal(result.items[0]?.title, "Тестовый товар");
  });
  it("не превращает ошибку доступа в пустой каталог", async () => {
    await assert.rejects(() => loadSandboxCatalog(async () => new Response(null, { status: 403 })), /токен не принят/i);
  });
  it("отклоняет повреждённый ответ", async () => {
    await assert.rejects(() => loadSandboxCatalog(async () => Response.json({})), /непонятный ответ/i);
  });
});
