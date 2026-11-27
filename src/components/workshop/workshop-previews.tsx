"use client";

import type { CSSProperties, ReactNode } from "react";
import { ArrowRight, Check, Play, Star } from "lucide-react";

/**
 * Живые мини-сцены для плиток Мастерской: по кругу показывают, что на входе и что получится.
 * Цифр нет, чтобы их не приняли за настоящие данные. При prefers-reduced-motion всё стоит на месте.
 */

export function PreviewMotion() {
  return (
    <style>{`
@keyframes wk-step{0%,100%{transform:none;box-shadow:0 14px 28px -20px rgba(1,20,8,.45)}6%,20%{transform:translateY(-8px);box-shadow:0 0 0 3px #B9FF4B,0 22px 32px -18px rgba(1,20,8,.5)}30%{transform:none}}
@keyframes wk-dot{0%,100%{background:#fff;border-color:rgba(1,20,8,.25)}6%,24%{background:#B9FF4B;border-color:#7DBB1E}32%{background:#fff}}
@keyframes wk-in{0%,6%{opacity:0;transform:translateY(10px)}14%,86%{opacity:1;transform:none}96%,100%{opacity:0}}
@keyframes wk-type{0%,5%{clip-path:inset(0 100% 0 0)}30%,90%{clip-path:inset(0 0 0 0)}100%{clip-path:inset(0 100% 0 0)}}
@keyframes wk-grow{0%,5%{transform:scaleY(0)}28%,88%{transform:scaleY(1)}100%{transform:scaleY(0)}}
@keyframes wk-fan{0%,100%{translate:0 0}50%{translate:0 -10px}}
@keyframes wk-pulse{0%,100%{opacity:.25}50%{opacity:1}}
@keyframes wk-show{0%,30%{opacity:0}40%,92%{opacity:1}100%{opacity:0}}
@keyframes wk-hide{0%,30%{opacity:1}38%,96%{opacity:0}100%{opacity:1}}
.wk{animation-duration:8s;animation-iteration-count:infinite;animation-timing-function:cubic-bezier(.3,.7,.3,1);animation-fill-mode:both}
@media (prefers-reduced-motion:reduce){.wk{animation:none!important;opacity:1!important;transform:none!important;clip-path:none!important}.wk-temp{display:none}}
`}</style>
  );
}

const anim = (name: string, delay = 0, extra?: CSSProperties): CSSProperties => ({ animationName: name, animationDelay: `${delay}s`, ...extra });
const SHEET = "rounded-[16px] border border-[rgba(1,20,8,0.1)] bg-white shadow-[0_14px_28px_-20px_rgba(1,20,8,0.45)]";

function Photo({ src, className = "" }: { src: string; className?: string }) {
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={src} alt="" className={`object-cover ${className}`} />;
}

function Line({ w, strong, delay }: { w: string; strong?: boolean; delay?: number }) {
  return <span className={`block rounded-full ${delay == null ? "" : "wk"} ${strong ? "h-2.5 bg-[#011408]/70" : "h-1.5 bg-[#011408]/18"}`} style={{ width: w, ...(delay == null ? null : anim("wk-type", delay, { animationFillMode: "none" })) }} />;
}

