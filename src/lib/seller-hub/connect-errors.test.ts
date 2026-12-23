import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { connectError } from "./connect-errors";

describe("ошибки подключения", () => {
  it("отвергнутый токен ведёт к инструкции и не говорит про отзывы", () => {
    const e = connectError("Токен не принят Wildberries. Проверьте, что у токена есть доступ к «Отзывы и вопросы».");
    assert.equal(e.title, "Wildberries не принял токен");
    assert.equal(e.fix, "guide");
    assert.doesNotMatch(e.text, /отзыв/i);
  });

  it("нехватка прав, лимит и обрыв связи различаются", () => {
    assert.equal(connectError("Недостаточно прав у API-токена для работы с отзывами.").title, "Токену не хватает доступа");
    assert.equal(connectError("Wildberries временно ограничил запросы. Подождите.").fix, "retry");
    assert.equal(connectError("The operation was aborted.").title, "Нет ответа");
    assert.equal(connectError("Failed to fetch").title, "Нет ответа");
  });

  it("английские и технические тексты не показываются", () => {
    for (const raw of ["TypeError: x is undefined", "Wildberries API вернул 502", "", null]) {
      assert.doesNotMatch(connectError(raw).text, /[a-z]{4,}/i);
    }
  });

  it("своё русское объяснение остаётся", () => {
    assert.equal(connectError("Сервер пока не успел обновить данные.").text, "Сервер пока не успел обновить данные.");
  });
});
