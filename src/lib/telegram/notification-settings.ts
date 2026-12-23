import { bold, link } from "./format";

// Route to the authenticated settings page. A message alone never changes preferences.
export function notificationSettingsReply(raw: string, hubUrl: string): string | null {
  const s = raw.toLowerCase().replace(/ё/g, "е").replace(/\s+/g, " ").trim();
  const command = /^\/(?:notifications|settings)(?:@\w+)?$/.test(s);
  const mute = /не (?:присылай|присылать|отправляй|шли|пиши|уведомляй|показывай)|перестань (?:слать|присылать|писать)|хватит (?:слать|писать)|отписаться/.test(s);
  const settings = /уведомлен|оповещен|рассылк|извещен|пуши|сообщени/.test(s);
  const topic = /заказ|постав|новост|цен[аыуе]|скидк|продаж|такое|этому|об этом/.test(s);
  if (/напомни|создай (?:мне )?(?:поручение|уведомление)|что значит|что означает/.test(s) && !mute) return null;
  if (!command && !(mute && (settings || topic)) &&
      !(settings && /настро|выключ|отключ|включ|убра|убер|отмени |отменить|хочу получ|где|как перестать|скрыть|заглуш/.test(s))) return null;
  const names: string[] = [];
  if (/заказ/.test(s)) {
    const cancellations = /отмен[аыуе]|отмененн/.test(s);
    const fresh = /новы[ехм]|новом|нового/.test(s);
    if (!cancellations || fresh) names.push("Новые заказы FBS");
    if (!fresh || cancellations) names.push("Отмены заказов FBS");
  }
  if (/постав/.test(s)) {
    const created = /созда|новы[ехм]/.test(s);
    if (!/закры/.test(s) || created) names.push("Создание поставок");
    if (!created || /закры/.test(s)) names.push("Закрытие поставок");
  }
  if (/новост/.test(s)) names.push("Новости Wildberries");
  if (/цен[аыуе]|скидк/.test(s)) names.push("Цены и скидки");
  if (/продаж/.test(s)) names.push("Изменения продаж");
  const detail = names.length ? names.map(n => "«" + n + "»").join(" и ") : "нужные типы уведомлений";
  const verb = mute || /выключ|отключ|убра|убер|не хочу|заглуш/.test(s) ? "выключите" : "выберите";
  return [bold("Уведомления Telegram"), "В разделе «Какие события присылать» " + verb + " " + detail + ". " +
    "Сами события останутся в кабинете.", link("Открыть настройки уведомлений", hubUrl + "?account=notify")].join("\n\n");
}
