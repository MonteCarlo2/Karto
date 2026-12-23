/**
 * Краски раздела «Использование и оплата»: белая основа, чернильный текст, серые линии и один зелёный.
 * Жёлтый и красный появляются только когда запас кончается (решение владельца 07.12.2026: без пестроты).
 */
export const SKIN = {
  ink: "#011408",
  muted: "#4F5A53",
  faint: "#8B958E",
  line: "#E6EAE7",
  lineStrong: "#D3DAD5",
  panel: "#F5F7F6",
  /** Единственный цвет раздела: уровень остатка, точки расхода, выбранное. */
  accent: "#6CC21F",
  accentSoft: "#ECF9DA",
  /** Заливка сосуда с остатком: верх, низ и бледный фон над ней. */
  fill: { top: "#DEF7B8", bottom: "#C5EF84", back: "#F7FCEF" },
  fillLow: { top: "#FFEAB2", bottom: "#FFD56B", back: "#FFFAEC" },
  low: "#8A4B00",
  lowWash: "#FFF4DB",
  empty: "#B4200F",
  emptyWash: "#FDEDEB",
  surface: "#FFFFFF",
} as const;

export const RING = "outline-none focus-visible:shadow-[0_0_0_2px_#011408]";
