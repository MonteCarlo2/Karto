import { useEffect, useState } from "react";

/** Шаги по кругу: 0..n-1, на каждом ms миллисекунд (на последнем hold). Только таймеры, без setState в теле эффекта. */
export function useLoop(n: number, ms: number, on: boolean, hold = ms) {
  const [i, setI] = useState(0);
  useEffect(() => {
    if (!on) return;
    const t = window.setTimeout(() => setI((v) => (v + 1) % n), i === n - 1 ? hold : ms);
    return () => window.clearTimeout(t);
  }, [i, n, ms, hold, on]);
  return [i, setI] as const;
}