export function FlowPreview() {
  const steps: Array<{ label: string; note: string; body: ReactNode }> = [
    { label: "Понимание", note: "фото и название", body: <Photo src="/gallery/card-1.png" className="h-full w-full" /> },
    {
      label: "Описание",
      note: "текст карточки",
      body: (
        <span className="flex h-full flex-col justify-center gap-2.5 px-3 sm:px-4">
          <Line w="85%" strong delay={2} />
          <Line w="100%" delay={2.2} />
          <Line w="92%" delay={2.4} />
          <Line w="70%" delay={2.6} />
          <Line w="96%" delay={2.8} />
          <Line w="55%" delay={3} />
        </span>
      ),
    },
    { label: "Визуал", note: "слайды и видео", body: <Photo src="/gallery/card-2.png" className="h-full w-full" /> },
    {
      label: "Цена",
      note: "разбор рынка",
      body: (
        <span className="flex h-full flex-col items-center justify-center gap-3">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[#B9FF4B] text-[26px] font-bold text-[#011408]">₽</span>
          <Line w="60%" strong delay={6} />
          <Line w="40%" delay={6.2} />
        </span>
      ),
    },
  ];

  return (
    <div className="grid h-full grid-cols-4 items-stretch gap-2.5 sm:gap-4" aria-hidden>
      {steps.map((step, i) => (
        <div key={step.label} className="flex min-w-0 flex-col">
          <div className={`wk ${SHEET} relative min-h-0 flex-1 overflow-hidden`} style={anim("wk-step", i * 2)}>
            {step.body}
          </div>
          <div className="relative mt-3 flex items-center justify-center">
            {i < steps.length - 1 ? <span className="absolute left-1/2 top-1/2 h-px w-[calc(100%+1rem)] bg-[#011408]/20" /> : null}
            <span className="wk relative flex h-7 w-7 items-center justify-center rounded-full border border-[#011408]/25 bg-white text-[12px] font-bold text-[#011408]" style={anim("wk-dot", i * 2)}>
              {i + 1}
            </span>
          </div>
          <span className="mt-1.5 truncate text-center text-[10px] font-bold text-[#011408] sm:text-[13px]">{step.label}</span>
          <span className="hidden truncate text-center text-[11.5px] text-[#5B6B62] sm:block">{step.note}</span>
        </div>
      ))}
    </div>
  );
}

export function CreativePreview() {
  const shots = [
    { src: "/gallery/card-3.png", pos: "left-0 top-[12%] h-[76%] w-[40%] -rotate-[7deg]", delay: 0.6 },
    { src: "/gallery/card-4.png", pos: "right-0 top-[12%] h-[76%] w-[40%] rotate-[7deg]", delay: 1.2 },
    { src: "/gallery/card-6.png", pos: "left-[22%] top-0 h-[88%] w-[56%]", delay: 0 },
  ];
  return (
    <div className="flex h-full flex-col" aria-hidden>
      <div className="mx-auto flex max-w-full items-center gap-2 rounded-full bg-white px-4 py-2 text-[12.5px] text-[#3E4C3F] shadow-[0_8px_20px_-14px_rgba(1,20,8,0.6)]">
        <span className="wk truncate" style={anim("wk-type")}>
          «Термокружка на деревянном столе, утро»
        </span>
        <ArrowRight className="h-3.5 w-3.5 shrink-0" />
      </div>
      <div className="relative mt-4 min-h-0 flex-1">
        {shots.map((shot) => (
          <div key={shot.src} className={`wk absolute overflow-hidden rounded-[18px] border-4 border-white shadow-[0_22px_34px_-22px_rgba(1,20,8,0.6)] ${shot.pos}`} style={anim("wk-fan", shot.delay, { animationDuration: "6s" })}>
            <Photo src={shot.src} className="h-full w-full" />
          </div>
        ))}
        <span className="absolute bottom-[4%] left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-white px-3.5 py-2 text-[12px] font-bold text-[#011408] shadow-[0_10px_24px_-10px_rgba(1,20,8,0.6)]">
          <Play className="h-3.5 w-3.5" fill="currentColor" />
          фото и видео
        </span>
      </div>
    </div>
  );
}

export function SeoPreview() {
  return (
    <div className="flex h-full items-center justify-center gap-3 sm:gap-4" aria-hidden>
      <div className="relative h-full max-h-[200px] w-[30%] max-w-[150px] shrink-0 overflow-hidden rounded-[16px] border-4 border-white shadow-[0_18px_30px_-22px_rgba(1,20,8,0.6)]">
        <Photo src="/gallery/card-2.png" className="h-full w-full" />
      </div>
      <ArrowRight className="h-5 w-5 shrink-0 text-[#067A55]" />
      <div className={`${SHEET} min-w-0 max-w-[340px] flex-1 p-4`}>
        <Line w="72%" strong delay={0} />
        <div className="mt-3 space-y-2.5">
          <Line w="100%" delay={0.5} />
          <Line w="94%" delay={1} />
          <Line w="98%" delay={1.5} />
          <Line w="62%" delay={2} />
        </div>
        <div className="mt-4 flex flex-wrap gap-1.5">
          {["название", "ключи", "описание"].map((k, i) => (
            <span key={k} className="wk inline-flex items-center gap-1 rounded-full bg-[#E6F7F0] px-2.5 py-1 text-[11.5px] font-semibold text-[#067A55]" style={anim("wk-in", 2.2 + i * 0.5)}>
              <Check className="h-3 w-3" strokeWidth={3} />
              {k}
            </span>
          ))}
        </div>
      </div>
    </div>
  );
}

export function BrandPreview() {
  return (
    <div className="flex h-full items-center justify-center gap-3 sm:gap-4" aria-hidden>
      <div className={`${SHEET} wk flex h-[136px] w-[136px] flex-col items-center justify-center`} style={anim("wk-in", 0)}>
        <span className="text-[46px] font-semibold leading-none text-[#011408]" style={{ fontFamily: "var(--font-serif), Georgia, serif" }}>
          Аа
        </span>
        <span className="mt-2.5 h-2 w-12 rounded-full bg-[#B9FF4B]" />
        <span className="mt-2 text-[11px] font-semibold text-[#5B6B62]">логотип</span>
      </div>
      <div className="flex flex-col gap-2">
        {["#011408", "#2E5A43", "#B9FF4B", "#E9E4D8"].map((c, i) => (
          <span key={c} className="wk h-[26px] w-28 rounded-full border border-black/5" style={anim("wk-in", 0.8 + i * 0.25, { backgroundColor: c })} />
        ))}
        <span className="text-center text-[11px] font-semibold text-[#5B6B62]">палитра</span>
      </div>
      <div className="hidden flex-col gap-2 sm:flex">
        {["название", "стиль", "тон общения"].map((k, i) => (
          <span key={k} className={`${SHEET} wk px-4 py-2 text-[12.5px] font-semibold text-[#011408]`} style={anim("wk-in", 2 + i * 0.4)}>
            {k}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ReviewsPreview() {
  return (
    <div className="mx-auto flex h-full max-w-[480px] flex-col justify-center gap-3" aria-hidden>
      <div className={`wk ${SHEET} max-w-[82%] px-4 py-3`} style={anim("wk-in", 0)}>
        <span className="flex gap-0.5">
          {[0, 1, 2, 3, 4].map((i) => (
            <Star key={i} className="h-4 w-4 text-[#F2B134]" fill="currentColor" />
          ))}
        </span>
        <p className="mt-1.5 text-[13.5px] text-[#011408]">Всё пришло целое, спасибо!</p>
        <p className="mt-1 text-[11px] text-[#8B988F]">отзыв покупателя</p>
      </div>
      <div className="relative ml-auto h-[76px] w-[82%]">
        {/* сначала «печатает», затем ответ */}
        <span className="wk wk-temp absolute right-0 top-2 flex gap-1 rounded-[14px] bg-[#E5FBD0] px-4 py-3" style={anim("wk-hide", 0)}>
          {[0, 1, 2].map((i) => (
            <span key={i} className="wk h-2 w-2 rounded-full bg-[#2E5A43]" style={anim("wk-pulse", i * 0.2, { animationDuration: "1s" })} />
          ))}
        </span>
        <div className="wk absolute right-0 top-0 w-full rounded-[14px] bg-[#E5FBD0] px-4 py-3" style={anim("wk-show", 0)}>
          <p className="text-[13.5px] text-[#011408]">Спасибо за отзыв! Рады, что всё понравилось.</p>
          <p className="mt-1 flex items-center gap-1 text-[11px] font-semibold text-[#067A55]">
            <Check className="h-3 w-3" strokeWidth={3} />
            ответ отправлен
          </p>
        </div>
      </div>
    </div>
  );
}

export function UnitPreview() {
  const bars = [
    { label: "Цена", h: 100, color: "#B7C2BA" },
    { label: "Комиссия", h: 46, color: "#E0399B" },
    { label: "Логистика", h: 32, color: "#F97316" },
    { label: "Хранение", h: 18, color: "#0EA5C6" },
    { label: "Прибыль", h: 38, color: "#10B981" },
  ];
  return (
    <div className="flex h-full items-end justify-center gap-3 sm:gap-5" aria-hidden>
      {bars.map((bar, i) => (
        <div key={bar.label} className="flex h-full w-16 flex-col items-center justify-end gap-2">
          <span className="wk w-full origin-bottom rounded-t-[10px]" style={anim("wk-grow", i * 0.5, { height: `${bar.h * 0.78}%`, backgroundColor: bar.color })} />
          <span className={`text-[11px] sm:text-[12px] ${bar.label === "Прибыль" ? "font-bold text-[#067A55]" : "font-medium text-[#3E4C3F]"}`}>{bar.label}</span>
        </div>
      ))}
    </div>
  );
}
