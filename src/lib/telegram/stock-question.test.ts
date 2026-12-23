import { it } from "node:test";
import assert from "node:assert/strict";
import type { SellerCatalogSnapshot } from "@/lib/seller-hub/types";
import { stockAnswer, stockQuestion } from "./stock-question";
import { detectFactIntent } from "./assistant-facts";
import { firstNotificationReply } from "../seller-hub/notify/brief";

const snapshot = { items: [
  { externalId:"100001", title:"Строительное ведро 10л, 5шт", stockFbo:7 },
  { externalId:"100002", title:"Основа для кашпо 16л, 5шт", stockFbo:50, stockFbs:10 },
  { externalId:"100003", title:"Основа для кашпо 16л, 15шт", stockFbo:0 },
  { externalId:"100004", title:"Строительное ведро 10л, 3шт" },
]} as unknown as SellerCatalogSnapshot;

it("событие → новый товар → уточнение → новый товар", () => {
  const focus = {subjects:[snapshot.items[0]!.title]};
  assert.match(stockAnswer(snapshot,"а у него какой остаток?",focus).html,/7 шт/);
  const q = "сколько у меня остаток на основа для кашпо 5шт";
  assert.equal(detectFactIntent(q),"stock_item");
  const response = stockAnswer(snapshot,q,focus);
  assert.match(response.html,/60 шт/);
  assert.doesNotMatch(response.html,/ведро|На WB|у продавца|синхронизации/);
  const next = "а у строительного ведра 10л 5шт";
  assert.ok(stockQuestion(next,response));
  assert.match(stockAnswer(snapshot,next,response).html,/7 шт/);
  assert.match(stockAnswer(snapshot,"подскажи пожалуйста сколько у меня сейчас остаток на основу для кашпо пять штук").html,/60 шт/);
});
it("не подменяет похожие карточки, ноль и неизвестный остаток", () => {
  const choices = stockAnswer(snapshot,"остаток кашпо");
  assert.match(choices.html,/60 шт[\s\S]*0 шт/);
  assert.deepEqual(choices.ids,["100002","100003"]);
  assert.match(stockAnswer(snapshot,"15 шт",choices).html,/0 шт/);
  assert.match(stockAnswer(snapshot,"100004",choices).html,/нет данных|не передал/);
  assert.deepEqual(stockAnswer(snapshot,"остаток основа для кэшбэка 5шт").ids,[]);
  assert.equal(detectFactIntent("что заканчивается на складе"),"stock");
  assert.equal(stockQuestion("а у меня сколько заказов?",choices),false);
});
it("не называет текущий остаток причиной просадки",()=>{
  const text = firstNotificationReply("Главная причина просадки: заканчивается товар.",{subjects:[],comparison:"−21 шт."});
  assert.match(text,/нельзя установить/);
  assert.doesNotMatch(text,/Главная причина/);
});
