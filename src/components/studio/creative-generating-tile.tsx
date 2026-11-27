"use client";

import { useEffect, useState } from "react";

/** Десять палитр: каждая новая генерация получает следующий цвет. [основа, пятно 1, пятно 2, пятно 3, точки] */
const PALETTES: Array<[string, string, string, string, string]> = [
  ["#13201a", "163,230,53", "52,211,153", "254,240,138", "#d9f99d"],
  ["#0e1a2c", "59,130,246", "34,211,238", "129,140,248", "#bfdbfe"],
  ["#1c1430", "167,139,250", "236,72,153", "99,102,241", "#ddd6fe"],
  ["#26170d", "251,146,60", "250,204,21", "244,63,94", "#fed7aa"],
  ["#2a0f18", "244,63,94", "251,113,133", "249,115,22", "#fecdd3"],
  ["#06231f", "20,184,166", "45,212,191", "56,189,248", "#99f6e4"],
  ["#241d07", "234,179,8", "253,224,71", "132,204,22", "#fef08a"],
  ["#230d27", "217,70,239", "232,121,249", "59,130,246", "#f5d0fe"],
  ["#0b2230", "6,182,212", "14,165,233", "16,185,129", "#a5f3fc"],
  ["#201414", "248,113,113", "192,132,252", "251,191,36", "#fecaca"],
];

const PHOTO_PHASES = ["Придумываем кадр", "Расставляем свет", "Рисуем детали", "Доводим до блеска"];
const VIDEO_PHASES = ["Придумываем движение", "Собираем кадры", "Сглаживаем", "Почти готово"];

export function CreativeGeneratingTile({
  ratio,
  colorIndex,
  kind = "photo",
  startedAt,
}: {
  /** ширина / высота */
  ratio: number;
  colorIndex: number;
  kind?: "photo" | "video";
  startedAt?: number;
}) {
  const [now, setNow] = useState(() => Date.now());
  const [born] = useState(() => startedAt ?? Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const [base, c1, c2, c3, dot] = PALETTES[((colorIndex % PALETTES.length) + PALETTES.length) % PALETTES.length];
  const seconds = Math.max(0, Math.floor((now - (startedAt ?? born)) / 1000));
  const phases = kind === "video" ? VIDEO_PHASES : PHOTO_PHASES;
  const phase = phases[Math.min(phases.length - 1, Math.floor(seconds / (kind === "video" ? 40 : 9)))];
  const rows = Math.max(8, Math.min(22, Math.round(12 / ratio)));

  return (
    <div className="relative flex w-full flex-col justify-end overflow-hidden rounded-[18px]" style={{ aspectRatio: String(ratio), background: base }} role="status" aria-label={kind === "video" ? "Создаём видео" : "Создаём изображение"}>
      <style>{`
        @keyframes cgA{0%,100%{transform:translate(0,0) scale(1)}33%{transform:translate(28%,18%) scale(1.25)}66%{transform:translate(-10%,32%) scale(.85)}}
        @keyframes cgB{0%,100%{transform:translate(0,0) scale(1.1)}40%{transform:translate(-30%,-18%) scale(.9)}70%{transform:translate(14%,-30%) scale(1.25)}}
        @keyframes cgC{0%,100%{transform:translate(0,0) scale(.9)}50%{transform:translate(24%,-24%) scale(1.2)}}
        @keyframes cgDot{0%,100%{opacity:.2;transform:scale(.7)}50%{opacity:.95;transform:scale(1.2)}}
      `}</style>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        <div style={{ position: "absolute", top: "-20%", left: "-15%", width: "90%", height: "75%", background: `radial-gradient(ellipse at center, rgba(${c1},.9) 0%, transparent 70%)`, filter: "blur(38px)", animation: "cgA 11s ease-in-out infinite" }} />
        <div style={{ position: "absolute", bottom: "-18%", right: "-15%", width: "85%", height: "70%", background: `radial-gradient(ellipse at center, rgba(${c2},.85) 0%, transparent 70%)`, filter: "blur(42px)", animation: "cgB 13s ease-in-out infinite" }} />
        <div style={{ position: "absolute", top: "30%", right: "5%", width: "65%", height: "55%", background: `radial-gradient(ellipse at center, rgba(${c3},.6) 0%, transparent 70%)`, filter: "blur(40px)", animation: "cgC 9s ease-in-out infinite" }} />
      </div>
      <div className="pointer-events-none absolute inset-0 grid p-3 opacity-70 mix-blend-screen" style={{ gridTemplateColumns: "repeat(12, 1fr)", gridTemplateRows: `repeat(${rows}, 1fr)` }}>
        {Array.from({ length: 12 * rows }).map((_, i) => (
          <span key={i} className="h-1 w-1 self-center justify-self-center rounded-full" style={{ backgroundColor: i % 3 === 0 ? "#fff" : dot, animation: `cgDot ${1 + (i % 4) * 0.22}s ease-in-out ${(i * 0.047) % 1.9}s infinite` }} />
        ))}
      </div>
      <div className="relative z-10 bg-gradient-to-t from-black/55 to-transparent px-4 pb-3.5 pt-10">
        <p className="text-[14px] font-semibold leading-tight text-white/90">{phase}…</p>
        <p className="mt-0.5 text-[12px] tabular-nums text-white/55">{seconds} сек</p>
      </div>
    </div>
  );
}
