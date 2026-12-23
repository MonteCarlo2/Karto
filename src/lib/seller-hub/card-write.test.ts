import assert from "node:assert/strict";
import { afterEach, describe, it } from "node:test";
import { writeWbCard } from "./card-write";
import { documentsForUpdate, documentsMissing } from "./card-documents";

const realFetch = globalThis.fetch;
afterEach(() => {
  globalThis.fetch = realFetch;
});

const card = (extra: Record<string, unknown>) => ({ nmID: 1, vendorCode: "a", title: "Товар", description: "Описание", brand: "Б", dimensions: { length: 1, width: 2, height: 3, weightBrutto: 1 }, characteristics: [{ id: 5, value: ["x"] }], sizes: [{ chrtID: 7, skus: ["s"] }], ...extra });

/** Подмена Wildberries: отдаёт карточку и запоминает, что в неё записали. */
function fakeWb(current: Record<string, unknown>, reply = "{}") {
  const sent: Array<Array<Record<string, unknown>>> = [];
  globalThis.fetch = (async (url: unknown, init?: { body?: string }) => {
    if (String(url).includes("/get/cards/list")) return new Response(JSON.stringify({ cards: [current] }));
    sent.push(JSON.parse(init!.body!));
    return new Response(reply);
  }) as typeof fetch;
  return sent;
}

it("габариты не меняют описание, название и другие стороны",async()=>{
  const original = card({title:"Я".repeat(65),description:"Текст   WB"});
  const sent = fakeWb(original);
  assert.ok((await writeWbCard("t",{nmId:1,width:15})).ok);
  assert.deepEqual(sent[0]?.[0]?.dimensions,{...original.dimensions,width:15});
  assert.equal(sent[0]?.[0]?.title,original.title);
  assert.equal(sent[0]?.[0]?.description,original.description);
});
it("не отправляет неполные и нулевые габариты",async()=>{
  for (const width of [0,1.6,-1,NaN]) {
    const sent = fakeWb(card({}));
    assert.equal((await writeWbCard("t",{nmId:1,width})).ok,false);
    assert.equal(sent.length,0);
  }
  const sent = fakeWb(card({dimensions:{length:10}}));
  assert.equal((await writeWbCard("t",{nmId:1,width:5})).ok,false);
  assert.equal(sent.length,0);
});
const patch = { nmId: 1, characteristics: [{ id: 9, value: 16, numeric: true }] };
const missing = { overallVerdict: { status: 2, reason: "documents_missing" }, excludeDocuments: false };

describe("запись в карточку: ничего не теряется", () => {
  it("документы и подтверждение маркировки уходят обратно, прежние характеристики на месте", async () => {
    const sent = fakeWb(card({ kizMarked: true, documents: { items: [{ id: 3, number: "ЕАЭС 1", verdict: { status: 1 } }], excludeDocuments: false, overallVerdict: { status: 1 } } }));
    assert.deepEqual(await writeWbCard("t", patch), { ok: true });
    const body = sent[0]![0]!;
    assert.equal(body.kizMarked, true);
    assert.deepEqual(body.documents, { items: [{ id: 3, number: "ЕАЭС 1" }], excludeDocuments: false });
    assert.deepEqual(body.characteristics, [{ id: 5, value: ["x"] }, { id: 9, value: 16 }]);
    assert.deepEqual(body.sizes, [{ chrtID: 7, skus: ["s"] }]);
  });
  it("подтверждение «документы не нужны» сохраняется", () => {
    assert.deepEqual(documentsForUpdate({ excludeDocuments: true }), { excludeDocuments: true });
    assert.equal(documentsMissing({ ...missing, excludeDocuments: true }), false);
  });
  it("карточка без документов не отправляется без «да» человека", async () => {
    const sent = fakeWb(card({ documents: missing }));
    const refused = await writeWbCard("t", patch);
    assert.equal(refused.ok, false);
    assert.equal(!refused.ok && refused.code, "docs_risk");
    assert.equal(sent.length, 0);
    assert.deepEqual(await writeWbCard("t", { ...patch, acceptDocsRisk: true }), { ok: true });
    assert.equal(sent.length, 1);
  });
  it("отказ Wildberries с кодом 200 не выдаётся за успех", async () => {
    fakeWb(card({}), JSON.stringify({ error: true, errorText: "Неверное значение" }));
    const r = await writeWbCard("t", patch);
    assert.equal(r.ok, false);
  });
});
