// 6 вариантов знака К, viewBox 0 0 100 100, цвет через currentColor.
// Используется и для проверки (render-check), и вставляется в доску шрифтов.
const clip = (id, y0 = 22, y1 = 78) => `<clipPath id="${id}"><rect x="0" y="${y0}" width="100" height="${y1 - y0}"/></clipPath>`;
const K = {
  A: (id) => `${clip(id)}<g clip-path="url(#${id})" stroke="currentColor" stroke-width="15" fill="none" transform="translate(-3.5 0)"><line x1="33" y1="16" x2="33" y2="84"/><line x1="41" y1="52" x2="88" y2="5"/><line x1="41" y1="48" x2="90" y2="97"/></g>`,
  B: (id) => `${clip(id)}<g clip-path="url(#${id})" stroke="currentColor" stroke-width="14" fill="none" transform="translate(-4 0)"><line x1="33" y1="16" x2="33" y2="84"/><polyline points="41,49 58,66 91,12" stroke-linejoin="miter" stroke-miterlimit="10"/></g>`,
  C: (id) => `${clip(id)}<g clip-path="url(#${id})" stroke="currentColor" stroke-width="15" fill="none" transform="translate(-3.5 0)"><line x1="33" y1="16" x2="33" y2="84"/><line x1="41" y1="46" x2="88" y2="-1"/><line x1="49" y1="63" x2="94" y2="108"/></g>`,
  D: (id) => `${clip(id, 12, 78)}<g clip-path="url(#${id})" stroke="currentColor" fill="none" transform="translate(-4 0)"><g stroke-width="15"><line x1="33" y1="16" x2="33" y2="84"/><line x1="41" y1="48" x2="90" y2="97"/><line x1="41" y1="52" x2="70" y2="23"/></g><path d="M50 24 H75 V49" stroke-width="13" stroke-linejoin="miter"/></g>`,
  E: (id) => `${clip(id)}<g clip-path="url(#${id})" stroke="currentColor" stroke-width="15" fill="none" transform="translate(-3.5 0)"><line x1="33" y1="16" x2="33" y2="84"/><line x1="41" y1="48" x2="90" y2="97"/><line x1="41" y1="52" x2="56" y2="37"/></g><circle cx="65.5" cy="29" r="12.5" fill="currentColor"/>`,
  F: () => `<g stroke="currentColor" stroke-width="15" stroke-linecap="round" fill="none" transform="translate(-2 0)"><line x1="31" y1="26" x2="31" y2="74"/><line x1="42" y1="52" x2="73" y2="26"/><line x1="42" y1="49" x2="73" y2="74"/></g>`
};
if (typeof module !== "undefined") module.exports = K;
