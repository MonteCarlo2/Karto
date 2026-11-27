import { test } from "node:test";
import assert from "node:assert/strict";
import { chooseSignatureForReply, defaultTemplateSettings } from "./signature-settings";
import type { AutoRepliesTemplateSettings } from "./settings-types";

const sig = (id: string, text: string) => ({ id, text, starRatings: [], enabled: true, createdAt: "" });
const templates = (rotationMode: "random" | "sequential"): AutoRepliesTemplateSettings => ({
  ...defaultTemplateSettings(),
  rotationMode,
  signatures: [sig("a", "Первая"), sig("b", "Вторая"), sig("c", "Третья")],
});

test("«по порядку» чередует подписи от ответа к ответу", () => {
  const t = templates("sequential");
  const got = [1, 2, 3, 4].map(() => chooseSignatureForReply(t, "5"));
  assert.deepEqual(got, ["Первая", "Вторая", "Третья", "Первая"]);
});

test("выключенные подписи не выбираются", () => {
  assert.equal(chooseSignatureForReply({ ...templates("random"), signaturesEnabled: false }, "5"), null);
});
