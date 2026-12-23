/**
 * Номер текущего создания бренда: названия и логотип считаются вместе, пока человек не начал новый бренд.
 * Меняется при сбросе черновика, по кнопке «Новый бренд» и с новым месяцем.
 */
export const BRAND_CREATION_KEY = "karto-brand-creation";
export const QUOTA_EVENT = "karto:quota";

const month = () => new Date().toISOString().slice(0, 7);

export function newBrandCreation(): string {
  const id = crypto.randomUUID();
  try {
    window.localStorage.setItem(BRAND_CREATION_KEY, `${month()}|${id}`);
  } catch {
    /* без памяти браузера номер живёт до перезагрузки */
  }
  return id;
}

export function brandCreation(): string {
  try {
    const [saved, id] = (window.localStorage.getItem(BRAND_CREATION_KEY) ?? "").split("|");
    if (saved === month() && id) return id;
  } catch {
    /* см. выше */
  }
  return newBrandCreation();
}

/** Сообщить строке остатка, что пора пересчитать. */
export const quotaChanged = () => window.dispatchEvent(new Event(QUOTA_EVENT));
