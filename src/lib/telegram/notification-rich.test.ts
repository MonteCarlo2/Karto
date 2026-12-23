import { it } from "node:test";
import assert from "node:assert/strict";
import { firstNotificationReply, matchingProducts, newsBrief, salesComparison } from "../seller-hub/notify/brief";
import { notificationSettingsReply } from "./notification-settings";

it("показывает факты WB до пояснения, учитывает отмену поставки", () => {
  const html = newsBrief("СЦ «Чашниково» возобновил работу", "Центр снова принимает поставки. Не начислим штраф, если вы уже отменили поставку FBW. Вы можете использовать для неё упаковку от отменённой.");
  assert.match(html, /^<blockquote><b>Wildberries[\s\S]*Не начислим штраф[\s\S]*<\/blockquote>\n\nЕсли вы отменили[\s\S]*Упаковку можно оставить/);
  assert.doesNotMatch(html, /Что это значит для вас/i);
});

it("в первом разборе оставляет один вывод и действие, без повторного отчёта", () => {
  const text = firstNotificationReply("Продажи снизились до 5 против 23. В корзину добавляют реже. Проверьте первое фото. Лишний абзац.", {subjects: [], comparison:"−18 шт. (−78,3%)\nЗа 28 дней продано 5 шт."});
  assert.equal(text, "**По событию · −18 шт. (−78,3%)**\n\nВ корзину добавляют реже. Проверьте первое фото.");
  assert.equal(firstNotificationReply("А".repeat(990), {subjects:[]}, "Какой склад?"), "Какой склад?");
});

it("фразы о настройках ведут в нужную вкладку без изменения кабинета", () => {
  const url = "https://karto.pro/studio/seller-hub";
  for (const [text, expected] of [
    ["Не присылай мне уведомления о поставках", /Создание поставок.*Закрытие поставок/],
    ["Отключи уведомления о новых заказах", /Новые заказы FBS/],
    ["Не пиши об отменах заказов", /Отмены заказов FBS/],
    ["Не присылай мне уведомления по этому", /выключите нужные типы/],
    ["Как настроить уведомления о скидках?", /Цены и скидки/],
    ["/notifications", /Какие события/], ["/settings", /Какие события/],
  ] as const) {
    const response = notificationSettingsReply(text, url) ?? "";
    assert.match(response, expected);
    assert.ok(response.includes(url + "?account=notify"));
  }
  for (const text of ["Сколько заказов сегодня?", "Останови рекламу", "Напомни за 2 дня до акции", "Что означает уведомление об отмене заказа?", "Создай поручение на уведомление"]) {
    assert.equal(notificationSettingsReply(text, url), null);
  }
});
import { notificationLayout, notificationRichHtml, sendNotification } from "./notification-rich";

it("не подменяет событие похожим товаром, одноимёнными карточками или общим каталогом", () => {
  const products = [{nmId:"1",title:"Кашпо, 5шт"}, {nmId:"2",title:"Кашпо, 1шт"}, {nmId:"3",title:"Кашпо, 1шт"}];
  assert.deepEqual(matchingProducts(products, ["Кашпо, 5 шт"]), [products[0]]);
  assert.deepEqual(matchingProducts(products, ["Кашпо, 1шт"]), []);
  assert.deepEqual(matchingProducts(products, ["Кашпо, 1шт · арт. 3"]), [products[2]]);
  assert.deepEqual(matchingProducts(products, []), []);
});

it("сравнивает только одинаковые окна и не делит на ноль", () => {
  assert.equal(salesComparison("28 дней: 30 шт.\nПредыдущий период: 45 шт.")?.change, "−15 шт. (−33,3%)");
  assert.equal(salesComparison("28 дней: 1 000 шт.\nПредыдущий период: 0 шт.")?.change.includes("%"), false);
  assert.equal(salesComparison("7 дней: 5 шт.\nПредыдущий период: 10 шт."), null);
});

it("новость о СЦ не приписывает чужой склад магазину", () => {
  const title = "СЦ Чашниково возобновил работу";
  const text = newsBrief(title, "Приёмка с 10:00.\nРубрика WB: Логистика");
  assert.match(text, /пересмотреть маршрут/);
  assert.doesNotMatch(text, /вашего магазина/);
  assert.match(newsBrief(title, "Почему это вам: касается вашего склада или СЦ"), /вашего магазина/);
  assert.doesNotMatch(newsBrief("СЦ не возобновил работу", ""), /снова работает/);
});

it("ссылка завершает текст, под ним только исходные кнопки", async () => {
  const source = '<b>Продажи снизились</b>\n\n<b>Ведро 10 л, 5 шт.</b>\n\n<blockquote><b>−21 шт. (−53,8%)</b></blockquote>\n\n<a href="https://karto.pro/studio/seller-hub">Открыть в KARTO</a>';
  const ask = { text: "Спросить агента", callback_data: "nq:1" };
  for (const buttons of [[], [[ask]], [[ask, ask]]]) {
    assert.deepEqual(notificationLayout(source + "\n\n", buttons), {html:source, keyboard:buttons});
  }
  await sendNotification(1, source, [[ask]], async () => assert.fail(), async input => {
    assert.equal(input.html, source);
    assert.deepEqual(input.replyMarkup, { inline_keyboard: [[ask]] });
    return { plain:false };
  });
});

it("выделяет заголовок и цитату, не превращает данные в теги", () => {
  assert.equal(notificationRichHtml("<b>А &amp; Б</b>\n\n<blockquote>1\n&lt;2</blockquote>"), "<h3>А &amp; Б</h3><blockquote>1<br>&lt;2</blockquote>");
});

it("при отказе формата сохраняет кнопку, при неопределённом результате не повторяет отправку", async () => {
  const keyboard = [[{ text:"Спросить агента", callback_data:"nq:15" }]];
  const rich = await sendNotification(1, "<b>Событие</b>", keyboard, async (_,__,keys) => {
    assert.deepEqual(keys, keyboard);
    return {message_id:1};
  });
  assert.equal(rich.rich, true);
  const normal = await sendNotification(1, "<b>Событие</b>", keyboard, async () => { throw Error("Not Found"); }, async input => {
    assert.deepEqual(input.replyMarkup, {inline_keyboard:keyboard});
    return {plain:false};
  });
  assert.equal(normal.rich, false);
  await assert.rejects(sendNotification(1, "<b>Событие</b>", keyboard, async () => { throw Error("timeout"); }, async () => assert.fail()), /timeout/);
});
