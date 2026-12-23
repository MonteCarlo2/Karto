import assert from "node:assert/strict";
import { describe, it } from "node:test";
import { readWbTokenInfo, WB_CATEGORIES } from "./wb-token-info";

const make = (payload: Record<string, unknown>) => `aaa.${Buffer.from(JSON.stringify(payload)).toString("base64url")}.bbb`;
const mask = (...bits: number[]) => bits.reduce((acc, b) => acc + 2 ** b, 0);

describe("readWbTokenInfo", () => {
  it("тип по полю acc, как в документации WB", () => {
    assert.equal(readWbTokenInfo(make({ acc: 1 }))?.type, "base");
    assert.equal(readWbTokenInfo(make({ acc: 2, t: true }))?.type, "test");
    assert.equal(readWbTokenInfo(make({ acc: 3, for: "self" }))?.type, "personal");
    assert.equal(readWbTokenInfo(make({ acc: 4, for: "asid:123" }))?.type, "service");
    assert.equal(readWbTokenInfo(make({}))?.type, "unknown");
  });

  it("категории читаются по битам, лишние биты не мешают", () => {
    const info = readWbTokenInfo(make({ acc: 1, s: mask(1, 7, 9, 13) }));
    assert.deepEqual(info?.categories, ["content", "feedbacks", "finance"]);
    assert.equal(info?.readOnly, false);
  });

  it("бит 30: только чтение", () => {
    const all = mask(...WB_CATEGORIES.map((c) => c.bit), 30);
    const info = readWbTokenInfo(make({ acc: 1, s: all }));
    assert.equal(info?.readOnly, true);
    assert.equal(info?.categories?.length, WB_CATEGORIES.length);
  });

  it("без поля прав ничего не придумываем", () => {
    const info = readWbTokenInfo(make({ acc: 1, exp: 1_800_000_000 }));
    assert.equal(info?.categories, null);
    assert.equal(info?.readOnly, null);
    assert.equal(info?.expiresAt, "2027-01-15T08:00:00.000Z");
  });

  it("не токен: null", () => {
    assert.equal(readWbTokenInfo("abc"), null);
    assert.equal(readWbTokenInfo("a.b.c"), null);
  });
});
