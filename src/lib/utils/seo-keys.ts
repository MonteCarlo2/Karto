/**
 * SEO-ключи в описании: поиск словоформ, подсчёт и подсветка.
 * Ключ считается найденным, если его фраза стоит в тексте подряд и в том же порядке слов (падежи и числа не важны).
 */

export function wordStem(word: string): string {
  const w = word.toLowerCase();
  if (w.length > 6) return w.slice(0, w.length - 2);
  if (w.length > 4) return w.slice(0, w.length - 1);
  return w;
}

export function keyStems(key: string): string[] {
  return key
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean)
    .map(wordStem);
}

function escapeRe(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function keyRegex(key: string): RegExp | null {
  const stems = keyStems(key);
  if (stems.length === 0) return null;
  const pattern = stems.map((st) => `${escapeRe(st)}\\p{L}*`).join("\\s+");
  return new RegExp(`(?<![\\p{L}\\p{N}])(${pattern})`, "giu");
}

/** Сколько раз фраза ключа встречается в тексте подряд и в том же порядке слов. */
export function countKeyInText(text: string, key: string): number {
  const re = keyRegex(key);
  if (!re) return 0;
  const plain = text.replace(/[⟦⟧]/g, "").split("**").join("");
  return (plain.match(re) ?? []).length;
}

export function missingKeys(text: string, keys: string[]): string[] {
  return keys.filter((k) => countKeyInText(text, k) === 0);
}

/** Доля использованных ключей и признак, что главный ключ (первый) есть в тексте. */
export function seoCoverage(text: string, keys: string[]): { covered: number; total: number; ratio: number; mainPresent: boolean } {
  const total = keys.length;
  if (total === 0) return { covered: 0, total: 0, ratio: 1, mainPresent: true };
  const covered = keys.filter((k) => countKeyInText(text, k) > 0).length;
  return { covered, total, ratio: covered / total, mainPresent: countKeyInText(text, keys[0]!) > 0 };
}

function mapOutsideMarkers(text: string, fn: (chunk: string) => string): string {
  return text
    .split(/(⟦[^⟧]*⟧)/g)
    .map((part) => (part.startsWith("⟦") ? part : fn(part)))
    .join("");
}

/** Оборачивает вхождения ключей в маркеры ⟦…⟧ (экран показывает их подсветкой, при копировании маркеры убираются). */
export function markSeoKeys(text: string, keys: string[]): string {
  const ordered = [...keys].filter(Boolean).sort((a, b) => b.length - a.length);
  let out = text;
  for (const key of ordered) {
    const re = keyRegex(key);
    if (!re) continue;
    out = mapOutsideMarkers(out, (chunk) => chunk.replace(re, "⟦$1⟧"));
  }
  return out;
}
