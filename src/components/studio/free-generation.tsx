"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { prepareImageDataUrl } from "@/lib/image-upload";
import { useState, useEffect, useRef, useMemo, type Dispatch, type SetStateAction } from "react";
import { motion, AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useRouter } from "next/navigation";
import Image from "next/image";
import { KartoLogoMark } from "@/components/ui/logo";
import { StudioLoginCta } from "@/components/auth/studio-login-cta";
import { buildStudioLoginHref } from "@/lib/auth/studio-login-href";
import { createBrowserClient } from "@/lib/supabase/client";
import { fetchUserBrandOnboarding } from "@/lib/brand/user-brand-onboarding-db";
import {
  FREE_BRAND_CONTEXT_ROWS,
  FREE_BRAND_TOGGLE_DEFAULTS,
  type FreeCreativityBrandToggleKey,
  buildFreeCreativityBrandPromptPrefix,
  mergeFreeCreativityPrompt,
} from "@/lib/brand/free-creativity-brand-prompt";
import { triggerDownloadFromRemoteUrl } from "@/lib/client/media-download";
import { proxiedHttpsMediaUrl } from "@/lib/client/proxied-display-url";
import {
  galleryGridProxiedUrl,
  GALLERY_GRID_PROXY_MAX_WIDTH,
  GALLERY_REFERENCE_PROXY_MAX_WIDTH,
} from "@/lib/client/gallery-display-url";
import { GalleryProxiedImg, GALLERY_LIGHTBOX_SERVE_WIDTH } from "@/components/media/gallery-proxied-img";
import { CreativeGeneratingTile } from "@/components/studio/creative-generating-tile";
import { useToast } from "@/components/ui/toast";
import { 
  Download,
  Loader2,
  Sparkles,
  X,
  Box,
  Home,
  ZoomIn,
  Hand,
  ArrowRight,
  Image as ImageIcon,
  User,
  LogOut,
  Heart,
  Upload,
  ChevronDown,
  Plus,
  Copy,
  Camera,
  Layers,
  Video,
  Maximize2,
  Minimize2,
  Mic,
  Square,
  Play,
  Pause,
  Volume2,
  VolumeX,
  RefreshCw,
  Check,
} from "lucide-react";
import {
  NAV_DROPDOWN_PANEL,
  NAV_LOGOUT_LABEL,
  NAV_MENU_ICON_LOGOUT,
  NAV_MENU_ICON_PROFILE,
  NAV_MENU_ROW_LOGOUT,
  NAV_MENU_ROW_PROFILE,
  NAV_PROFILE_LABEL,
} from "@/components/layout/nav-dropdown-classes";
import { useProfileUpdateBadge } from "@/hooks/use-profile-update-badge";
import { cn } from "@/lib/utils";
import { ProfileAvatarNewTag, ProfileMenuUpdateCue } from "@/components/layout/profile-update-cue";
import {
  VideoGenerationGuideModal,
  VideoGenerationGuideTrigger,
} from "@/components/studio/video-generation-guide-modal";
import {
  PhotoGenerationGuideModal,
  PhotoGenerationGuideTrigger,
} from "@/components/studio/photo-generation-guide-modal";
import { ToggleSwitch } from "@/components/ui/toggle-switch";
import { IosToggleRow } from "@/components/ui/ios-toggle-row";
import {
  computeFreeVideoCreditCost,
  computeProductVideoTokenCost,
  CREDIT_PHOTO_4K,
} from "@/lib/credits-pricing";

/** Заголовки запросов к ленте: сервер отдаёт и меняет только ленту вошедшего пользователя. */
async function feedHeaders(): Promise<Record<string, string>> {
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  try {
    const { data } = await createBrowserClient().auth.getSession();
    if (data.session?.access_token) headers.Authorization = `Bearer ${data.session.access_token}`;
  } catch {
    /* остаётся вход по cookie */
  }
  return headers;
}

function applyCreditBalanceUpdate(
  payload: {
    creditBalance?: unknown;
    creditsCharged?: unknown;
    tokensCharged?: unknown;
  },
  setter: Dispatch<SetStateAction<number>>
) {
  if (typeof payload.creditBalance === "number" && Number.isFinite(payload.creditBalance)) {
    setter(Math.max(0, Math.floor(payload.creditBalance)));
    return;
  }
  const charged =
    typeof payload.creditsCharged === "number"
      ? payload.creditsCharged
      : typeof payload.tokensCharged === "number"
        ? payload.tokensCharged
        : null;
  if (charged != null && Number.isFinite(charged)) {
    setter((b) => Math.max(0, b - charged));
  }
}

/** @see GalleryProxiedImg — логика превью и fallback вынесена в компонент. */

const LS_VIDEO_GUIDE_OPENED = "karto_seen_video_guide_v1";
const LS_PHOTO_GUIDE_OPENED = "karto_seen_photo_guide_v1";
const LS_FREE_BRAND_MASTER = "karto_free_brand_apply";
const LS_FREE_BRAND_TOGGLES = "karto_free_brand_toggles_v1";

/** Скрываем строку «N сек» первые 4 с; затем показываем отсчёт с 1, 2, 3… (не с «5 сек» и т.п.) */
const GENERATION_TIMER_SHOW_DELAY_MS = 4000;
/** Уведомление о медленной генерации фото — строго после 120 с ожидания */
const SLOW_PHOTO_GEN_WARN_AFTER_MS = 120_000;
const SLOW_VIDEO_GEN_WARN_AFTER_MS = 120_000;
const SLOW_GEN_TOAST_DURATION_MS = 4000;

/** Анимация генерации — органические пятна как краска (без мерцания) */
function VideoGeneratingCard({
  aspectRatio = "9:16",
  cardWidth = 320,
  elapsedSeconds,
}: {
  aspectRatio?: string;
  cardWidth?: number;
  /** Секунды видимого отсчёта (1, 2, 3…); `undefined` — первые 4 с строка скрыта */
  elapsedSeconds?: number;
}) {
  const fontPx = Math.max(11, Math.round((cardWidth || 320) / 28));
  const timerPx = Math.max(10, Math.round((cardWidth || 320) / 32));
  return (
    <div className="w-full h-full rounded-xl overflow-hidden relative flex flex-col items-end justify-end"
      style={{ background: "#2e2e30" }}>
      <style>{`
        /* Пятна медленно двигаются — БЕЗ изменения opacity (нет мерцания!) */
        @keyframes cowA {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
          20%  { transform: translate(22%,  -18%) rotate(25deg)  scale(1.2); }
          40%  { transform: translate(-8%,  30%)  rotate(-15deg) scale(0.85);}
          60%  { transform: translate(35%,  15%)  rotate(40deg)  scale(1.15);}
          80%  { transform: translate(-20%, -5%)  rotate(-10deg) scale(1.05);}
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
        }
        @keyframes cowB {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.1); }
          25%  { transform: translate(-28%, 20%)  rotate(-30deg) scale(0.9); }
          50%  { transform: translate(18%,  -25%) rotate(20deg)  scale(1.25);}
          75%  { transform: translate(-10%, 35%)  rotate(-5deg)  scale(0.95);}
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.1); }
        }
        @keyframes cowC {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(0.9); }
          30%  { transform: translate(30%,  25%)  rotate(35deg)  scale(1.2); }
          55%  { transform: translate(-15%, -20%) rotate(-20deg) scale(1.0); }
          80%  { transform: translate(20%,  -10%) rotate(15deg)  scale(1.15);}
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(0.9); }
        }
        @keyframes cowD {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.3); }
          35%  { transform: translate(-25%, -30%) rotate(-40deg) scale(0.8); }
          65%  { transform: translate(15%,  20%)  rotate(30deg)  scale(1.1); }
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.3); }
        }
        @keyframes cowE {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
          28%  { transform: translate(20%,  30%)  rotate(-25deg) scale(1.2); }
          56%  { transform: translate(-30%, 5%)   rotate(15deg)  scale(0.85);}
          84%  { transform: translate(10%,  -28%) rotate(-35deg) scale(1.1); }
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
        }
      `}</style>

      {/* Органические пятна: 2 тёмных + 3 светлых → ~40% белый / 60% серый */}
      <div className="absolute inset-0 pointer-events-none" style={{ overflow: "hidden" }}>
        {/* Белое пятно 1 — верх-лево, крупное */}
        <div style={{
          position:"absolute", top:"-20%", left:"-10%",
          width:"80%", height:"80%",
          background:"radial-gradient(ellipse 65% 55% at 50% 50%, rgba(255,255,255,0.72) 0%, rgba(220,220,220,0.28) 45%, transparent 70%)",
          filter:"blur(40px)",
          animation:"cowA 14.3s ease-in-out infinite",
          animationDelay:"0s",
        }}/>
        {/* Белое пятно 2 — нижний центр */}
        <div style={{
          position:"absolute", bottom:"-15%", left:"5%",
          width:"85%", height:"70%",
          background:"radial-gradient(ellipse 70% 55% at 50% 45%, rgba(255,255,255,0.65) 0%, rgba(210,210,210,0.22) 50%, transparent 70%)",
          filter:"blur(44px)",
          animation:"cowC 17.1s ease-in-out infinite",
          animationDelay:"0.9s",
        }}/>
        {/* Белое пятно 3 — нижний-право */}
        <div style={{
          position:"absolute", bottom:"-10%", right:"-5%",
          width:"65%", height:"60%",
          background:"radial-gradient(ellipse 60% 50% at 50% 50%, rgba(255,255,255,0.6) 0%, rgba(200,200,200,0.18) 50%, transparent 70%)",
          filter:"blur(42px)",
          animation:"cowE 9.8s ease-in-out infinite",
          animationDelay:"1.5s",
        }}/>
        {/* Тёмное пятно 1 — центр-право */}
        <div style={{
          position:"absolute", top:"15%", right:"-15%",
          width:"65%", height:"65%",
          background:"radial-gradient(ellipse 60% 65% at 45% 50%, rgba(28,28,30,0.75) 0%, rgba(46,46,48,0.32) 40%, transparent 70%)",
          filter:"blur(38px)",
          animation:"cowB 11.7s ease-in-out infinite",
          animationDelay:"2.1s",
        }}/>
        {/* Тёмное пятно 2 — верх-право */}
        <div style={{
          position:"absolute", top:"-10%", right:"-5%",
          width:"50%", height:"55%",
          background:"radial-gradient(ellipse 55% 60% at 50% 50%, rgba(20,20,22,0.7) 0%, rgba(38,38,40,0.22) 45%, transparent 70%)",
          filter:"blur(36px)",
          animation:"cowD 13.5s ease-in-out infinite",
          animationDelay:"4.3s",
        }}/>
      </div>

      {/* Текст снизу */}
      <div className="relative z-10 p-4 w-full">
        <p
          className="font-semibold text-white/40 tracking-widest uppercase"
          style={{ fontSize: `${fontPx}px` }}
        >
          Генерация видео...
        </p>
        {typeof elapsedSeconds === "number" && (
          <p
            className="mt-1.5 font-medium text-white/30 tabular-nums tracking-[0.12em]"
            style={{
              fontSize: `${timerPx}px`,
              textShadow: "0 1px 10px rgba(0,0,0,0.45)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {elapsedSeconds} сек
          </p>
        )}
      </div>
    </div>
  );
}

/**
 * Генерация изображения: те же плавные «органические» пятна, что у видео,
 * но в фирменных и смешанных цветах + сетка точек KARTO.
 */
function PhotoGeneratingCard({
  aspectRatio,
  cardWidth = 400,
  elapsedSeconds,
}: {
  aspectRatio: "3:4" | "4:3" | "9:16" | "1:1";
  cardWidth?: number;
  /** Секунды видимого отсчёта (1, 2, 3…); `undefined` — первые 4 с строка скрыта */
  elapsedSeconds?: number;
}) {
  const fontPx = Math.max(11, Math.round((cardWidth || 400) / 28));
  const timerPx = Math.max(10, Math.round((cardWidth || 400) / 32));
  const gridCols = 12;
  const gridRows =
    aspectRatio === "3:4" ? 16 : aspectRatio === "4:3" ? 12 : aspectRatio === "9:16" ? 20 : 12;
  const totalDots = gridCols * gridRows;

  return (
    <div
      className="w-full h-full rounded-xl overflow-hidden relative flex flex-col items-end justify-end border border-white/[0.06]"
      style={{ background: "#1c1f1e" }}
    >
      <style>{`
        @keyframes photoCowA {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
          20%  { transform: translate(22%,  -18%) rotate(25deg)  scale(1.2); }
          40%  { transform: translate(-8%,  30%)  rotate(-15deg) scale(0.85);}
          60%  { transform: translate(35%,  15%)  rotate(40deg)  scale(1.15);}
          80%  { transform: translate(-20%, -5%)  rotate(-10deg) scale(1.05);}
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
        }
        @keyframes photoCowB {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.1); }
          25%  { transform: translate(-28%, 20%)  rotate(-30deg) scale(0.9); }
          50%  { transform: translate(18%,  -25%) rotate(20deg)  scale(1.25);}
          75%  { transform: translate(-10%, 35%)  rotate(-5deg)  scale(0.95);}
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.1); }
        }
        @keyframes photoCowC {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(0.9); }
          30%  { transform: translate(30%,  25%)  rotate(35deg)  scale(1.2); }
          55%  { transform: translate(-15%, -20%) rotate(-20deg) scale(1.0); }
          80%  { transform: translate(20%,  -10%) rotate(15deg)  scale(1.15);}
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(0.9); }
        }
        @keyframes photoCowD {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.3); }
          35%  { transform: translate(-25%, -30%) rotate(-40deg) scale(0.8); }
          65%  { transform: translate(15%,  20%)  rotate(30deg)  scale(1.1); }
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.3); }
        }
        @keyframes photoCowE {
          0%   { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
          28%  { transform: translate(20%,  30%)  rotate(-25deg) scale(1.2); }
          56%  { transform: translate(-30%, 5%)   rotate(15deg)  scale(0.85);}
          84%  { transform: translate(10%,  -28%) rotate(-35deg) scale(1.1); }
          100% { transform: translate(0%,   0%)   rotate(0deg)   scale(1.0); }
        }
        @keyframes photoGenDotPulse {
          0%, 100% { opacity: 0.28; transform: scale(0.75); }
          50% { opacity: 1; transform: scale(1.2); }
        }
      `}</style>

      <div className="absolute inset-0 pointer-events-none" style={{ overflow: "hidden" }}>
        <div
          style={{
            position: "absolute",
            top: "-20%",
            left: "-10%",
            width: "80%",
            height: "80%",
            background:
              "radial-gradient(ellipse 65% 55% at 50% 50%, rgba(132,204,22,0.55) 0%, rgba(74,222,128,0.2) 42%, transparent 72%)",
            filter: "blur(42px)",
            animation: "photoCowA 14.3s ease-in-out infinite",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-15%",
            left: "5%",
            width: "85%",
            height: "70%",
            background:
              "radial-gradient(ellipse 70% 55% at 50% 45%, rgba(45,212,191,0.45) 0%, rgba(16,185,129,0.14) 48%, transparent 72%)",
            filter: "blur(46px)",
            animation: "photoCowC 17.1s ease-in-out infinite",
            animationDelay: "0.9s",
          }}
        />
        <div
          style={{
            position: "absolute",
            bottom: "-10%",
            right: "-5%",
            width: "65%",
            height: "60%",
            background:
              "radial-gradient(ellipse 60% 50% at 50% 50%, rgba(167,139,250,0.42) 0%, rgba(129,140,248,0.12) 50%, transparent 72%)",
            filter: "blur(44px)",
            animation: "photoCowE 9.8s ease-in-out infinite",
            animationDelay: "1.5s",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "15%",
            right: "-15%",
            width: "65%",
            height: "65%",
            background:
              "radial-gradient(ellipse 60% 65% at 45% 50%, rgba(31,78,61,0.82) 0%, rgba(15,40,30,0.28) 42%, transparent 72%)",
            filter: "blur(40px)",
            animation: "photoCowB 11.7s ease-in-out infinite",
            animationDelay: "2.1s",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "-10%",
            right: "-5%",
            width: "50%",
            height: "55%",
            background:
              "radial-gradient(ellipse 55% 60% at 50% 50%, rgba(253,224,71,0.28) 0%, rgba(255,255,255,0.18) 38%, transparent 70%)",
            filter: "blur(38px)",
            animation: "photoCowD 13.5s ease-in-out infinite",
            animationDelay: "4.3s",
          }}
        />
      </div>

      <div
        className="absolute inset-0 z-[5] pointer-events-none grid p-3 mix-blend-screen opacity-[0.72]"
        style={{
          gridTemplateColumns: `repeat(${gridCols}, 1fr)`,
          gridTemplateRows: `repeat(${gridRows}, 1fr)`,
          gap: "4px",
        }}
      >
        {Array.from({ length: totalDots }).map((_, index) => {
          const delay = (index * 0.045) % 1.9;
          const duration = 0.95 + (index % 4) * 0.22;
          const palette = ["#D9F99D", "#ffffff", "#84CC16", "#6ee7b7"] as const;
          const c = palette[index % 4];
          return (
            <div
              key={index}
              className="rounded-full justify-self-center self-center"
              style={{
                backgroundColor: c,
                width: "4px",
                height: "4px",
                boxShadow: index % 5 === 0 ? "0 0 6px rgba(217,249,157,0.9)" : undefined,
                animation: `photoGenDotPulse ${duration}s ease-in-out ${delay}s infinite`,
                willChange: "opacity, transform",
              }}
            />
          );
        })}
      </div>

      <div className="relative z-10 p-4 w-full bg-gradient-to-t from-black/55 via-black/15 to-transparent pt-14">
        <p
          className="font-semibold text-white/45 tracking-widest uppercase"
          style={{ fontSize: `${fontPx}px`, textShadow: "0 1px 12px rgba(0,0,0,0.5)" }}
        >
          Генерация фото...
        </p>
        {typeof elapsedSeconds === "number" && (
          <p
            className="mt-1.5 font-medium text-white/35 tabular-nums tracking-[0.12em]"
            style={{
              fontSize: `${timerPx}px`,
              textShadow: "0 1px 10px rgba(0,0,0,0.45)",
              fontVariantNumeric: "tabular-nums",
            }}
          >
            {elapsedSeconds} сек
          </p>
        )}
      </div>
    </div>
  );
}

/** Видеоплеер: большая кнопка, прогресс с буфером, время, скорость, звук, весь экран, клавиши */
function VideoPlayer({ src, className, onRatio }: { src: string; className?: string; onRatio?: (ratio: number) => void }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const draggingRef = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [current, setCurrent] = useState(0);
  const [duration, setDuration] = useState(0);
  const [bufferedPct, setBufferedPct] = useState(0);
  const [muted, setMuted] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showControls, setShowControls] = useState(true);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);

  const fmt = (s: number) => {
    if (!isFinite(s) || isNaN(s)) return "0:00";
    const m = Math.floor(s / 60);
    const sec = Math.floor(s % 60);
    return `${m}:${sec.toString().padStart(2, "0")}`;
  };

  useEffect(() => {
    const handler = () => setIsFullscreen(document.fullscreenElement === containerRef.current);
    document.addEventListener("fullscreenchange", handler);
    return () => document.removeEventListener("fullscreenchange", handler);
  }, []);

  useEffect(() => {
    return () => {
      if (hideTimer.current) clearTimeout(hideTimer.current);
    };
  }, []);

  const poke = () => {
    setShowControls(true);
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (videoRef.current && !videoRef.current.paused) setShowControls(false);
    }, 2500);
  };

  const togglePlay = (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    if (v.paused || v.ended) {
      v.play().catch(() => setFailed(true));
    } else {
      v.pause();
    }
    poke();
  };

  const seekFromPointer = (clientX: number) => {
    const v = videoRef.current;
    const bar = barRef.current;
    if (!v || !bar || !v.duration) return;
    const rect = bar.getBoundingClientRect();
    const pct = Math.max(0, Math.min(1, (clientX - rect.left) / rect.width));
    v.currentTime = pct * v.duration;
    setCurrent(v.currentTime);
  };

  const toggleMute = (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    v.muted = !v.muted;
    setMuted(v.muted);
  };

  const cycleSpeed = (e: React.SyntheticEvent) => {
    e.stopPropagation();
    const v = videoRef.current;
    if (!v) return;
    const order = [1, 1.5, 2, 0.5];
    const next = order[(order.indexOf(speed) + 1) % order.length];
    v.playbackRate = next;
    setSpeed(next);
  };

  const toggleFullscreen = (e?: React.SyntheticEvent) => {
    e?.stopPropagation();
    const c = containerRef.current;
    if (!c) return;
    if (document.fullscreenElement) void document.exitFullscreen();
    else void c.requestFullscreen?.();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    const v = videoRef.current;
    if (!v) return;
    if (e.key === " " || e.key.toLowerCase() === "k") {
      e.preventDefault();
      togglePlay();
    } else if (e.key === "ArrowRight") {
      e.preventDefault();
      v.currentTime = Math.min(v.duration || 0, v.currentTime + 5);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      v.currentTime = Math.max(0, v.currentTime - 5);
    } else if (e.key.toLowerCase() === "m") {
      toggleMute();
    } else if (e.key.toLowerCase() === "f") {
      toggleFullscreen();
    }
  };

  const playedPct = duration > 0 ? (current / duration) * 100 : 0;
  const controlsOn = showControls || !playing;
  const btn = "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-white outline-none transition-colors hover:bg-white/15 focus-visible:bg-white/20";

  return (
    <div
      ref={containerRef}
      tabIndex={0}
      role="group"
      aria-label="Видеоплеер"
      onKeyDown={onKeyDown}
      onMouseMove={poke}
      onMouseEnter={poke}
      onClick={togglePlay}
      className={`group/player [&:fullscreen]:rounded-none relative flex cursor-pointer select-none items-center justify-center overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-[var(--hub-lime)] ${className ?? ""}`}
    >
      <video
        ref={videoRef}
        src={src.includes("#") ? src : `${src}#t=0.1`}
        className="block h-full w-full object-contain"
        playsInline
        preload="metadata"
        onLoadedMetadata={(e) => {
          const v = e.currentTarget;
          setDuration(v.duration || 0);
          if (v.videoWidth > 0 && v.videoHeight > 0) onRatio?.(v.videoWidth / v.videoHeight);
        }}
        onDurationChange={(e) => setDuration(e.currentTarget.duration || 0)}
        onTimeUpdate={(e) => {
          if (!draggingRef.current) setCurrent(e.currentTarget.currentTime);
        }}
        onProgress={(e) => {
          const v = e.currentTarget;
          if (v.duration && v.buffered.length > 0) setBufferedPct((v.buffered.end(v.buffered.length - 1) / v.duration) * 100);
        }}
        onPlay={() => {
          setPlaying(true);
          poke();
        }}
        onPause={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onEnded={() => {
          setPlaying(false);
          setShowControls(true);
        }}
        onWaiting={() => setLoading(true)}
        onCanPlay={() => setLoading(false)}
        onPlaying={() => setLoading(false)}
        onError={() => {
          setFailed(true);
          setLoading(false);
        }}
      />

      {failed ? (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/85 p-4 text-center text-white">
          <Video className="h-7 w-7 opacity-70" strokeWidth={1.5} />
          <p className="text-[14px] font-semibold">Видео не открылось</p>
          <p className="text-[12.5px] text-white/65">Попробуйте скачать файл кнопкой на карточке.</p>
        </div>
      ) : null}

      {loading && !failed ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <Loader2 className="h-9 w-9 animate-spin text-white drop-shadow-lg" />
        </div>
      ) : null}

      {!playing && !loading && !failed ? (
        <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
          <span className="flex h-16 w-16 items-center justify-center rounded-full bg-white/92 text-[#070907] shadow-[0_10px_40px_rgba(0,0,0,0.35)] transition-transform group-hover/player:scale-105">
            <Play className="ml-1 h-7 w-7" fill="currentColor" />
          </span>
        </div>
      ) : null}

      <div
        className={`absolute inset-x-0 bottom-0 px-3 pb-2.5 pt-10 transition-opacity duration-200 ${controlsOn && !failed ? "opacity-100" : "pointer-events-none opacity-0"}`}
        style={{ background: "linear-gradient(to top, rgba(0,0,0,0.7) 0%, rgba(0,0,0,0) 100%)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          ref={barRef}
          role="slider"
          aria-label="Перемотка"
          aria-valuemin={0}
          aria-valuemax={Math.round(duration)}
          aria-valuenow={Math.round(current)}
          className="group/bar relative mb-1 flex h-5 w-full cursor-pointer items-center"
          onPointerDown={(e) => {
            draggingRef.current = true;
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            seekFromPointer(e.clientX);
          }}
          onPointerMove={(e) => {
            if (draggingRef.current) seekFromPointer(e.clientX);
          }}
          onPointerUp={() => {
            draggingRef.current = false;
          }}
        >
          <div className="absolute inset-x-0 top-1/2 h-1 -translate-y-1/2 overflow-hidden rounded-full bg-white/25 transition-all group-hover/bar:h-1.5">
            <div className="absolute inset-y-0 left-0 bg-white/30" style={{ width: `${bufferedPct}%` }} />
            <div className="absolute inset-y-0 left-0 bg-white" style={{ width: `${playedPct}%` }} />
          </div>
          <div className="absolute top-1/2 h-3.5 w-3.5 -translate-y-1/2 rounded-full bg-white opacity-0 shadow-md transition-opacity group-hover/bar:opacity-100" style={{ left: `calc(${playedPct}% - 7px)` }} />
        </div>

        <div className="flex items-center gap-1">
          <button type="button" onClick={togglePlay} className={btn} aria-label={playing ? "Пауза" : "Играть"}>
            {playing ? <Pause className="h-[18px] w-[18px]" fill="currentColor" /> : <Play className="h-[18px] w-[18px]" fill="currentColor" />}
          </button>
          <span className="whitespace-nowrap px-1 font-mono text-[12px] tabular-nums text-white/85">
            {fmt(current)} <span className="text-white/45">/</span> {fmt(duration)}
          </span>
          <div className="flex-1" />
          <button type="button" onClick={cycleSpeed} className={`${btn} w-auto px-2.5 text-[12px] font-bold`} aria-label="Скорость" title="Скорость воспроизведения">
            {speed}x
          </button>
          <button type="button" onClick={toggleMute} className={btn} aria-label={muted ? "Включить звук" : "Выключить звук"}>
            {muted ? <VolumeX className="h-[18px] w-[18px]" /> : <Volume2 className="h-[18px] w-[18px]" />}
          </button>
          <button type="button" onClick={toggleFullscreen} className={btn} aria-label={isFullscreen ? "Выйти из полного экрана" : "На весь экран"}>
            {isFullscreen ? <Minimize2 className="h-[18px] w-[18px]" /> : <Maximize2 className="h-[18px] w-[18px]" />}
          </button>
        </div>
      </div>
    </div>
  );
}

type LightboxItem = { url: string; prompt: string; mediaType: "image" | "video"; aspectRatio: string };

/** Крупный просмотр работы: медиа в своих пропорциях, справа описание и действия. Стрелки листают, Esc закрывает. */
function CreativeLightbox({
  items,
  index,
  ratio,
  isFavorite,
  downloading,
  onRatio,
  onNavigate,
  onClose,
  onDownload,
  onFavorite,
  onRepeat,
  onSimilar,
  onAnimate,
  onCopy,
  onImageMenu,
}: {
  onImageMenu: (e: React.MouseEvent) => void;
  items: LightboxItem[];
  index: number;
  ratio: number;
  isFavorite: boolean;
  downloading: boolean;
  onRatio: (url: string, r: number) => void;
  onNavigate: (url: string) => void;
  onClose: () => void;
  onDownload: () => void;
  onFavorite: () => void;
  onRepeat: () => void;
  onSimilar: () => void;
  onAnimate: () => void;
  onCopy: () => void;
}) {
  const item = items[index];
  const go = (d: number) => {
    if (items.length < 2) return;
    onNavigate(items[(index + d + items.length) % items.length].url);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !document.fullscreenElement) onClose();
      if ((e.target as HTMLElement | null)?.closest?.('[aria-label="Видеоплеер"]')) return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  if (!item) return null;
  const isVideo = item.mediaType === "video";
  const action = "flex h-11 w-full items-center gap-3 rounded-full border border-[var(--hub-border-strong)] px-4 text-[14.5px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907] disabled:opacity-60";
  const arrow = "absolute top-1/2 z-10 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-[#070907] shadow-lg transition-transform hover:scale-105";

  return (
    <motion.div
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      className="fixed inset-0 z-[200] flex bg-black/85 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label="Просмотр работы"
      onClick={onClose}
    >
      <div className="relative flex min-w-0 flex-1 items-center justify-center p-6">
        {isVideo ? (
          <div
            key={item.url}
            onClick={(e) => e.stopPropagation()}
            style={{ width: `min(100%, calc((100dvh - 48px) * ${ratio}))`, aspectRatio: String(ratio) }}
          >
            <VideoPlayer src={proxiedHttpsMediaUrl(item.url)} className="h-full w-full rounded-[18px]" onRatio={(r) => onRatio(item.url, r)} />
          </div>
        ) : (
          <div key={item.url} onClick={(e) => e.stopPropagation()} onContextMenu={onImageMenu} className="flex max-h-full max-w-full items-center justify-center">
            <GalleryProxiedImg
              remoteUrl={item.url}
              alt={item.prompt || "Работа"}
              serveFilePreviewWidth={GALLERY_LIGHTBOX_SERVE_WIDTH}
              className="block h-auto w-auto max-w-full rounded-[18px] object-contain"
              style={{ maxHeight: "calc(100dvh - 48px)" }}
              onLoad={(e) => onRatio(item.url, e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
              fallback={<p className="text-[15px] text-white/80">Файл больше недоступен</p>}
            />
          </div>
        )}
        {items.length > 1 ? (
          <>
            <button type="button" onClick={(e) => { e.stopPropagation(); go(-1); }} className={`${arrow} left-4`} aria-label="Предыдущая">
              <ArrowRight className="h-5 w-5 rotate-180" />
            </button>
            <button type="button" onClick={(e) => { e.stopPropagation(); go(1); }} className={`${arrow} right-4`} aria-label="Следующая">
              <ArrowRight className="h-5 w-5" />
            </button>
          </>
        ) : null}
      </div>

      <aside
        className="flex w-[340px] max-w-[42vw] shrink-0 flex-col gap-4 p-5"
        style={{ backgroundColor: "var(--hub-canvas)" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <p className="text-[14px] font-medium text-[var(--hub-text-muted)]">
            {isVideo ? "Видео" : "Фото"} · {item.aspectRatio}
            {items.length > 1 ? ` · ${index + 1} из ${items.length}` : ""}
          </p>
          <button type="button" onClick={onClose} className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--hub-border-strong)] hover:border-[#070907]" aria-label="Закрыть">
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto">
          <p className="mb-1.5 text-[12.5px] font-medium uppercase tracking-[0.14em] text-[var(--hub-text-subtle)]">Описание</p>
          <p className="whitespace-pre-wrap break-words text-[15px] leading-relaxed text-[var(--hub-text)]">{item.prompt || "Без описания"}</p>
          {item.prompt ? (
            <button type="button" onClick={onCopy} className="mt-3 inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hub-border-card)] px-3 text-[13px] font-medium text-[var(--hub-text-muted)] hover:border-[#070907] hover:text-[var(--hub-text)]">
              <Copy className="h-3.5 w-3.5" />
              Копировать
            </button>
          ) : null}
        </div>

        <div className="flex flex-col gap-2">
          <button type="button" onClick={onRepeat} className={action}>
            <RefreshCw className="h-[18px] w-[18px]" />
            Повторить с этим описанием
          </button>
          {!isVideo ? (
            <>
              <button type="button" onClick={onSimilar} className={action}>
                <Layers className="h-[18px] w-[18px]" />
                Сделать похожее
              </button>
              <button type="button" onClick={onAnimate} className={action}>
                <Video className="h-[18px] w-[18px]" />
                Оживить в видео
              </button>
            </>
          ) : null}
          <button type="button" onClick={onFavorite} className={action} aria-pressed={isFavorite}>
            <Heart className={`h-[18px] w-[18px] ${isFavorite ? "fill-rose-500 text-rose-500" : ""}`} />
            {isFavorite ? "В избранном" : "В избранное"}
          </button>
          <button type="button" onClick={onDownload} disabled={downloading} className="flex h-12 w-full items-center justify-center gap-2 rounded-full bg-[var(--hub-lime)] text-[16px] font-semibold text-[var(--hub-on-lime)] transition-colors hover:bg-[var(--hub-lime-edge)] disabled:opacity-60">
            {downloading ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
            Скачать
          </button>
        </div>
      </aside>
    </motion.div>
  );
}

export default function FreeGeneration() {
  const router = useRouter();
  const { showToast } = useToast();
  const { showBadge: profileUpdateBadge, dismissProfileUpdateBadge } = useProfileUpdateBadge();

  // Состояние для слайдов
  // Варианты теперь хранят и URL, и aspectRatio, и исходный промпт для каждого изображения
  type Variant = {
    url: string;
    aspectRatio: "3:4" | "4:3" | "9:16" | "1:1" | "16:9" | "21:9";
    prompt?: string | null;
    mediaType?: "image" | "video";
  };
  type Slide = {
    id: number;
    imageUrl: string | null;
    variants: Variant[];
    prompt: string | null;
    scenario: string | null;
    aspectRatio: "3:4" | "4:3" | "9:16" | "1:1" | "16:9" | "21:9";
    pendingVideoTaskId?: string;
    /** Метка времени постановки задачи (после успешного ответа API с taskId) */
    pendingVideoStartedAt?: number;
    pendingVideoError?: string;
    pendingVideoAspect?: string;
    pendingVideoGenerationMode?: "free" | "for-product";
  };
  const [slides, setSlides] = useState<Slide[]>([]);
  const [activeSlideId, setActiveSlideId] = useState<number | null>(null);
  const [slidePrompt, setSlidePrompt] = useState("");
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [slideAspectRatio, setSlideAspectRatio] = useState<"3:4" | "4:3" | "9:16" | "1:1">("3:4");
  const [isGeneratingSlide, setIsGeneratingSlide] = useState(false);
  /** Метка времени непосредственно перед POST на /api/generate-free или generate-for-product */
  const [photoGenStartedAtMs, setPhotoGenStartedAtMs] = useState<number | null>(null);
  /** null — первые 4 с строка скрыта; затем 1, 2, 3… */
  const [photoGenTimerSeconds, setPhotoGenTimerSeconds] = useState<number | null>(null);
  // Отдельный флаг для запуска видео-задачи (не блокирует ленту)
  const [isVideoStarting, setIsVideoStarting] = useState(false);
  const [viewingImage, setViewingImage] = useState<string | null>(null);
  const [viewingPrompt, setViewingPrompt] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false);
  
  // Состояние для левой панели и режимов
  const [activeLibraryTab, setActiveLibraryTab] = useState<"my-creativity" | "favorites">("my-creativity");
  const [favoriteImages, setFavoriteImages] = useState<string[]>([]);
  /** Скачивание вариантов: спиннер только на нажатой карточке; разные файлы — параллельно. */
  const [mediaDownloadBusyKeys, setMediaDownloadBusyKeys] = useState<string[]>([]);
  // Инициализируем из localStorage — чтобы режим сохранялся после перезагрузки
  // Важно: не читаем localStorage во время SSR/первого рендера, чтобы не ловить hydration-mismatch.
  // Читаем localStorage после mount.
  const [mediaMode, setMediaModeRaw] = useState<"photo" | "video">("photo");
  /**
   * Режим один. Внутри генератор сам выбирает путь: если выбран сценарий (студия, интерьер, макро, с человеком),
   * фото собирается «для товара» по первому референсу; во всех остальных случаях это свободная генерация по описанию и референсам.
   * Видео всегда идёт через видео-модели (Стандарт, Про, Синхрон).
   */
  const generationMode = "free" as "free" | "for-product";

  // Обёртка, сохраняющая режим в localStorage
  const setMediaMode = (v: "photo" | "video") => {
    localStorage.setItem("karto_mediaMode", v);
    setMediaModeRaw(v);
  };

  // Загрузка persisted режимов после первого mount (без SSR mismatch)
  useEffect(() => {
    try {
      const savedMedia = localStorage.getItem("karto_mediaMode");
      setMediaModeRaw(savedMedia === "video" ? "video" : "photo");
    } catch {
      // no-op: localStorage может быть недоступен
    }
  }, []);

  // Видео-настройки (только UI, без подключения к генерации)
  const [videoMode, setVideoMode] = useState<"standard" | "pro" | "sync">("standard");
  const [videoParamsOpen, setVideoParamsOpen] = useState(false);
  const [videoModeOpen, setVideoModeOpen] = useState(false);
  const [photoAspectOpen, setPhotoAspectOpen] = useState(false);
  const [feedFilter, setFeedFilter] = useState<"all" | "photo" | "video">("all");
  const [isDraggingFile, setIsDraggingFile] = useState(false);
  /** Только что скачанные карточки: на пару секунд показываем галочку */
  const [downloadedKeys, setDownloadedKeys] = useState<string[]>([]);
  /** Настоящие пропорции файлов (узнаём после загрузки), чтобы ничего не обрезалось и не растягивалось */
  const [mediaRatios, setMediaRatios] = useState<Record<string, number>>({});
  const reportRatio = (url: string, r: number) => {
    if (!isFinite(r) || r <= 0) return;
    setMediaRatios((prev) => (Math.abs((prev[url] ?? 0) - r) < 0.005 ? prev : { ...prev, [url]: r }));
  };
  const [isListening, setIsListening] = useState(false);
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const recognitionRef = useRef<any>(null);
  const voiceBaseRef = useRef("");
  const generateBtnRef = useRef<HTMLButtonElement | null>(null);
  const [videoModelSubmenuOpen, setVideoModelSubmenuOpen] = useState(false);
  const [videoDuration, setVideoDuration] = useState<"4s" | "5s" | "8s" | "10s" | "12s" | null>("4s");
  const [videoQuality, setVideoQuality] = useState<"480p" | "720p" | "1080p">("720p");
  const [videoAspect, setVideoAspect] = useState<"1:1" | "21:9" | "4:3" | "3:4" | "16:9" | "9:16">("9:16");
  const [videoSoundOn, setVideoSoundOn] = useState(false);
  const [videoFixedLens, setVideoFixedLens] = useState(false);
  const [videoInfographicsOn, setVideoInfographicsOn] = useState(false);
  const [videoStaticCameraOn, setVideoStaticCameraOn] = useState(true);

  // Референсные изображения для режима "Свободная" (до 14 штук)
  const [referenceImages, setReferenceImages] = useState<string[]>([]);

  // Motion Control (Синхрон) — reference image + reference video обязательны
  const [motionControlVideoDataUrl, setMotionControlVideoDataUrl] = useState<string | null>(null);
  const [motionControlVideoPreviewUrl, setMotionControlVideoPreviewUrl] = useState<string | null>(null);
  const [motionControlVideoDurationSec, setMotionControlVideoDurationSec] = useState<number | null>(null);
  const [syncCharacterOrientation, setSyncCharacterOrientation] = useState<"image" | "video">("video");

  const freeVideoTokenEstimate = useMemo(() => {
    if (generationMode !== "free" || mediaMode !== "video") return null;
    const durationMapStandard: Record<string, number> = { "4s": 4, "8s": 8, "12s": 12 };
    const durationMapPro: Record<string, number> = { "5s": 5, "10s": 10 };
    const durationNum =
      videoMode === "pro"
        ? (videoDuration && durationMapPro[videoDuration]) || 5
        : (videoDuration && durationMapStandard[videoDuration || "4s"]) || 4;
    return computeFreeVideoCreditCost({
      videoMode,
      resolution: videoQuality,
      durationSec: videoMode === "sync" ? 0 : durationNum,
      generateAudio: videoSoundOn,
      referenceVideoDurationSec:
        videoMode === "sync" ? motionControlVideoDurationSec ?? 0 : undefined,
    });
  }, [
    generationMode,
    mediaMode,
    videoMode,
    videoQuality,
    videoDuration,
    videoSoundOn,
    motionControlVideoDurationSec,
  ]);

  const productVideoTokenEstimate = useMemo(() => {
    if (generationMode !== "for-product" || mediaMode !== "video") return null;
    const d = videoDuration === "10s" ? 10 : 5;
    return computeProductVideoTokenCost({
      resolution: "1080p",
      durationSec: d,
      generateAudio: false,
    });
  }, [generationMode, mediaMode, videoDuration]);

  // Persist settings + references for Free Video mode.
  // - reference images: localStorage
  // - reference video (sync/motion-control): IndexedDB (base64 слишком большой для localStorage)
  const LOCAL_KEYS = {
    videoMode: "karto_videoMode",
    videoDuration: "karto_videoDuration",
    videoQuality: "karto_videoQuality",
    videoAspect: "karto_videoAspect",
    videoSoundOn: "karto_videoSoundOn",
    videoFixedLens: "karto_videoFixedLens",
    videoInfographicsOn: "karto_videoInfographicsOn",
    videoStaticCameraOn: "karto_videoStaticCameraOn",
    syncCharacterOrientation: "karto_syncCharacterOrientation",
    referenceImages: "karto_referenceImages",
    motionControlVideoDurationSec: "karto_motionControlVideoDurationSec",
  } as const;

  const MOTION_DB = "karto_motion_control_db";
  const MOTION_STORE = "motion_refs";
  const MOTION_KEY = "motionControlReferenceVideo";

  const openMotionDb = async (): Promise<IDBDatabase> => {
    return new Promise((resolve, reject) => {
      try {
        const req = indexedDB.open(MOTION_DB, 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(MOTION_STORE)) {
            db.createObjectStore(MOTION_STORE);
          }
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
      } catch (e) {
        reject(e);
      }
    });
  };

  const motionDbPut = async (blob: Blob): Promise<void> => {
    const db = await openMotionDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MOTION_STORE, "readwrite");
      tx.objectStore(MOTION_STORE).put(blob, MOTION_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  };

  const motionDbGet = async (): Promise<Blob | null> => {
    const db = await openMotionDb();
    return await new Promise<Blob | null>((resolve, reject) => {
      const tx = db.transaction(MOTION_STORE, "readonly");
      const req = tx.objectStore(MOTION_STORE).get(MOTION_KEY);
      req.onsuccess = () => resolve((req.result as Blob) ?? null);
      req.onerror = () => reject(req.error);
    });
  };

  const motionDbDelete = async (): Promise<void> => {
    const db = await openMotionDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(MOTION_STORE, "readwrite");
      tx.objectStore(MOTION_STORE).delete(MOTION_KEY);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  };

  // Restore persisted Free-Video settings/references (no SSR mismatch).
  useEffect(() => {
    try {
      const savedVideoMode = localStorage.getItem(LOCAL_KEYS.videoMode);
      if (savedVideoMode === "avatar") {
        // Режим «Аватар» убран из продукта — мигрируем на Стандарт.
        setVideoMode("standard");
        try {
          localStorage.setItem(LOCAL_KEYS.videoMode, "standard");
        } catch {
          /* ignore */
        }
      } else if (
        savedVideoMode === "standard" ||
        savedVideoMode === "pro" ||
        savedVideoMode === "sync"
      ) {
        setVideoMode(savedVideoMode);
      }

      const savedVideoDuration = localStorage.getItem(LOCAL_KEYS.videoDuration);
      if (savedVideoDuration === "null") {
        setVideoDuration(null);
      } else if (
        savedVideoDuration === "4s" ||
        savedVideoDuration === "5s" ||
        savedVideoDuration === "8s" ||
        savedVideoDuration === "10s" ||
        savedVideoDuration === "12s"
      ) {
        setVideoDuration(savedVideoDuration);
      }

      const savedVideoQuality = localStorage.getItem(LOCAL_KEYS.videoQuality);
      if (
        savedVideoQuality === "480p" ||
        savedVideoQuality === "720p" ||
        savedVideoQuality === "1080p"
      ) {
        setVideoQuality(savedVideoQuality);
      }

      const savedVideoAspect = localStorage.getItem(LOCAL_KEYS.videoAspect);
      if (
        savedVideoAspect === "1:1" ||
        savedVideoAspect === "21:9" ||
        savedVideoAspect === "4:3" ||
        savedVideoAspect === "3:4" ||
        savedVideoAspect === "16:9" ||
        savedVideoAspect === "9:16"
      ) {
        setVideoAspect(savedVideoAspect);
      }

      const savedVideoSoundOn = localStorage.getItem(LOCAL_KEYS.videoSoundOn);
      if (savedVideoSoundOn === "true") setVideoSoundOn(true);
      if (savedVideoSoundOn === "false") setVideoSoundOn(false);

      const savedVideoFixedLens = localStorage.getItem(LOCAL_KEYS.videoFixedLens);
      if (savedVideoFixedLens === "true") setVideoFixedLens(true);
      if (savedVideoFixedLens === "false") setVideoFixedLens(false);

      const savedVideoInfographicsOn = localStorage.getItem(
        LOCAL_KEYS.videoInfographicsOn
      );
      if (savedVideoInfographicsOn === "true") setVideoInfographicsOn(true);
      if (savedVideoInfographicsOn === "false") setVideoInfographicsOn(false);

      const savedVideoStaticCameraOn = localStorage.getItem(
        LOCAL_KEYS.videoStaticCameraOn
      );
      if (savedVideoStaticCameraOn === "true") setVideoStaticCameraOn(true);
      if (savedVideoStaticCameraOn === "false") setVideoStaticCameraOn(false);

      const savedSyncOrientation = localStorage.getItem(
        LOCAL_KEYS.syncCharacterOrientation
      );
      if (savedSyncOrientation === "image") {
        setSyncCharacterOrientation("image");
      } else if (savedSyncOrientation === "video") {
        setSyncCharacterOrientation("video");
      }

      const savedRefsRaw = localStorage.getItem(LOCAL_KEYS.referenceImages);
      if (savedRefsRaw) {
        const parsed = JSON.parse(savedRefsRaw);
        if (Array.isArray(parsed) && parsed.every((x) => typeof x === "string")) {
          setReferenceImages(parsed);
        }
      }

      const savedMotionDurRaw = localStorage.getItem(
        LOCAL_KEYS.motionControlVideoDurationSec
      );
      if (savedMotionDurRaw) {
        const n = Number(savedMotionDurRaw);
        if (Number.isFinite(n)) setMotionControlVideoDurationSec(n);
      }
    } catch {
      // no-op
    }

    // Restore sync/motion reference video (if stored).
    void (async () => {
      try {
        const blob = await motionDbGet();
        if (!blob) return;
        const previewUrl = URL.createObjectURL(blob);
        setMotionControlVideoPreviewUrl(previewUrl);

        const reader = new FileReader();
        reader.onload = () => {
          setMotionControlVideoDataUrl(String(reader.result ?? ""));
        };
        reader.onerror = () => {
          setMotionControlVideoDataUrl(null);
        };
        reader.readAsDataURL(blob);
      } catch {
        // no-op
      }
    })();
  }, []);

  // Autosave settings + reference images.
  useEffect(() => {
    try {
      localStorage.setItem(LOCAL_KEYS.videoMode, videoMode);
      localStorage.setItem(
        LOCAL_KEYS.videoDuration,
        videoDuration === null ? "null" : videoDuration
      );
      localStorage.setItem(LOCAL_KEYS.videoQuality, videoQuality);
      localStorage.setItem(LOCAL_KEYS.videoAspect, videoAspect);
      localStorage.setItem(
        LOCAL_KEYS.videoSoundOn,
        videoSoundOn ? "true" : "false"
      );
      localStorage.setItem(
        LOCAL_KEYS.videoFixedLens,
        videoFixedLens ? "true" : "false"
      );
      localStorage.setItem(
        LOCAL_KEYS.videoInfographicsOn,
        videoInfographicsOn ? "true" : "false"
      );
      localStorage.setItem(
        LOCAL_KEYS.videoStaticCameraOn,
        videoStaticCameraOn ? "true" : "false"
      );
      localStorage.setItem(
        LOCAL_KEYS.syncCharacterOrientation,
        syncCharacterOrientation
      );
      localStorage.setItem(
        LOCAL_KEYS.referenceImages,
        JSON.stringify(referenceImages)
      );
      localStorage.setItem(
        LOCAL_KEYS.motionControlVideoDurationSec,
        motionControlVideoDurationSec === null
          ? ""
          : String(motionControlVideoDurationSec)
      );
    } catch {
      // localStorage can fail (quota/private mode). In that case we still
      // preserve the reference video via IndexedDB and don't block UI.
    }
  }, [
    videoMode,
    videoDuration,
    videoQuality,
    videoAspect,
    videoSoundOn,
    videoFixedLens,
    videoInfographicsOn,
    videoStaticCameraOn,
    syncCharacterOrientation,
    referenceImages,
    motionControlVideoDurationSec,
  ]);
  
  // Состояние для загрузки фото товара
  /** Фото товара для сценариев: первый загруженный референс */
  const productPhotoPreview: string | null = referenceImages[0] ?? null;
  
  // Состояние для профиля
  const [user, setUser] = useState<any>(null);
  const [showProfileMenu, setShowProfileMenu] = useState(false);
  const [creditBalance, setCreditBalance] = useState<number>(0);
  /** «Потолок» капсулы: сумма начисленных покупками кредитов; для высоты fill */
  const [creditCap, setCreditCap] = useState<number>(0);
  const [hasLoadedFeed, setHasLoadedFeed] = useState(false);
  const [isVideoGuideOpen, setIsVideoGuideOpen] = useState(false);
  const [isPhotoGuideOpen, setIsPhotoGuideOpen] = useState(false);
  const [shouldHighlightVideoGuide, setShouldHighlightVideoGuide] = useState(false);
  const [shouldHighlightPhotoGuide, setShouldHighlightPhotoGuide] = useState(false);

  const readFreeBrandMasterLs = () => {
    if (typeof window === "undefined") return false;
    try {
      return localStorage.getItem(LS_FREE_BRAND_MASTER) === "1";
    } catch {
      return false;
    }
  };

  const [freeBrandMaster, setFreeBrandMaster] = useState(readFreeBrandMasterLs);
  /** При включённом бренде панель открыта по умолчанию (как в мастере после шага онбординга). */
  const [freeBrandPanelOpen, setFreeBrandPanelOpen] = useState(readFreeBrandMasterLs);
  const [freeBrandToggles, setFreeBrandToggles] = useState<
    Record<FreeCreativityBrandToggleKey, boolean>
  >(() => ({ ...FREE_BRAND_TOGGLE_DEFAULTS }));
  const [freeBrandDraftJson, setFreeBrandDraftJson] = useState<Record<string, unknown> | null>(null);
  const [freeBrandWizardDone, setFreeBrandWizardDone] = useState(false);
  const freeBrandMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_FREE_BRAND_TOGGLES);
      if (raw) {
        const p = JSON.parse(raw) as Partial<Record<FreeCreativityBrandToggleKey, boolean>>;
        setFreeBrandToggles({ ...FREE_BRAND_TOGGLE_DEFAULTS, ...p });
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_FREE_BRAND_MASTER, freeBrandMaster ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [freeBrandMaster]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_FREE_BRAND_TOGGLES, JSON.stringify(freeBrandToggles));
    } catch {
      /* ignore */
    }
  }, [freeBrandToggles]);

  useEffect(() => {
    if (!freeBrandPanelOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const root = freeBrandMenuRef.current;
      if (root && !root.contains(e.target as Node)) setFreeBrandPanelOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [freeBrandPanelOpen]);

  useEffect(() => {
    if (!user?.id) {
      setFreeBrandDraftJson(null);
      setFreeBrandWizardDone(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const supabase = createBrowserClient();
      const row = await fetchUserBrandOnboarding(supabase, user.id);
      if (cancelled) return;
      if (!row) {
        setFreeBrandDraftJson(null);
        setFreeBrandWizardDone(false);
        return;
      }
      const dj = row.draft_json;
      const obj =
        dj && typeof dj === "object" && !Array.isArray(dj)
          ? (dj as Record<string, unknown>)
          : null;
      setFreeBrandDraftJson(obj);
      setFreeBrandWizardDone(Boolean(row.wizard_completed_at));
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  useEffect(() => {
    try {
      setShouldHighlightVideoGuide(localStorage.getItem(LS_VIDEO_GUIDE_OPENED) !== "1");
      setShouldHighlightPhotoGuide(localStorage.getItem(LS_PHOTO_GUIDE_OPENED) !== "1");
    } catch {
      setShouldHighlightVideoGuide(true);
      setShouldHighlightPhotoGuide(true);
    }
  }, []);

  useEffect(() => {
    if (!isGeneratingSlide || photoGenStartedAtMs === null) {
      setPhotoGenTimerSeconds(null);
      return;
    }
    const started = photoGenStartedAtMs;
    const tick = () => {
      const age = Date.now() - started;
      if (age < GENERATION_TIMER_SHOW_DELAY_MS) {
        setPhotoGenTimerSeconds(null);
      } else {
        setPhotoGenTimerSeconds(
          Math.floor((age - GENERATION_TIMER_SHOW_DELAY_MS) / 1000) + 1
        );
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [isGeneratingSlide, photoGenStartedAtMs]);

  const slideWithPendingVideo = useMemo(() => {
    if (activeSlideId == null) return undefined;
    return slides.find((s) => s.id === activeSlideId && s.pendingVideoTaskId);
  }, [slides, activeSlideId]);

  const [videoPendingTimerSeconds, setVideoPendingTimerSeconds] = useState<number | null>(null);

  useEffect(() => {
    const t0 = slideWithPendingVideo?.pendingVideoStartedAt;
    const pending = slideWithPendingVideo?.pendingVideoTaskId;
    if (!pending || t0 == null) {
      setVideoPendingTimerSeconds(null);
      return;
    }
    const tick = () => {
      const age = Date.now() - t0;
      if (age < GENERATION_TIMER_SHOW_DELAY_MS) {
        setVideoPendingTimerSeconds(null);
      } else {
        setVideoPendingTimerSeconds(
          Math.floor((age - GENERATION_TIMER_SHOW_DELAY_MS) / 1000) + 1
        );
      }
    };
    tick();
    const id = setInterval(tick, 250);
    return () => clearInterval(id);
  }, [slideWithPendingVideo?.pendingVideoTaskId, slideWithPendingVideo?.pendingVideoStartedAt]);

  const handleOpenVideoGuide = () => {
    try {
      localStorage.setItem(LS_VIDEO_GUIDE_OPENED, "1");
    } catch {
      /* ignore */
    }
    setShouldHighlightVideoGuide(false);
    setIsVideoGuideOpen(true);
  };

  const handleOpenPhotoGuide = () => {
    try {
      localStorage.setItem(LS_PHOTO_GUIDE_OPENED, "1");
    } catch {
      /* ignore */
    }
    setShouldHighlightPhotoGuide(false);
    setIsPhotoGuideOpen(true);
  };

  const feedStorageKey = user?.id ? `karto-feed-${user.id}` : "karto-feed-anon";
  const hasLoadedFeedRef = useRef(false);
  const videoMenuRef = useRef<HTMLDivElement | null>(null);
  // Защита от дублирования: множество уже обработанных taskId
  const processedTaskIdsRef = useRef<Set<string>>(new Set());
  const slidesRefForLongVideoCheck = useRef(slides);
  slidesRefForLongVideoCheck.current = slides;
  const longVideoGenWarnedRef = useRef<Set<string>>(new Set());
  const photoSlowGenWarnedRef = useRef(false);

  useEffect(() => {
    if (!isGeneratingSlide || photoGenStartedAtMs === null) {
      photoSlowGenWarnedRef.current = false;
      return;
    }
    const started = photoGenStartedAtMs;
    const id = setInterval(() => {
      if (photoSlowGenWarnedRef.current) return;
      if (Date.now() - started <= SLOW_PHOTO_GEN_WARN_AFTER_MS) return;
      photoSlowGenWarnedRef.current = true;
      showToast({
        type: "info",
        title: "Генерация задерживается",
        message:
          "Изображение всё ещё создаётся. Чаще всего это связано с медленным интернет-соединением; реже — с временными перегрузками на стороне платформы. Подождите ещё немного.",
        durationMs: SLOW_GEN_TOAST_DURATION_MS,
      });
    }, 3000);
    return () => clearInterval(id);
  }, [isGeneratingSlide, photoGenStartedAtMs, showToast]);

  useEffect(() => {
    const id = setInterval(() => {
      for (const s of slidesRefForLongVideoCheck.current) {
        const tid = s.pendingVideoTaskId;
        const t0 = s.pendingVideoStartedAt;
        if (!tid || t0 == null) continue;
        if (Date.now() - t0 <= SLOW_VIDEO_GEN_WARN_AFTER_MS) continue;
        if (longVideoGenWarnedRef.current.has(tid)) continue;
        longVideoGenWarnedRef.current.add(tid);
        showToast({
          type: "info",
          title: "Генерация затягивается",
          message:
            "Видео всё ещё в обработке — для сложных сцен это нормально. Чаще задержки даёт медленный интернет, реже — нагрузка на сервис. Дождитесь результата на этой странице.",
          durationMs: SLOW_GEN_TOAST_DURATION_MS,
        });
      }
    }, 4000);
    return () => clearInterval(id);
  }, [showToast]);

  // Сохранение изображения в Supabase через API (service_role на сервере)
  const saveImageToSupabase = async (params: {
    imageUrl: string;
    prompt: string | null;
    aspectRatio: "3:4" | "4:3" | "9:16" | "1:1";
    generationMode: "free" | "for-product";
    scenario: string | null;
  }) => {
    try {
      if (!user?.id) {
        console.warn("⚠️ Пользователь не авторизован, пропускаем сохранение в Supabase");
        return;
      }

      const response = await fetch("/api/free-feed/save", {
        method: "POST",
        headers: await feedHeaders(),
        body: JSON.stringify({
          userId: user.id,
          imageUrl: params.imageUrl,
          prompt: params.prompt,
          aspectRatio: params.aspectRatio,
          generationMode: params.generationMode,
          scenario: params.scenario,
          isFavorite: false,
        }),
      });

      const result = await response.json();

      if (!response.ok || !result.success) {
        // Тихая обработка ошибок - не логируем в консоль
      }
    } catch (error: any) {
      // Тихая обработка ошибок - не логируем в консоль
    }
  };

  // Сохранение видео в Supabase через API
  const saveVideoToSupabaseFeed = async (params: {
    videoUrl: string;
    prompt: string | null;
    aspectRatio: string;
    generationMode: "free" | "for-product";
  }) => {
    if (!user?.id) return;
    // Нормализуем aspectRatio — только допустимые значения
    const validRatios = ["3:4", "4:3", "9:16", "1:1", "16:9", "21:9"];
    const safeRatio = validRatios.includes(params.aspectRatio) ? params.aspectRatio : "9:16";
    try {
      const res = await fetch("/api/free-feed/save", {
        method: "POST",
        headers: await feedHeaders(),
        body: JSON.stringify({
          userId: user.id,
          imageUrl: null,
          videoUrl: params.videoUrl,
          mediaType: "video",
          prompt: params.prompt,
          aspectRatio: safeRatio,
          generationMode: params.generationMode,
          scenario: null,
          isFavorite: false,
        }),
      });
      if (!res.ok) {
        const err = await res.json().catch(() => ({}));
        console.error("[saveVideoToSupabaseFeed] ошибка сохранения:", err);
      }
    } catch (e) {
      console.error("[saveVideoToSupabaseFeed] network error:", e);
    }
  };

  // Поллинг статуса видео-задач — каждые 7 секунд, одна задача = один интервал
  useEffect(() => {
    const pending = slides.filter((s) => s.pendingVideoTaskId);
    if (pending.length === 0) return;

    // Запускаем поллинг только для НОВЫХ задач (ещё не обрабатываемых)
    const timers: { taskId: string; intervalId: ReturnType<typeof setInterval> }[] = [];

    for (const slide of pending) {
      const taskId = slide.pendingVideoTaskId!;

      // Пропускаем уже завершённые
      if (processedTaskIdsRef.current.has(taskId)) continue;

      const slideId = slide.id;

      const intervalId = setInterval(async () => {
        // Двойная проверка — предотвращает race condition
        if (processedTaskIdsRef.current.has(taskId)) {
          clearInterval(intervalId);
          return;
        }

        try {
          const { data: { session } } = await createBrowserClient().auth.getSession();
          const headers: Record<string, string> = { "Content-Type": "application/json" };
          if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;

          const res = await fetch(`/api/video-status/${taskId}`, { headers });
          const data = await res.json();

          if (data.status === "success" && data.videoUrl) {
            clearInterval(intervalId);
            // Атомарно помечаем как обработанный
            if (processedTaskIdsRef.current.has(taskId)) return;
            processedTaskIdsRef.current.add(taskId);

            // Сохраняем в Supabase — используем свежий userId из сессии (не из замыкания!)
            // Это важно: user из компонентного замыкания может быть null (stale closure)
            const freshUserId = session?.user?.id;
            if (freshUserId) {
              const validRatios = ["3:4", "4:3", "9:16", "1:1", "16:9", "21:9"];
              const safeRatio = slide.pendingVideoAspect && validRatios.includes(slide.pendingVideoAspect)
                ? slide.pendingVideoAspect
                : validRatios.includes(slide.aspectRatio)
                  ? slide.aspectRatio
                  : "9:16";
              const saveGenMode = slide.pendingVideoGenerationMode || "for-product";
              try {
                const saveRes = await fetch("/api/free-feed/save", {
                  method: "POST",
                  headers: await feedHeaders(),
                  body: JSON.stringify({
                    userId: freshUserId,
                    imageUrl: null,
                    videoUrl: data.videoUrl,
                    mediaType: "video",
                    prompt: slide.prompt,
                    aspectRatio: safeRatio,
                    generationMode: saveGenMode,
                    scenario: null,
                    isFavorite: false,
                  }),
                });
                if (!saveRes.ok) {
                    const saveText = await saveRes.text().catch(() => "");
                    let saveJson: any = null;
                    try {
                      saveJson = saveText ? JSON.parse(saveText) : null;
                    } catch {
                      saveJson = null;
                    }
                    // Для воспроизводимости логируем, но НЕ используем console.error,
                    // чтобы Next Dev overlay не подсвечивал это как "Console Error".
                    console.warn("[polling] Ошибка сохранения видео в Supabase:", {
                      status: saveRes.status,
                      body: saveJson ?? saveText,
                    });
                }
              } catch (saveErr) {
                  console.warn("[polling] Network error при сохранении видео:", saveErr);
              }
            } else {
                console.warn("[polling] freshUserId пустой — не удалось сохранить видео");
            }

            // Добавляем видео — только если URL ещё не в вариантах
            setSlides((prev) =>
              prev.map((s) => {
                if (s.id !== slideId) return s;
                // Дедупликация по URL
                if (s.variants.some((v) => v.url === data.videoUrl)) {
                  return {
                    ...s,
                    pendingVideoTaskId: undefined,
                    pendingVideoStartedAt: undefined,
                    pendingVideoError: undefined,
                    pendingVideoAspect: undefined,
                    pendingVideoGenerationMode: undefined,
                  };
                }
                const validARs: Variant["aspectRatio"][] = ["1:1", "3:4", "4:3", "9:16", "16:9", "21:9"];
                const rawAR = s.pendingVideoAspect || s.aspectRatio;
                const videoVariantAspect: Variant["aspectRatio"] = validARs.includes(rawAR as Variant["aspectRatio"])
                  ? (rawAR as Variant["aspectRatio"])
                  : "9:16";
                return {
                  ...s,
                  pendingVideoTaskId: undefined,
                  pendingVideoStartedAt: undefined,
                  pendingVideoError: undefined,
                  pendingVideoAspect: undefined,
                  pendingVideoGenerationMode: undefined,
                  variants: [
                    { url: data.videoUrl, aspectRatio: videoVariantAspect, prompt: s.prompt ?? "", mediaType: "video" as const },
                    ...s.variants,
                  ],
                };
              })
            );

            showToast({ type: "success", message: "Видео сгенерировано и добавлено в ленту!" });
          } else if (data.status === "failed") {
            clearInterval(intervalId);
            processedTaskIdsRef.current.add(taskId);
            if (typeof data.creditBalance === "number") setCreditBalance(Math.max(0, data.creditBalance));
            setSlides((prev) =>
              prev.map((s) =>
                s.id === slideId
                  ? {
                      ...s,
                      pendingVideoTaskId: undefined,
                      pendingVideoStartedAt: undefined,
                      pendingVideoError: data.error || "Не удалось сгенерировать видео",
                    }
                  : s
              )
            );
            showToast({
              type: "error",
              title: "Ошибка видео-генерации",
              message: data.error || "Не удалось сгенерировать видео. Попробуйте ещё раз.",
            });
          }
        } catch (e) {
          console.warn("[polling] Ошибка:", e);
        }
      }, 7000);

      timers.push({ taskId, intervalId });
    }

    return () => timers.forEach(({ intervalId }) => clearInterval(intervalId));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slides.map((s) => s.pendingVideoTaskId).join("|")]);

  // Проверка авторизации
  useEffect(() => {
    const checkUser = async () => {
      try {
        const supabase = createBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        setUser(session?.user || null);
      } catch (error: any) {
        console.warn("Ошибка проверки сессии:", error);
      }
    };
    checkUser();

    // Подписка на изменения авторизации
    try {
      const supabase = createBrowserClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user || null);
      });
      return () => subscription.unsubscribe();
    } catch (error) {
      return () => {};
    }
  }, []);

  // Закрытие меню профиля при клике вне его
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (showProfileMenu && !(event.target as Element).closest('.profile-menu-container')) {
        setShowProfileMenu(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [showProfileMenu]);

  // Загружаем баланс кредитов «Свободного творчества»
  useEffect(() => {
    if (!user?.id) {
      setCreditBalance(0);
      setCreditCap(0);
      return;
    }

    let mounted = true;
    (async () => {
      try {
        const supabase = createBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        if (!session?.access_token || !mounted) return;

        const response = await fetch("/api/subscription", {
          headers: { Authorization: `Bearer ${session.access_token}` },
        });
        if (!response.ok || !mounted) return;

        const payload = await response.json();
        if (!mounted) return;
        const subscription = payload?.subscription;
        const balance = Number(
          subscription?.creditBalance ??
            subscription?.videoTokenBalance ??
            payload?.creditBalance ??
            payload?.videoTokenBalance ??
            0
        );
        setCreditBalance(Number.isFinite(balance) ? Math.max(0, balance) : 0);
        const life = Number(subscription?.videoTokensLifetimePurchased ?? 0);
        const capBase = Number.isFinite(life) && life > 0 ? life : Math.max(0, balance);
        setCreditCap(Math.max(1, capBase, balance));
      } catch {
        // Тихая обработка: при ошибке просто не обновляем баланс
      }
    })();

    return () => {
      mounted = false;
    };
  }, [user?.id]);

  // Выход из аккаунта
  const handleLogout = async () => {
    try {
      const supabase = createBrowserClient();
      await supabase.auth.signOut();
      setShowProfileMenu(false);
      router.push("/");
    } catch (error: any) {
      console.error("Ошибка выхода:", error);
    }
  };

  // Сжимаем референс на клиенте (max 1200px, JPEG), чтобы KIE upload не падал по таймауту
  const compressReferenceFile = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const img = document.createElement("img");
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const maxW = 1200;
        let w = img.width;
        let h = img.height;
        if (w > maxW) {
          h = Math.round((h * maxW) / w);
          w = maxW;
        }
        const canvas = document.createElement("canvas");
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Canvas not available"));
          return;
        }
        ctx.drawImage(img, 0, 0, w, h);
        try {
          const dataUrl = canvas.toDataURL("image/jpeg", 0.85);
          resolve(dataUrl);
        } catch (e) {
          reject(e);
        }
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error("Failed to load image"));
      };
      img.src = url;
    });
  };

  // Обработчик загрузки референсных изображений (для режима "Свободная")
  const handleReferenceImagesUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    addReferenceFiles(Array.from(e.target.files || []));
    e.target.value = "";
  };

  /** Добавляет изображения-референсы (из выбора файлов, вставки или перетаскивания) */
  const addReferenceFiles = (files: File[]) => {
    if (!files.length) return;

    // Лимит reference-images зависит от режима:
    // - Standard (seedance): максимум 2
    // - Pro (kling): максимум 1
    // - Sync (motion-control): максимум 1
    let maxRef = 4;
    if (generationMode === "free" && mediaMode === "video") {
      maxRef = videoMode === "standard" ? 2 : 1;
    }
    const remainingSlots = maxRef - referenceImages.length;
    if (remainingSlots <= 0) {
      showToast({
        type: "info",
        message:
          maxRef === 2
            ? "Модель поддерживает только 2 изображения!"
            : maxRef === 1
              ? "Модель поддерживает только 1 изображение!"
              : "В этом режиме референсы недоступны.",
      });
      return;
    }

    // Если пользователь выбрал больше допустимого — покажем предупреждение
    if (files.length > remainingSlots) {
      showToast({
        type: "info",
        message:
          maxRef === 2
            ? "Модель поддерживает только 2 изображения!"
            : maxRef === 1
              ? "Модель поддерживает только 1 изображение!"
              : "В этом режиме референсы недоступны.",
      });
    }

    const filesToProcess = files.slice(0, remainingSlots);

    filesToProcess.forEach(async (file) => {
      try {
        const dataUrl = await compressReferenceFile(file);
        setReferenceImages((prev) => {
          if (prev.length >= maxRef) return prev;
          return [...prev, dataUrl];
        });
        showToast({ type: "success", message: "Изображение добавлено в запрос" });
      } catch (err) {
        console.error("Ошибка сжатия референса:", err);
        showToast({ type: "error", message: "Не удалось обработать изображение" });
      }
    });
  };

  /** Избранное: сразу меняем на экране, при отказе сервера возвращаем как было */
  const toggleFavorite = async (url: string) => {
    const next = !favoriteImages.includes(url);
    setFavoriteImages((prev) => (next ? [...prev, url] : prev.filter((x) => x !== url)));
    if (!user?.id) return;
    try {
      const res = await fetch("/api/free-feed/update-favorite", {
        method: "POST",
        headers: await feedHeaders(),
        body: JSON.stringify({ imageUrl: url, isFavorite: next, userId: user.id }),
      });
      if (!res.ok) throw new Error("favorite failed");
    } catch {
      setFavoriteImages((prev) => (next ? prev.filter((x) => x !== url) : prev.includes(url) ? prev : [...prev, url]));
      showToast({ type: "error", message: "Не удалось обновить избранное. Проверьте соединение." });
    }
  };

  /** Голосовой ввод: распознавание речи браузером, текст дописывается в поле описания */
  const toggleVoiceInput = () => {
    if (isListening) {
      recognitionRef.current?.stop();
      return;
    }
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    const w = window as any;
    const SR = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!SR) {
      showToast({ type: "info", title: "Голосовой ввод недоступен", message: "Он работает в Chrome, Edge и Safari. Откройте KARTO в одном из них." });
      return;
    }
    try {
      const rec = new SR();
      rec.lang = "ru-RU";
      rec.interimResults = true;
      rec.continuous = true;
      voiceBaseRef.current = slidePrompt.trim() ? slidePrompt.trimEnd() + " " : "";
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onresult = (ev: any) => {
        let finalText = "";
        let interim = "";
        for (let i = 0; i < ev.results.length; i++) {
          const r = ev.results[i];
          if (r.isFinal) finalText += r[0].transcript;
          else interim += r[0].transcript;
        }
        setSlidePrompt((voiceBaseRef.current + finalText + interim).replace(/\s+/g, " ").trimStart());
      };
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      rec.onerror = (ev: any) => {
        const code = ev?.error;
        if (code === "not-allowed" || code === "service-not-allowed") {
          showToast({ type: "error", title: "Нет доступа к микрофону", message: "Разрешите микрофон для этого сайта в настройках браузера и попробуйте снова." });
        } else if (code === "audio-capture") {
          showToast({ type: "error", message: "Микрофон не найден. Подключите его и повторите." });
        } else if (code === "network") {
          showToast({ type: "error", message: "Для распознавания речи нужно подключение к интернету." });
        }
      };
      rec.onend = () => {
        setIsListening(false);
        recognitionRef.current = null;
      };
      recognitionRef.current = rec;
      rec.start();
      setIsListening(true);
    } catch {
      setIsListening(false);
      showToast({ type: "error", message: "Не удалось включить микрофон. Попробуйте ещё раз." });
    }
  };

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.stop();
      } catch {
        /* ignore */
      }
    };
  }, []);

  const nearestAspectRatio = (w: number, h: number): typeof videoAspect => {
    const ratio = w / h;
    const candidates: Array<{ ar: typeof videoAspect; val: number }> = [
      { ar: "1:1", val: 1 / 1 },
      { ar: "4:3", val: 4 / 3 },
      { ar: "3:4", val: 3 / 4 },
      { ar: "16:9", val: 16 / 9 },
      { ar: "9:16", val: 9 / 16 },
      { ar: "21:9", val: 21 / 9 },
    ];
    let best = candidates[0].ar;
    let bestDiff = Math.abs(ratio - candidates[0].val);
    for (const c of candidates) {
      const diff = Math.abs(ratio - c.val);
      if (diff < bestDiff) {
        bestDiff = diff;
        best = c.ar;
      }
    }
    return best;
  };

  // Обработчик загрузки reference video (для sync/motion-control)
  const handleMotionControlVideoUpload = async (
    e: React.ChangeEvent<HTMLInputElement>
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;

    const maxBytes = 100 * 1024 * 1024; // 100MB
    if (file.size > maxBytes) {
      showToast({
        type: "info",
        message: "Максимальный размер video — 100MB.",
      });
      return;
    }

    // Persist reference video across refreshes (without localStorage quotas).
    try {
      await motionDbPut(file);
    } catch {
      // no-op: we still keep in-memory state for current session
    }

    // Сбрасываем прошлое
    if (motionControlVideoPreviewUrl) {
      try {
        URL.revokeObjectURL(motionControlVideoPreviewUrl);
      } catch {
        // ignore
      }
    }
    setMotionControlVideoPreviewUrl(null);
    setMotionControlVideoDataUrl(null);
    setMotionControlVideoDurationSec(null);

    const blobUrl = URL.createObjectURL(file);
    setMotionControlVideoPreviewUrl(blobUrl);

    // 1) Достаём размеры видео и автоматически ставим aspect ratio
    const vid = document.createElement("video");
    vid.src = blobUrl;
    vid.muted = true;
    vid.preload = "metadata";
    vid.onloadedmetadata = () => {
      try {
        const vw = vid.videoWidth;
        const vh = vid.videoHeight;
        if (vw && vh) setVideoAspect(nearestAspectRatio(vw, vh));
        if (typeof vid.duration === "number" && Number.isFinite(vid.duration)) {
          setMotionControlVideoDurationSec(Math.max(0, Math.round(vid.duration)));
        }
      } catch {
        // ignore
      }
    };

    // 2) Читаем видео в dataURL (для бэкенда)
    const reader = new FileReader();
    reader.onload = () => {
      const res = reader.result;
      if (!res || typeof res !== "string") {
        showToast({ type: "error", message: "Видео не удалось прочитать (пустой result)." });
        return;
      }
      // Должен быть data URL: data:<mime>;base64,<...>
      if (!res.startsWith("data:") || !res.includes(";base64,")) {
        showToast({ type: "error", message: "Видео формат не dataURL base64. Попробуйте ещё раз." });
        return;
      }
      setMotionControlVideoDataUrl(res);
    };
    reader.onerror = () => {
      showToast({
        type: "error",
        message: "Не удалось прочитать видео файл.",
      });
    };
    reader.readAsDataURL(file);

    e.target.value = "";
  };

  const handleMotionControlVideoRemove = () => {
    if (motionControlVideoPreviewUrl) {
      try {
        URL.revokeObjectURL(motionControlVideoPreviewUrl);
      } catch {
        // ignore
      }
    }
    void (async () => {
      try {
        await motionDbDelete();
      } catch {
        // no-op
      }
    })();
    setMotionControlVideoPreviewUrl(null);
    setMotionControlVideoDataUrl(null);
    setMotionControlVideoDurationSec(null);
  };

  // Скрываем Footer на этой странице
  useEffect(() => {
    const footer = document.querySelector('footer');
    if (footer) {
      footer.style.display = 'none';
    }
    return () => {
      if (footer) {
        footer.style.display = '';
      }
    };
  }, []);

  // ───── Несколько вариантов, цвета генерации, колонки ленты ─────
  const [photoCount, setPhotoCountRaw] = useState<1 | 2 | 4>(1);
  const setPhotoCount = (n: 1 | 2 | 4) => {
    setPhotoCountRaw(n);
    try {
      localStorage.setItem("karto_photo_count", String(n));
    } catch {
      /* ignore */
    }
  };
  const [pendingPhotos, setPendingPhotos] = useState<Array<{ key: string; ratio: number; color: number; startedAt: number }>>([]);
  const genColorRef = useRef(0);
  /** Следующий цвет анимации из десяти (запоминаем между визитами) */
  const nextGenColor = () => {
    const c = genColorRef.current;
    genColorRef.current = (c + 1) % 10;
    try {
      localStorage.setItem("karto_gen_color", String(genColorRef.current));
    } catch {
      /* ignore */
    }
    return c;
  };
  const [videoGenColor, setVideoGenColor] = useState(1);
  const [feedColumns, setFeedColumns] = useState(4);
  useEffect(() => {
    try {
      const n = Number(localStorage.getItem("karto_photo_count"));
      if (n === 2 || n === 4) setPhotoCountRaw(n);
      genColorRef.current = Number(localStorage.getItem("karto_gen_color")) || 0;
    } catch {
      /* ignore */
    }
    const onResize = () => {
      const w = window.innerWidth;
      setFeedColumns(w >= 1180 ? 4 : w >= 860 ? 3 : 2);
    };
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  // ───── Контекстное меню по правой кнопке на изображении ─────
  const [imageMenu, setImageMenu] = useState<{ x: number; y: number; url: string; el: HTMLImageElement | null } | null>(null);
  const openImageMenu = (e: React.MouseEvent, url: string) => {
    e.preventDefault();
    e.stopPropagation();
    const el = (e.currentTarget as HTMLElement).querySelector("img") ?? (e.target instanceof HTMLImageElement ? e.target : null);
    setImageMenu({ x: Math.min(e.clientX, window.innerWidth - 250), y: Math.min(e.clientY, window.innerHeight - 220), url, el });
  };
  useEffect(() => {
    if (!imageMenu) return;
    const close = () => setImageMenu(null);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setImageMenu(null);
    };
    window.addEventListener("click", close);
    window.addEventListener("resize", close);
    window.addEventListener("wheel", close);
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("click", close);
      window.removeEventListener("resize", close);
      window.removeEventListener("wheel", close);
      window.removeEventListener("keydown", onKey);
    };
  }, [imageMenu]);

  /** Копирует саму картинку (не ссылку) в буфер обмена */
  const copyImageToClipboard = async (url: string, fallbackEl: HTMLImageElement | null) => {
    try {
      const toPng = async () => {
        const load = (src: string) =>
          new Promise<HTMLImageElement>((resolve, reject) => {
            const img = new window.Image();
            img.crossOrigin = "anonymous";
            img.onload = () => resolve(img);
            img.onerror = () => reject(new Error("load"));
            img.src = src;
          });
        let img: HTMLImageElement;
        try {
          img = await load(proxiedHttpsMediaUrl(url));
        } catch {
          if (!fallbackEl?.naturalWidth) throw new Error("load");
          img = fallbackEl;
        }
        const canvas = document.createElement("canvas");
        canvas.width = img.naturalWidth;
        canvas.height = img.naturalHeight;
        canvas.getContext("2d")!.drawImage(img, 0, 0);
        return await new Promise<Blob>((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error("blob"))), "image/png"));
      };
      // Промис передаём сразу: так браузер не теряет разрешение на запись, пока готовится картинка
      await navigator.clipboard.write([new ClipboardItem({ "image/png": toPng() })]);
      showToast({ type: "success", message: "Изображение скопировано", durationMs: 2200 });
    } catch (error) {
      console.warn("copy image:", error);
      showToast({ type: "error", message: "Не получилось скопировать картинку. Скачайте её кнопкой." });
    }
  };

  const downloadFeedImage = async (url: string) => {
    const busyKey = `menu::${url}`;
    if (mediaDownloadBusyKeys.includes(busyKey)) return;
    setMediaDownloadBusyKeys((prev) => [...prev, busyKey]);
    try {
      await triggerDownloadFromRemoteUrl({ url, mediaType: "image", filenameBase: `karto-creative-${Date.now()}` });
      showToast({ type: "success", message: "Изображение сохранено", durationMs: 2200 });
    } catch (error) {
      showToast({ type: "error", message: error instanceof Error ? error.message : "Не удалось скачать. Попробуйте ещё раз." });
    } finally {
      setMediaDownloadBusyKeys((prev) => prev.filter((k) => k !== busyKey));
    }
  };

  // ───── Запуски, не дождавшиеся ответа (страницу обновили): забираем результат из ленты ─────
  type PhotoJob = { id: string; startedAt: number; total: number; aspect: string; prompt: string };
  const JOBS_KEY = `karto-free-jobs-${user?.id ?? "anon"}`;
  const readJobs = (): PhotoJob[] => {
    try {
      const raw = JSON.parse(localStorage.getItem(JOBS_KEY) || "[]");
      return Array.isArray(raw) ? raw.filter((j) => Date.now() - j.startedAt < 12 * 60_000) : [];
    } catch {
      return [];
    }
  };
  const writeJobs = (jobs: PhotoJob[]) => {
    try {
      localStorage.setItem(JOBS_KEY, JSON.stringify(jobs));
    } catch {
      /* ignore */
    }
  };

  useEffect(() => {
    if (!hasLoadedFeed || !user?.id) return;
    const jobs = readJobs();
    writeJobs(jobs);
    if (jobs.length === 0) return;
    let stopped = false;
    setPendingPhotos(
      jobs.flatMap((j) => {
        const [w, h] = j.aspect.split(":").map(Number);
        return Array.from({ length: j.total }, (_, i) => ({ key: `${j.id}-${i}`, ratio: w / h || 1, color: nextGenColor(), startedAt: j.startedAt }));
      })
    );
    const tick = async () => {
      if (stopped) return;
      try {
        const res = await fetch(`/api/free-feed/list?userId=${user.id}`, { headers: await feedHeaders() });
        const result = await res.json();
        const rows: Array<{ image_url?: string; prompt?: string | null; aspect_ratio?: string; created_at?: string }> = result?.data ?? [];
        const left: PhotoJob[] = [];
        for (const job of readJobs()) {
          const done = rows.filter(
            (r) => r.image_url && r.created_at && new Date(r.created_at).getTime() >= job.startedAt - 60_000 && (r.prompt ?? "") === job.prompt
          );
          if (done.length > 0) {
            setSlides((prev) =>
              prev.map((s, idx) => {
                if (idx !== 0) return s;
                const have = new Set((s.variants || []).map((v) => (typeof v === "string" ? v : v.url)));
                const fresh = done
                  .filter((r) => !have.has(r.image_url!))
                  .map((r) => ({ url: r.image_url!, aspectRatio: (r.aspect_ratio || job.aspect) as Variant["aspectRatio"], prompt: r.prompt ?? "", mediaType: "image" as const }));
                return fresh.length ? { ...s, variants: [...fresh, ...s.variants] } : s;
              })
            );
          }
          setPendingPhotos((prev) => {
            const mine = prev.filter((t) => t.key.startsWith(job.id));
            const keep = Math.max(0, job.total - done.length);
            return [...prev.filter((t) => !t.key.startsWith(job.id)), ...mine.slice(0, keep)];
          });
          if (done.length < job.total) left.push(job);
        }
        writeJobs(left);
        if (left.length === 0) {
          setPendingPhotos([]);
          stopped = true;
          clearInterval(timer);
        }
      } catch {
        /* попробуем в следующий раз */
      }
    };
    const timer = setInterval(tick, 6000);
    void tick();
    return () => {
      stopped = true;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLoadedFeed, user?.id]);

  // Загружаем ленту из Supabase (основной источник) и localStorage (fallback)
  useEffect(() => {
    if (typeof window === "undefined") return;
    setHasLoadedFeed(false);
    hasLoadedFeedRef.current = false;
    
    const loadFeed = async () => {
      try {
        // Пытаемся загрузить из Supabase, если пользователь авторизован
        // Сначала проверяем, что сессия действительно валидна
        if (user?.id) {
          try {
            // Дополнительная проверка сессии перед запросом
            const supabase = createBrowserClient();
            const { data: { session }, error: sessionError } = await supabase.auth.getSession();
            
            // Если сессия недействительна или отсутствует, НЕ ДЕЛАЕМ ЗАПРОС - используем localStorage
            if (sessionError || !session?.user || !session.user.id || session.user.id !== user.id) {
              // Сессия невалидна - просто переходим к localStorage без запроса
              } else {
              // Делаем запрос только если сессия валидна
              const response = await fetch(`/api/free-feed/list?userId=${user.id}`, { headers: await feedHeaders() });
              
              if (response.ok) {
                const result = await response.json();
                // Проверяем, что данные есть и не пустые
                if (result.success && Array.isArray(result.data) && result.data.length > 0) {
                  // Преобразуем данные из Supabase в формат slides
                  const feedItems = result.data;
                  const favoriteUrls: string[] = [];
                  
                  // Группируем по слайдам (один слайд со всеми вариантами)
                  const variants: Variant[] = feedItems
                    .filter((item: any) => item.image_url || item.video_url)
                    .map((item: any) => {
                      // Определяем тип: через media_type или по расширению URL (fallback когда миграция не применена)
                      const rawUrl: string = item.video_url || item.image_url || "";
                      const isVideo =
                        item.media_type === "video" ||
                        /\.(mp4|webm|mov)(\?|$)/i.test(rawUrl) ||
                        rawUrl.includes("/videos/") ||
                        rawUrl.includes("video_url");
                      const url = isVideo ? (item.video_url || item.image_url) : item.image_url;
                      if (item.is_favorite && url) favoriteUrls.push(url);
                      return {
                        url,
                        aspectRatio: item.aspect_ratio || "3:4",
                        prompt: item.prompt || null,
                        mediaType: isVideo ? "video" as const : "image" as const,
                      };
                    });
                  
                  if (variants.length > 0) {
                    const slide = {
                      id: 1,
                      imageUrl: variants[0].url,
                      variants, // Все варианты из Supabase
                      prompt: variants[0].prompt || null,
                      scenario: feedItems[0]?.scenario || null,
                      aspectRatio: variants[0].aspectRatio,
                    };
                    // Незавершённые видео помним локально: после обновления страницы продолжаем ждать результат
                    try {
                      const cached = JSON.parse(localStorage.getItem(feedStorageKey) || "null");
                      const pendingSlide = cached?.slides?.find((x: { pendingVideoTaskId?: string }) => x?.pendingVideoTaskId);
                      if (pendingSlide) {
                        Object.assign(slide, {
                          pendingVideoTaskId: pendingSlide.pendingVideoTaskId,
                          pendingVideoStartedAt: pendingSlide.pendingVideoStartedAt,
                          pendingVideoAspect: pendingSlide.pendingVideoAspect,
                          pendingVideoGenerationMode: pendingSlide.pendingVideoGenerationMode,
                          prompt: pendingSlide.prompt ?? slide.prompt,
                        });
                      }
                    } catch {
                      /* ignore */
                    }
                    // Устанавливаем данные синхронно
                    setSlides([slide]);
                    setActiveSlideId(1);
                    setFavoriteImages(favoriteUrls);
                    // Устанавливаем hasLoadedFeed после установки всех данных
                    setHasLoadedFeed(true);
                    hasLoadedFeedRef.current = true;
                    return; // Успешно загрузили из Supabase
                  }
                }
              }
            }
          } catch (supabaseError: any) {
            // Тихая обработка ошибок - не логируем в консоль, просто используем localStorage
            // Игнорируем все ошибки при загрузке из Supabase
          }
        }
        
        // Fallback: загружаем из localStorage
        const raw = localStorage.getItem(feedStorageKey);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (Array.isArray(parsed.slides) && parsed.slides.length > 0) {
            setSlides(parsed.slides);
            if (parsed.activeSlideId !== undefined && parsed.activeSlideId !== null) {
              setActiveSlideId(parsed.activeSlideId);
            } else if (parsed.slides[0]?.id) {
              setActiveSlideId(parsed.slides[0].id);
            }
            if (Array.isArray(parsed.favoriteImages)) {
              setFavoriteImages(parsed.favoriteImages);
            }
            setHasLoadedFeed(true);
            hasLoadedFeedRef.current = true;
            return; // Успешно загрузили из localStorage
          }
        }
      } catch (error) {
        console.warn("Не удалось загрузить ленту:", error);
        // Fallback на localStorage при ошибке
        try {
          const raw = localStorage.getItem(feedStorageKey);
          if (raw) {
            const parsed = JSON.parse(raw);
            if (Array.isArray(parsed.slides)) {
              setSlides(parsed.slides);
              if (parsed.activeSlideId !== undefined && parsed.activeSlideId !== null) {
                setActiveSlideId(parsed.activeSlideId);
              } else if (parsed.slides[0]?.id) {
                setActiveSlideId(parsed.slides[0].id);
              }
            }
            if (Array.isArray(parsed.favoriteImages)) {
              setFavoriteImages(parsed.favoriteImages);
            }
          }
        } catch (localError) {
          console.warn("Не удалось загрузить из localStorage:", localError);
        }
      } finally {
        setHasLoadedFeed(true);
        hasLoadedFeedRef.current = true;
      }
    };
    
    loadFeed();
  }, [feedStorageKey, user?.id]);

  // Сохраняем ленту и избранное в localStorage
  useEffect(() => {
    if (!hasLoadedFeedRef.current || typeof window === "undefined") return;
    try {
      const payload = {
        slides,
        favoriteImages,
        activeSlideId,
      };
      localStorage.setItem(feedStorageKey, JSON.stringify(payload));
    } catch (error) {
      console.warn("Не удалось сохранить ленту в localStorage:", error);
    }
  }, [slides, favoriteImages, activeSlideId, feedStorageKey]);

  // Создаем первый слайд после загрузки, если лента пустая
  useEffect(() => {
    if (!hasLoadedFeed) return;
    if (slides.length === 0) {
      const firstSlide = {
        id: 1,
        imageUrl: null,
        variants: [],
        prompt: "",
        scenario: null,
        aspectRatio: slideAspectRatio,
      };
      setSlides([firstSlide]);
      setActiveSlideId(1);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hasLoadedFeed]);

  /** Слайд из состояния может пропасть (смена аккаунта, localStorage); иначе галерея даёт `null` на весь экран. */
  useEffect(() => {
    if (!hasLoadedFeed || slides.length === 0) return;
    const exists =
      activeSlideId != null && slides.some((s) => s.id === activeSlideId);
    if (!exists) {
      setActiveSlideId(slides[0].id);
    }
  }, [hasLoadedFeed, slides, activeSlideId]);

  /** Прогрев кэша превью сетки (те же URL с ?mw=…), чтобы параллельно подготовить байты до отрисовки. */
  useEffect(() => {
    if (typeof window === "undefined" || !hasLoadedFeed) return;
    const slide = slides.find((s) => s.id === activeSlideId);
    if (!slide?.variants?.length) return;

    const hrefs: string[] = [];
    for (const v of slide.variants) {
      if (hrefs.length >= 28) break;
      const url = typeof v.url === "string" ? v.url.trim() : "";
      if (!url) continue;
      if (v.mediaType === "video") continue;
      hrefs.push(galleryGridProxiedUrl(url));
    }
    if (hrefs.length === 0) return;

    let cancelled = false;
    const kickoff = () => {
      if (cancelled) return;
      hrefs.forEach((href, idx) => {
        window.setTimeout(() => {
          if (cancelled) return;
          const img = document.createElement("img");
          img.decoding = "async";
          img.fetchPriority = idx < 10 ? "high" : "low";
          img.src = href;
        }, idx * 10);
      });
    };

    const ric = window.requestIdleCallback;
    if (typeof ric === "function") {
      const id = ric.call(window, kickoff, { timeout: 2500 });
      return () => {
        cancelled = true;
        window.cancelIdleCallback?.(id);
      };
    }
    const tid = window.setTimeout(kickoff, 64);
    return () => {
      cancelled = true;
      window.clearTimeout(tid);
    };
  }, [slides, activeSlideId, hasLoadedFeed]);

  // Закрытие видео-меню по клику вне него
  useEffect(() => {
    if (!videoModeOpen) return;

    const handleOutside = (event: MouseEvent | TouchEvent) => {
      const target = event.target as Node | null;
      if (videoMenuRef.current && target && !videoMenuRef.current.contains(target)) {
        setVideoModeOpen(false);
        setVideoModelSubmenuOpen(false);
      }
    };

    document.addEventListener("mousedown", handleOutside);
    document.addEventListener("touchstart", handleOutside);

    return () => {
      document.removeEventListener("mousedown", handleOutside);
      document.removeEventListener("touchstart", handleOutside);
    };
  }, [videoModeOpen]);

  // Нормализуем длительность при переключении режимов
  useEffect(() => {
    if (generationMode === "for-product" && mediaMode === "video") {
      if (videoDuration !== "5s" && videoDuration !== "10s") {
        setVideoDuration("5s");
      }
    } else if (generationMode === "free" && mediaMode === "video") {
      // В "Свободной" длительность зависит от видео-модели:
      // - Standard (seedance) => 4/8/12
      // - Pro (kling)      => 5/10
      if (videoMode === "standard") {
        if (videoDuration !== "4s" && videoDuration !== "8s" && videoDuration !== "12s") {
          setVideoDuration("4s");
        }
      } else if (videoMode === "pro") {
        if (videoDuration !== "5s" && videoDuration !== "10s") {
          setVideoDuration("5s");
        }
      } else {
        // sync: длительность не выбирается
      }
    }
  }, [generationMode, mediaMode, videoMode, videoDuration]);

  const freeBrandHasReadyProfile = Boolean(
    user?.id &&
      freeBrandWizardDone &&
      freeBrandDraftJson &&
      typeof freeBrandDraftJson === "object"
  );

  /** Бренд в промпте: свободное творчество и «Для товара», фото и видео. */
  /** Подмешивание онбординга в текст запроса — Studio: free + for-product, фото и видео. */
  const augmentFreePromptWithBrand = (raw: string) => {
    const t = raw.trim();
    if (!freeBrandHasReadyProfile || !freeBrandDraftJson) return t;
    const prefix = buildFreeCreativityBrandPromptPrefix(
      freeBrandDraftJson,
      freeBrandToggles,
      freeBrandMaster
    );
    return mergeFreeCreativityPrompt(raw, prefix);
  };

  return (
    <>
    <div
      className="relative flex h-dvh flex-col overflow-hidden"
      style={{ backgroundColor: "var(--hub-canvas)" }}
      suppressHydrationWarning
    >
      {/* Левая рейка: что создаём и библиотека */}
      <div
        data-tour="creative-sidebar"
        className="fixed bottom-0 left-0 top-0 z-[100] flex w-[88px] flex-col items-center border-r border-[var(--hub-border-card)] py-4"
        style={{ backgroundColor: "var(--hub-canvas)" }}
      >
        <Link href="/" aria-label="На главную KARTO" title="На главную KARTO" className="mb-2 outline-none transition-opacity hover:opacity-80">
          <KartoLogoMark size={42} />
        </Link>
        <BackToWorkshop compact className="mb-3" />

        <nav className="flex flex-col items-center gap-1.5" aria-label="Что создаём">
          {(
            [
              { id: "photo", label: "Фото", Icon: ImageIcon },
              { id: "video", label: "Видео", Icon: Video },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = mediaMode === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setMediaMode(id)}
                aria-pressed={active}
                className={`flex w-[68px] flex-col items-center gap-1 rounded-2xl py-2.5 outline-none transition-colors ${
                  active ? "bg-black/[0.07] text-[var(--hub-text)]" : "text-[var(--hub-text-muted)] hover:bg-black/[0.04] hover:text-[var(--hub-text)]"
                }`}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.1 : 1.7} />
                <span className={`text-[11.5px] leading-none ${active ? "font-semibold" : "font-medium"}`}>{label}</span>
              </button>
            );
          })}
        </nav>

        <div className="my-4 h-px w-10 bg-[var(--hub-border-card)]" />

        <nav className="flex flex-col items-center gap-1.5" aria-label="Библиотека">
          {(
            [
              { id: "my-creativity", label: "Работы", Icon: Layers },
              { id: "favorites", label: "Избранное", Icon: Heart },
            ] as const
          ).map(({ id, label, Icon }) => {
            const active = activeLibraryTab === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveLibraryTab(id)}
                aria-pressed={active}
                className={`flex w-[68px] flex-col items-center gap-1 rounded-2xl py-2.5 outline-none transition-colors ${
                  active ? "bg-black/[0.07] text-[var(--hub-text)]" : "text-[var(--hub-text-muted)] hover:bg-black/[0.04] hover:text-[var(--hub-text)]"
                }`}
              >
                <Icon className="h-[22px] w-[22px]" strokeWidth={active ? 2.1 : 1.7} />
                <span className={`text-[11.5px] leading-none ${active ? "font-semibold" : "font-medium"}`}>{label}</span>
              </button>
            );
          })}
        </nav>
      </div>

      {/* Центральная область: лента — внутренний скролл (обёртка flex + wheel во вложенных flex) */}
      <div className="relative min-h-0 flex-1 flex flex-col overflow-hidden">
        <div
          className="studio-feed-scroll min-h-0 flex-1 overflow-y-auto overflow-x-hidden overscroll-y-auto pt-0 pl-[108px] pr-5 pb-56 [-webkit-overflow-scrolling:touch]"
          style={{ background: "transparent" }}
        >
        {hasLoadedFeed && slides.length > 0 && (() => {
          const activeSlide =
            slides.find((s) => s.id === activeSlideId) ?? slides[0];
          if (!activeSlide) return null;
          
          // Нормализуем варианты: каждый вариант должен иметь url и aspectRatio
          const allVariants: Variant[] = activeSlide.variants && activeSlide.variants.length > 0
            ? activeSlide.variants.map(v => {
                if (typeof v === 'object' && 'url' in v && 'aspectRatio' in v) {
                  return {
                    url: (v as Variant).url,
                    aspectRatio: (v as Variant).aspectRatio,
                    prompt: (v as Variant).prompt ?? activeSlide.prompt ?? "",
                    mediaType: (v as Variant).mediaType ?? "image",
                  };
                }
                if (typeof v === 'string') {
                  return { url: v, aspectRatio: activeSlide.aspectRatio, prompt: activeSlide.prompt ?? "", mediaType: "image" as const };
                }
                return { url: String(v), aspectRatio: activeSlide.aspectRatio, prompt: activeSlide.prompt ?? "", mediaType: "image" as const };
              })
            : [];
          
          // Фильтруем по избранным, если выбран режим "Избранные"
          const byLibrary = activeLibraryTab === "favorites"
            ? allVariants.filter(variant => favoriteImages.includes(variant.url))
            : allVariants;
          const sortedVariants = feedFilter === "all" ? byLibrary : byLibrary.filter((v) => (feedFilter === "video" ? v.mediaType === "video" : v.mediaType !== "video"));
          
          // Плейсхолдерная пропорция для пустого состояния (используем текущий выбор)
          const placeholderAspectRatioValue = slideAspectRatio === "3:4" ? "3 / 4" 
            : slideAspectRatio === "4:3" ? "4 / 3"
            : slideAspectRatio === "9:16" ? "9 / 16" 
            : "1 / 1";

                // Под размер "в ленте" для видео (чтобы разные aspect ratio занимали одинаковую площадь)
                const getVideoCardWidth = (ar: string): number => {
                  const [w, h] = ar.split(":").map(Number);
                  if (!w || !h || Number.isNaN(w) || Number.isNaN(h)) return 400;
                  // Целевую площадь берем из текущего "эталона": 9:16 с шириной 320px
                  // area = width^2 * (H/W) = 320^2 * 16/9
                  const targetArea = 182_044;
                  return Math.max(280, Math.round(Math.sqrt(targetArea * (w / h))));
                };
          
          return (
            <div className="w-full">
              <div className="sticky top-0 z-30 mb-3 flex h-[80px] items-center gap-5" style={{ backgroundColor: "var(--hub-canvas)" }}>
                <span className="hidden shrink-0 xl:block">
                  <BackToWorkshop />
                </span>
                <h2 className="whitespace-nowrap text-[26px] font-semibold leading-none tracking-[-0.04em] text-[var(--hub-text)]">
                  {activeLibraryTab === "favorites" ? "Избранное" : "Мои работы"}
                  <span className="ml-2 align-middle text-[14px] font-medium tracking-normal text-[var(--hub-text-subtle)]">{sortedVariants.length || ""}</span>
                </h2>
                <div className="inline-flex rounded-full border border-[var(--hub-border-strong)] p-1" role="radiogroup" aria-label="Фильтр ленты">
                  {(
                    [
                      { id: "all", label: "Все" },
                      { id: "photo", label: "Фото" },
                      { id: "video", label: "Видео" },
                    ] as const
                  ).map((o) => (
                    <button
                      key={o.id}
                      type="button"
                      role="radio"
                      aria-checked={feedFilter === o.id}
                      onClick={() => setFeedFilter(o.id)}
                      className={`h-8 rounded-full px-4 text-[13.5px] font-semibold outline-none transition-colors ${feedFilter === o.id ? "bg-black/[0.08] text-[var(--hub-text)]" : "text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"}`}
                    >
                      {o.label}
                    </button>
                  ))}
                </div>
              </div>
              {sortedVariants.length === 0 && allVariants.length > 0 && !isGeneratingSlide ? (
                <div className="mb-6 rounded-[22px] border border-dashed border-[var(--hub-border-strong)] p-10 text-center text-[15px] text-[var(--hub-text-muted)]" >
                  {activeLibraryTab === "favorites" ? "В избранном пока пусто. Нажмите сердечко на понравившейся работе." : "В этом разделе пока ничего нет."}
                </div>
              ) : null}
              {(() => {
                // Раскладываем карточки по колонкам: каждая следующая идёт в самую короткую, поэтому любые форматы лежат ровно
                const [pvw, pvh] = (activeSlide.pendingVideoAspect || "9:16").split(":").map(Number);
                const videoRatio = pvw > 0 && pvh > 0 ? pvw / pvh : 9 / 16;
                  const renderCard = (variant: Variant, index: number) => {
                  // Универсальный расчёт CSS aspect-ratio из строки "W:H"
                  const arParts = variant.aspectRatio?.split(":").map(Number);
                  const variantAspectRatioValue = (arParts && arParts.length === 2 && !isNaN(arParts[0]) && !isNaN(arParts[1]))
                    ? `${arParts[0]} / ${arParts[1]}`
                    : "1 / 1";
                  
                  // Адаптивные размеры в зависимости от соотношения сторон для компактной мозаики
                  let baseWidth: number;
                  if (variant.mediaType === "video") {
                    baseWidth = getVideoCardWidth(variant.aspectRatio);
                  } else if (variant.aspectRatio === "4:3" || variant.aspectRatio === "16:9") {
                    baseWidth = 520; // Горизонтальные - шире
                  } else if (variant.aspectRatio === "21:9") {
                    baseWidth = 600; // Ультраширокие
                  } else if (variant.aspectRatio === "9:16") {
                    baseWidth = 320; // Вертикальные - уже, но выше
                  } else if (variant.aspectRatio === "3:4") {
                    baseWidth = 400; // Вертикальные средние
                  } else {
                    baseWidth = 400; // Квадратные и прочие
                  }
                  
                  const isFavorite = favoriteImages.includes(variant.url);
                  const ratio = mediaRatios[variant.url] ?? (arParts && arParts.length === 2 && arParts[0] > 0 && arParts[1] > 0 ? arParts[0] / arParts[1] : 1);
                  return (
                    <motion.div
                      key={`${variant.url}-${index}`}
                      initial={{ opacity: 0, y: 20, scale: 0.95 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      transition={{ 
                        duration: 0.4, 
                        ease: [0.25, 0.1, 0.25, 1],
                        opacity: { duration: 0.3 },
                        scale: { duration: 0.3 }
                      }}
                      layout
                      className="flex w-full min-w-0 flex-col"
                    >
                      <div
                        className={`relative group ${variant.mediaType === "video" ? "" : "cursor-pointer"}`}
                        style={{ width: "100%", aspectRatio: String(ratio) }}
                        onContextMenu={variant.mediaType === "video" ? undefined : (e) => openImageMenu(e, variant.url)}
                        onClick={() => {
                          // Для видео клик обрабатывается внутри VideoPlayer (play/pause)
                          if (variant.mediaType !== "video") {
                            setViewingImage(variant.url);
                            setViewingPrompt(variant.prompt ?? null);
                          }
                        }}
                      >
                      {variant.mediaType === "video" ? (
                        <VideoPlayer src={proxiedHttpsMediaUrl(variant.url)} className="w-full h-full rounded-[18px]" onRatio={(r) => reportRatio(variant.url, r)} />
                      ) : (
                        <GalleryProxiedImg
                          remoteUrl={variant.url}
                          previewMaxWidth={GALLERY_GRID_PROXY_MAX_WIDTH}
                          alt={`Вариант ${index + 1}`}
                          fallback={
                            <div className="flex h-full w-full flex-col items-center justify-center gap-2 rounded-lg border border-dashed border-[var(--hub-border-strong)] p-4 text-center text-[13.5px] leading-snug text-[var(--hub-text-muted)]">
                              <ImageIcon className="h-7 w-7" strokeWidth={1.5} />
                              Файл больше недоступен
                            </div>
                          }
                          className="w-full h-full object-cover rounded-[18px]"
                          onLoad={(e) => reportRatio(variant.url, e.currentTarget.naturalWidth / e.currentTarget.naturalHeight)}
                          width={baseWidth}
                          height={
                            variant.aspectRatio === "3:4"
                              ? Math.round((baseWidth * 4) / 3)
                              : variant.aspectRatio === "4:3"
                                ? Math.round((baseWidth * 3) / 4)
                                : variant.aspectRatio === "9:16"
                                  ? Math.round((baseWidth * 16) / 9)
                                  : baseWidth
                          }
                          loading={index < 12 ? "eager" : "lazy"}
                          fetchPriority={index < 4 ? "high" : "auto"}
                        />
                      )}
                      
                      {/* Бейдж типа и действия: появляются при наведении */}
                      {variant.mediaType === "video" ? (
                        <span className="pointer-events-none absolute left-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-white/95 px-2.5 py-1 text-[12px] font-semibold text-[var(--hub-text)] shadow-md">
                          <Video className="h-3.5 w-3.5" />
                          Видео
                        </span>
                      ) : null}
                      <div className="absolute right-3 top-3 z-20 flex items-center gap-2 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                        {(() => {
                            const maxRef =
                              mediaMode === "video"
                                ? videoMode === "standard"
                                  ? 2
                                  : 1
                                : 4;
                            return referenceImages.length < maxRef && maxRef > 0;
                          })() &&
                          variant.mediaType !== "video" && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              const isAlreadyAdded = referenceImages.some(
                                (img) => img === variant.url || img.includes(variant.url.split("/").pop() || "")
                              );
                              if (isAlreadyAdded) {
                                showToast({ type: "info", message: "Это изображение уже в запросе" });
                                return;
                              }
                              setReferenceImages((prev) => {
                                const maxRef = mediaMode === "video" ? (videoMode === "standard" ? 2 : 1) : 4;
                                if (prev.length >= maxRef) return prev;
                                return [...prev, variant.url];
                              });
                              showToast({ type: "success", message: "Добавлено в запрос как референс" });
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105"
                            title="Использовать как референс"
                            aria-label="Использовать как референс"
                          >
                            <Plus className="h-[18px] w-[18px]" />
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const newFavoriteState = !isFavorite;
                            if (newFavoriteState) {
                              setFavoriteImages((prev) => [...prev, variant.url]);
                            } else {
                              setFavoriteImages((prev) => prev.filter((img) => img !== variant.url));
                            }
                            if (user?.id) {
                              try {
                                const res = await fetch("/api/free-feed/update-favorite", {
                                  method: "POST",
                                  headers: await feedHeaders(),
                                  body: JSON.stringify({ imageUrl: variant.url, isFavorite: newFavoriteState, userId: user.id }),
                                });
                                if (!res.ok) throw new Error("favorite failed");
                              } catch {
                                // откатываем, чтобы сердечко не обманывало
                                setFavoriteImages((prev) =>
                                  newFavoriteState ? prev.filter((img) => img !== variant.url) : prev.includes(variant.url) ? prev : [...prev, variant.url]
                                );
                                showToast({ type: "error", message: "Не удалось обновить избранное. Проверьте соединение." });
                              }
                            }
                          }}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 shadow-md outline-none transition-transform hover:scale-105"
                          title={isFavorite ? "Убрать из избранного" : "В избранное"}
                          aria-label={isFavorite ? "Убрать из избранного" : "В избранное"}
                          aria-pressed={isFavorite}
                        >
                          <Heart className={`h-[18px] w-[18px] ${isFavorite ? "fill-rose-500 text-rose-500" : "text-[var(--hub-text)]"}`} />
                        </button>

                        <button
                          type="button"
                          onClick={async (e) => {
                            e.stopPropagation();
                            const busyKey = `${variant.url}::${index}`;
                            if (mediaDownloadBusyKeys.includes(busyKey)) return;
                            setMediaDownloadBusyKeys((prev) => (prev.includes(busyKey) ? prev : [...prev, busyKey]));
                            const base = `karto-${variant.mediaType === "video" ? "video" : "creative"}-${Date.now()}`;
                            try {
                              await triggerDownloadFromRemoteUrl({
                                url: variant.url,
                                mediaType: variant.mediaType === "video" ? "video" : "image",
                                filenameBase: base,
                                onFinally: () => setMediaDownloadBusyKeys((prev) => prev.filter((k) => k !== busyKey)),
                              });
                              setDownloadedKeys((prev) => [...prev, busyKey]);
                              setTimeout(() => setDownloadedKeys((prev) => prev.filter((k) => k !== busyKey)), 2200);
                              showToast({ type: "success", message: variant.mediaType === "video" ? "Видео сохранено" : "Изображение сохранено", durationMs: 2200 });
                            } catch (error: unknown) {
                              console.warn("Ошибка скачивания:", error);
                              showToast({
                                type: "error",
                                message: error instanceof Error ? error.message : "Не удалось скачать. Проверьте соединение и попробуйте снова.",
                              });
                            }
                          }}
                          disabled={mediaDownloadBusyKeys.includes(`${variant.url}::${index}`)}
                          className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105 disabled:opacity-60"
                          title={variant.mediaType === "video" ? "Скачать видео" : "Скачать изображение"}
                          aria-label="Скачать"
                        >
                          {mediaDownloadBusyKeys.includes(`${variant.url}::${index}`) ? (
                            <Loader2 className="h-[18px] w-[18px] animate-spin" />
                          ) : downloadedKeys.includes(`${variant.url}::${index}`) ? (
                            <motion.span initial={{ scale: 0.3, rotate: -30 }} animate={{ scale: 1, rotate: 0 }} transition={{ type: "spring", stiffness: 500, damping: 18 }} className="flex h-6 w-6 items-center justify-center rounded-full bg-[var(--hub-lime)] text-[var(--hub-on-lime)]">
                              <Check className="h-4 w-4" strokeWidth={3} />
                            </motion.span>
                          ) : (
                            <Download className="h-[18px] w-[18px]" />
                          )}
                        </button>

                        {(
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setViewingImage(variant.url);
                              setViewingPrompt(variant.prompt ?? null);
                            }}
                            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105"
                            title="Открыть крупно"
                            aria-label="Открыть крупно"
                          >
                            <Maximize2 className="h-[18px] w-[18px]" />
                          </button>
                        )}
                      </div>
                    </div>

                    {variant.prompt && variant.prompt.length > 0 ? (
                      <div className="mt-3 px-1">
                        <p
                          className="line-clamp-2 cursor-pointer text-[14.5px] leading-snug text-[var(--hub-text)] transition-colors hover:text-[var(--hub-text-muted)]"
                          onClick={(e) => {
                            e.stopPropagation();
                            setViewingPrompt(variant.prompt ?? null);
                            setViewingImage(variant.url);
                          }}
                          title="Нажмите, чтобы прочитать полностью"
                        >
                          {variant.prompt}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSlidePrompt(variant.prompt ?? "");
                              if (variant.mediaType === "video") {
                                setMediaMode("video");
                              } else {
                                setMediaMode("photo");
                                if (variant.aspectRatio === "3:4" || variant.aspectRatio === "4:3" || variant.aspectRatio === "9:16" || variant.aspectRatio === "1:1") {
                                  setSlideAspectRatio(variant.aspectRatio);
                                }
                              }
                              setTimeout(() => (document.querySelector('textarea[placeholder*="Опишите"]') as HTMLTextAreaElement | null)?.focus(), 60);
                              showToast({ type: "info", message: "Описание вставлено в поле. Измените и запустите заново.", durationMs: 3000 });
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hub-border-card)] px-3 text-[13px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]"
                            title="Взять это описание в поле ввода"
                          >
                            <RefreshCw className="h-3.5 w-3.5" />
                            Повторить
                          </button>
                          <button
                            type="button"
                            onClick={async (e) => {
                              e.stopPropagation();
                              try {
                                await navigator.clipboard.writeText(variant.prompt ?? "");
                                showToast({ type: "success", message: "Описание скопировано" });
                              } catch {
                                showToast({ type: "error", message: "Не удалось скопировать" });
                              }
                            }}
                            className="inline-flex h-8 items-center gap-1.5 rounded-full border border-[var(--hub-border-card)] px-3 text-[13px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]"
                            title="Копировать описание"
                          >
                            <Copy className="h-3.5 w-3.5" />
                            Копировать
                          </button>
                        </div>
                      </div>
                    ) : null}
                    </motion.div>
                  );
                  };

                const items: Array<{ key: string; ratio: number; caption: number; node: React.ReactNode }> = [];
                for (const t of pendingPhotos) {
                  items.push({ key: t.key, ratio: t.ratio, caption: 0, node: <CreativeGeneratingTile ratio={t.ratio} colorIndex={t.color} startedAt={t.startedAt} /> });
                }
                if (activeSlide.pendingVideoTaskId) {
                  items.push({ key: "video-pending", ratio: videoRatio, caption: 0, node: <CreativeGeneratingTile ratio={videoRatio} colorIndex={videoGenColor} kind="video" startedAt={activeSlide.pendingVideoStartedAt} /> });
                }
                if (activeSlide.pendingVideoError) {
                  items.push({
                    key: "video-error",
                    ratio: 4 / 3,
                    caption: 0,
                    node: (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-[18px] border border-[var(--hub-border-strong)] p-5 text-center" style={{ aspectRatio: "4 / 3" }} role="alert">
                        <p className="text-[15px] font-semibold text-[var(--hub-text)]">Видео не получилось</p>
                        <p className="text-[13px] leading-snug text-[var(--hub-text-muted)]">{activeSlide.pendingVideoError}</p>
                        <button type="button" className="text-[13px] font-semibold underline" onClick={() => setSlides((prev) => prev.map((x) => (x.id === activeSlide.id ? { ...x, pendingVideoError: undefined } : x)))}>
                          Скрыть
                        </button>
                      </div>
                    ),
                  });
                }
                sortedVariants.forEach((variant, index) => {
                  const [w, h] = (variant.aspectRatio || "1:1").split(":").map(Number);
                  const r = mediaRatios[variant.url] ?? (w > 0 && h > 0 ? w / h : 1);
                  items.push({ key: `${variant.url}-${index}`, ratio: r, caption: variant.prompt ? 0.3 : 0, node: renderCard(variant, index) });
                });
                const columns: Array<{ height: number; items: typeof items }> = Array.from({ length: feedColumns }, () => ({ height: 0, items: [] }));
                for (const item of items) {
                  const shortest = columns.reduce((best, c) => (c.height < best.height - 0.01 ? c : best), columns[0]);
                  shortest.items.push(item);
                  shortest.height += 1 / item.ratio + item.caption;
                }
                return (
                  <div className="grid w-full items-start gap-4" style={{ gridTemplateColumns: `repeat(${feedColumns}, minmax(0, 1fr))` }}>
                    {columns.map((column, i) => (
                      <div key={i} className="flex min-w-0 flex-col gap-5">
                        {column.items.map((item) => (
                          <div key={item.key}>{item.node}</div>
                        ))}
                      </div>
                    ))}
                  </div>
                );
              })()}
              
              {/* Заглушка показывается ТОЛЬКО если:
                  1. Данные загружены (hasLoadedFeed === true)
                  2. Есть активный слайд
                  3. У активного слайда НЕТ вариантов (variants пустой или не существует)
                  4. НЕ идет генерация
                  ВАЖНО: НЕ показываем заглушку, если есть данные в activeSlide.variants!
              */}
              {hasLoadedFeed &&
               activeSlide &&
               pendingPhotos.length === 0 &&
               (!activeSlide.variants || activeSlide.variants.length === 0) && 
               !isGeneratingSlide && 
               (() => {
                // Определяем размер для пустого состояния на основе текущего формата
                let emptyStateWidth: number;
                if (slideAspectRatio === "4:3") {
                  emptyStateWidth = 520;
                } else if (slideAspectRatio === "9:16") {
                  emptyStateWidth = 320;
                } else if (slideAspectRatio === "3:4") {
                  emptyStateWidth = 400;
                } else {
                  emptyStateWidth = 400;
                }
                
                return (
                  <>
                  <BackToWorkshop className="!fixed left-[104px] top-5 z-30" />
                  <div
                    className="relative bg-gray-100 flex items-center justify-center rounded-lg"
                    style={{ 
                      width: `${emptyStateWidth}px`,
                      aspectRatio: placeholderAspectRatioValue
                    }}
                  >
                    <div className="text-center p-8">
                      <Sparkles className="w-16 h-16 text-gray-300 mx-auto mb-4" />
                      <p className="text-gray-400 text-lg font-semibold">Готов к генерации</p>
                      <p className="text-gray-300 text-sm mt-2">Опишите слайд ниже и выберите сценарий</p>
                    </div>
                  </div>
                  </>
                );
              })()}
            </div>
          );
        })()}
      </div>
      </div>
      
      {/* Нижняя панель: Unified Command Capsule - всегда на месте */}
      <div className="fixed bottom-6 left-[88px] right-0 px-8 flex flex-col items-center justify-end gap-3 z-20">

        <motion.div
          data-tour="creative-workspace"
          layout
          transition={{ type: "spring", stiffness: 260, damping: 26 }}
          onDragOver={(e) => {
            if (Array.from(e.dataTransfer.types).includes("Files")) {
              e.preventDefault();
              setIsDraggingFile(true);
            }
          }}
          onDragLeave={() => setIsDraggingFile(false)}
          onDrop={(e) => {
            setIsDraggingFile(false);
            const imgs = Array.from(e.dataTransfer.files).filter((file) => file.type.startsWith("image/"));
            if (imgs.length > 0) {
              e.preventDefault();
              addReferenceFiles(imgs);
            }
          }}
          className={`relative flex w-full max-w-[860px] items-center rounded-[28px] border bg-[var(--hub-canvas)] p-3 shadow-[0_20px_50px_-30px_rgba(0,0,0,0.3)] transition-colors ${isDraggingFile ? "border-[#070907] bg-black/[0.03]" : "border-[var(--hub-border-strong)]"}`}
        >
          {/* Единая капсула: референсы и описание сверху, параметры и запуск снизу */}
          <div className="flex min-w-0 flex-1 flex-col gap-2">
            {freeBrandHasReadyProfile && (
              <div
                ref={freeBrandMenuRef}
                className="relative z-20 mb-[-5px] flex flex-wrap items-center gap-x-2 gap-y-1.5 px-2 pt-0"
              >
                <div className="flex min-w-0 flex-[1_1_160px] flex-wrap items-center gap-x-2 gap-y-1.5">
                  <div className="relative flex shrink-0 items-center">
                    <div
                      className={`inline-flex shrink-0 items-stretch overflow-hidden rounded-full border shadow-sm transition ${
                        freeBrandPanelOpen
                          ? "border-[#2E5A43]/35 bg-[#B9FF4B]/25 text-[#070907] shadow-[0_8px_28px_-18px_rgba(46,90,67,0.45)] backdrop-blur-md"
                          : freeBrandMaster
                            ? "border-[#070907]/14 bg-[#eaf8d4]/95 text-[#070907] backdrop-blur-md"
                            : "border-[#070907]/12 bg-white/72 text-[#070907] shadow-sm backdrop-blur-md ring-1 ring-white/40"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (!freeBrandMaster) {
                            setFreeBrandMaster(true);
                            setFreeBrandPanelOpen(true);
                          } else {
                            setFreeBrandPanelOpen((o) => !o);
                          }
                        }}
                        title="Открыть список полей бренда (когда включено)"
                        className="inline-flex max-w-[min(100vw-8rem,18rem)] items-center gap-1.5 px-2 py-1 text-left transition hover:bg-black/[0.04] md:gap-2 md:px-2.5 md:py-[0.28rem]"
                      >
                        <span className="text-[9px] font-bold uppercase tracking-[0.13em] text-[#070907]/82 md:text-[10px]">
                          Применить бренд
                        </span>
                        <motion.span
                          transition={{ type: "spring", stiffness: 440, damping: 30 }}
                          animate={{ rotate: freeBrandPanelOpen ? 180 : 0 }}
                          className="inline-flex"
                        >
                          <ChevronDown className="h-3 w-3 shrink-0 text-neutral-400 md:h-3.5 md:w-3.5" />
                        </motion.span>
                      </button>
                      <div
                        className="w-px shrink-0 self-stretch bg-[#070907]/12 min-h-[1.55rem]"
                        aria-hidden
                      />
                      <button
                        type="button"
                        role="switch"
                        aria-checked={freeBrandMaster}
                        aria-label={
                          freeBrandMaster
                            ? "Выключить учёт бренда в промпте"
                            : "Включить учёт бренда в промпте"
                        }
                        title={
                          freeBrandMaster
                            ? "Выключить бренд в промпте"
                            : "Включить бренд в промпте"
                        }
                        className="flex flex-shrink-0 items-center justify-center px-2 py-1 transition hover:bg-black/[0.05] md:px-2.5"
                        onClick={(e) => {
                          e.stopPropagation();
                          setFreeBrandMaster((m) => {
                            const next = !m;
                            if (!next) setFreeBrandPanelOpen(false);
                            else setFreeBrandPanelOpen(true);
                            return next;
                          });
                        }}
                      >
                        <span
                          className={`relative h-[16px] w-[28px] shrink-0 rounded-full transition-colors duration-200 ${
                            freeBrandMaster ? "bg-[#34C759]" : "bg-neutral-300/90"
                          }`}
                        >
                          <motion.span
                            transition={{ type: "spring", stiffness: 520, damping: 34 }}
                            className="pointer-events-none absolute left-[2px] top-[2px] h-[12px] w-[12px] rounded-full bg-white shadow-[0_1px_3px_rgba(0,0,0,0.18)]"
                            animate={{ x: freeBrandMaster ? 12 : 0 }}
                          />
                        </span>
                      </button>
                    </div>

                    <AnimatePresence>
                      {freeBrandMaster && freeBrandPanelOpen ? (
                        <motion.div
                          key="free-brand-context-panel"
                          initial={{ opacity: 0, y: 8, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.97 }}
                          transition={{ type: "spring", stiffness: 420, damping: 32 }}
                          className="absolute bottom-[calc(100%+10px)] left-0 z-50 w-[min(calc(100vw-4rem),360px)] max-w-[360px] rounded-[1.25rem] border border-[#070907]/12 bg-[#FDFCF9]/98 p-3.5 shadow-[0_24px_64px_-30px_rgba(7,9,7,0.5)] backdrop-blur-lg ring-1 ring-white/60"
                        >
                          <p className="border-b border-[#070907]/8 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400 md:text-[11px]">
                            УЧИТЫВАТЬ
                          </p>
                          <div className="mt-2.5 grid max-h-[min(52vh,300px)] grid-cols-2 gap-x-5 gap-y-1 overflow-y-auto overscroll-contain pr-0.5 [-webkit-overflow-scrolling:touch]">
                            {FREE_BRAND_CONTEXT_ROWS.map((item) => (
                              <IosToggleRow
                                key={item.key}
                                label={item.label}
                                checked={freeBrandToggles[item.key]}
                                onChange={(next) =>
                                  setFreeBrandToggles((prev) => ({ ...prev, [item.key]: next }))
                                }
                              />
                            ))}
                          </div>
                        </motion.div>
                      ) : null}
                    </AnimatePresence>
                  </div>
                  <p className="min-w-[min(100%,16rem)] max-w-xl flex-[1_1_160px] pb-0 text-[9px] leading-snug text-neutral-500 md:text-[10px]">
                    Одна кнопка: слева список полей, справа — вкл./выкл. Референсы — справа.
                  </p>
                </div>
              </div>
            )}
            

            {(referenceImages.length > 0 || (mediaMode === "video" && videoMode === "sync")) && (
              <div className="flex flex-wrap items-center gap-2 px-1 pt-1">
                  {/* Sync / Motion Control: reference video (tile слева рядом с фоткой) */}
                  {mediaMode === "video" && videoMode === "sync" && (
                    <>
                      {motionControlVideoPreviewUrl ? (
                        <div className="relative group flex-shrink-0 w-24 h-16">
                          <div className="relative w-full h-full rounded-2xl overflow-hidden border border-gray-300 bg-white">
                            <video
                              src={motionControlVideoPreviewUrl}
                              className="w-full h-full object-cover"
                              muted
                              controls={false}
                              playsInline
                              preload="metadata"
                            />

                            {/* Бейдж: что это видео + длительность */}
                            <div className="absolute top-1 left-1 bg-black/60 text-white text-[10px] font-semibold px-1.5 py-0.5 rounded">
                              {`Видео${motionControlVideoDurationSec !== null ? ` • ${motionControlVideoDurationSec}с` : ""}`}
                            </div>

                            {/* Крест на маленьком превью при наведении */}
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMotionControlVideoRemove();
                                }}
                                className="text-white text-5xl font-bold leading-none hover:text-gray-200 transition-colors flex items-center justify-center"
                                style={{
                                  lineHeight: "1",
                                  margin: 0,
                                  padding: 0,
                                  transform: "translateY(-2px)",
                                }}
                              >
                                ×
                              </button>
                            </div>
                          </div>

                          {/* Увеличенная версия — при hover проигрывает видео */}
                          <div className="absolute bottom-full left-0 mb-2 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity duration-200 z-50">
                            <div className="relative rounded-2xl overflow-hidden border-2 border-gray-300 bg-gray-100 shadow-2xl">
                              <video
                                src={motionControlVideoPreviewUrl}
                                className="block max-w-[320px] max-h-[384px] w-auto h-auto object-contain bg-black"
                                muted
                                controls={false}
                                playsInline
                                autoPlay
                                loop
                                preload="metadata"
                              />
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleMotionControlVideoRemove();
                                }}
                                className="absolute top-2 right-2 w-8 h-8 rounded-full bg-black/50 text-white flex items-center justify-center hover:bg-black/70 transition-colors"
                                aria-label="Удалить видео"
                              >
                                ×
                              </button>
                            </div>
                          </div>
                        </div>
                      ) : (
                        <label className="inline-flex items-center justify-center w-24 h-16 rounded-2xl border-2 border-dashed border-gray-400 bg-gray-50 text-gray-600 cursor-pointer hover:border-[#070907] hover:bg-gray-100 hover:text-[#070907] transition-all">
                          <Video className="w-5 h-5" />
                          <input
                            type="file"
                            accept="video/*"
                            onChange={handleMotionControlVideoUpload}
                            className="hidden"
                          />
                        </label>
                      )}
                    </>
                  )}


                  <div className="flex items-center gap-2 flex-1 min-w-0" suppressHydrationWarning>
                    {referenceImages.map((img, index) => {
                      return (
                        <div key={`${img}-${index}`} className="relative group flex-shrink-0 w-24 h-16">
                          {/* Маленькое превью - всегда видимо */}
                          <div className="relative w-full h-full rounded-2xl overflow-hidden border border-gray-300 bg-white">
                            <GalleryProxiedImg
                              remoteUrl={img}
                              previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
                              alt={`Референс ${index + 1}`}
                              className="w-full h-full object-cover"
                              loading="lazy"
                            />
                            {/* Крест на маленьком превью при наведении */}
                            <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setReferenceImages((prev) => prev.filter((_, i) => i !== index));
                                }}
                                className="text-white text-5xl font-bold leading-none hover:text-gray-200 transition-colors flex items-center justify-center"
                                style={{
                                  lineHeight: "1",
                                  margin: 0,
                                  padding: 0,
                                  transform: "translateY(-2px)",
                                }}
                              >
                                ×
                              </button>
                            </div>
                          </div>

                          {/* Увеличенная версия (как у фото) */}
                          <div className="absolute bottom-full left-0 mb-2 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity duration-200 z-50">
                            <div className="relative rounded-2xl overflow-hidden border-2 border-gray-300 bg-gray-100 shadow-2xl">
                              <GalleryProxiedImg
                                remoteUrl={img}
                                previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
                                alt={`Референс ${index + 1} увеличенный`}
                                className="block max-w-[320px] max-h-[384px] w-auto h-auto"
                                style={{ display: "block" }}
                                loading="eager"
                              />
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>


              </div>
            )}

              {isListening ? (
                <div className="mx-2 mb-1 mt-1 flex items-center gap-2.5 text-[13.5px] font-medium text-[var(--hub-text-muted)]" role="status">
                  <span className="flex h-4 items-end gap-[3px]" aria-hidden>
                    {[0, 1, 2, 3, 4].map((i) => (
                      <motion.span
                        key={i}
                        className="w-[3px] rounded-full bg-[#070907]"
                        animate={{ height: [4, 15, 6, 12, 4] }}
                        transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.12, ease: "easeInOut" }}
                      />
                    ))}
                  </span>
                  Слушаю. Говорите, текст появится в поле
                </div>
              ) : null}
              <textarea
                value={slidePrompt}
                onChange={(e) => {
                  setSlidePrompt(e.target.value);
                  const textarea = e.target;
                  const maxHeight = 200;

                  // Сбрасываем высоту для пересчета
                  textarea.style.height = "auto";
                  const scrollHeight = textarea.scrollHeight;

                  if (scrollHeight <= maxHeight) {
                    textarea.style.height = `${scrollHeight}px`;
                    textarea.style.overflowY = "hidden";
                  } else {
                    textarea.style.height = `${maxHeight}px`;
                    textarea.style.overflowY = "auto";
                  }
                }}
                placeholder={
                  mediaMode === "video"
                    ? "Опишите, какую анимацию вы хотите (например: товар мягко поворачивается, фон слегка оживает)..."
                    : "Опишите, что хотите создать: сцену, настроение, стиль..."
                }
                className="w-full bg-transparent px-2 pt-1 text-gray-900 placeholder:text-gray-400 text-[17px] leading-snug font-medium border-none outline-none resize-none"
                rows={1}
                style={{
                  height: "48px",
                  minHeight: "48px",
                  maxHeight: "200px",
                  paddingRight: "0px",
                }}
                ref={(textarea) => {
                  if (!textarea) return;
                  if (!slidePrompt) {
                    textarea.style.height = "48px";
                    textarea.style.overflowY = "hidden";
                    return;
                  }
                  textarea.style.height = "auto";
                  const h = Math.min(Math.max(textarea.scrollHeight, 48), 200);
                  textarea.style.height = `${h}px`;
                  textarea.style.overflowY = textarea.scrollHeight > 200 ? "auto" : "hidden";
                }}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                    e.preventDefault();
                    if (slidePrompt.trim()) generateBtnRef.current?.click();
                  }
                }}
                onPaste={(e) => {
                  const imgs = Array.from(e.clipboardData?.files ?? []).filter((file) => file.type.startsWith("image/"));
                  if (imgs.length > 0) {
                    e.preventDefault();
                    addReferenceFiles(imgs);
                  }
                }}
              />

            <div className="flex flex-wrap items-center gap-2 px-1 pb-0.5">
              <label
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full border border-[var(--hub-border-strong)] text-[var(--hub-text-muted)] transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]"
                title="Добавить референс: фото, на которое нужно ориентироваться"
                aria-label="Добавить референс"
              >
                <Plus className="h-[18px] w-[18px]" strokeWidth={2} />
                <input type="file" accept="image/*" multiple onChange={handleReferenceImagesUpload} className="hidden" />
              </label>

                  {/* Model selector — только в видео-режиме, слева от референсов */}
                  {mediaMode === "video" && (
                    <div ref={videoMenuRef} className="relative flex-shrink-0">
                      <motion.button
                        type="button"
                        whileHover={{ scale: 1.04 }}
                        whileTap={{ scale: 0.96 }}
                        onClick={() => setVideoModeOpen((v) => !v)}
                        className="inline-flex items-center gap-2 pl-2.5 pr-2 py-1.5 rounded-full bg-transparent text-[var(--hub-text)] border border-[var(--hub-border-strong)] transition-all hover:border-[#070907]"
                      >
                        <div className="w-1.5 h-1.5 rounded-full bg-[#4ADE80] flex-shrink-0 shadow-[0_0_6px_rgba(74,222,128,0.8)]" />
                        <span className="text-[10px] font-bold uppercase tracking-widest">
                          {{ standard: "Стандарт", pro: "Про", sync: "Синхрон" }[videoMode]}
                        </span>
                        <motion.span
                          animate={{ rotate: videoModeOpen ? 180 : 0 }}
                          transition={{ type: "spring", stiffness: 400, damping: 25 }}
                          className="inline-flex"
                        >
                          <ChevronDown className="w-3 h-3 text-[var(--hub-text-subtle)]" />
                        </motion.span>
                      </motion.button>
                      <AnimatePresence>
                        {videoModeOpen && (
                          <motion.div
                            key="model-panel"
                            initial={{ opacity: 0, y: 10, scale: 0.96 }}
                            animate={{ opacity: 1, y: 0, scale: 1 }}
                            exit={{ opacity: 0, y: 10, scale: 0.96 }}
                            transition={{ type: "spring", stiffness: 380, damping: 28 }}
                            className="absolute bottom-full left-0 mb-2 w-[260px] rounded-2xl bg-white border border-[var(--hub-border-strong)] shadow-[0_24px_64px_-24px_rgba(0,0,0,0.35)] z-30 overflow-hidden"
                          >
                            <div className="p-3 space-y-2.5">

                              {/* ── Соотношение сторон ── */}
                              <AnimatePresence mode="wait">
                                <motion.div
                                  key={`ar-${videoMode}`}
                                  initial={{ opacity: 0 }}
                                  animate={{ opacity: 1 }}
                                  exit={{ opacity: 0 }}
                                  transition={{ duration: 0.18 }}
                                  className="flex items-end gap-1.5 min-h-[34px]"
                                >
                                  {videoMode === "sync" ? (
                                    <span className="text-[11px] text-gray-400 font-medium self-center italic">Автоматически</span>
                                  ) : (
                                    ((): {val: string; w: number; h: number}[] => {
                                      if (videoMode === "standard") return [
                                        {val:"9:16",w:18,h:32},{val:"3:4",w:22,h:29},{val:"1:1",w:26,h:26},
                                        {val:"4:3",w:29,h:22},{val:"16:9",w:32,h:18},{val:"21:9",w:38,h:16},
                                      ];
                                      return [{val:"9:16",w:18,h:32},{val:"1:1",w:26,h:26},{val:"16:9",w:32,h:18}];
                                    })().map(({val, w, h}) => {
                                      const active = videoAspect === val;
                                      return (
                                        <motion.button
                                          key={val}
                                          type="button"
                                          whileHover={{ scale: 1.14, y: -1 }}
                                          whileTap={{ scale: 0.9 }}
                                          title={val}
                                          onClick={() => setVideoAspect(val as typeof videoAspect)}
                                          style={{ width: w, height: h, minWidth: w, minHeight: h }}
                                          className={`rounded-[4px] flex-shrink-0 transition-all duration-200 ${
                                            active
                                              ? "bg-[#070907]"
                                              : "bg-black/[0.12] hover:bg-black/[0.22]"
                                          }`}
                                        />
                                      );
                                    })
                                  )}
                                </motion.div>
                              </AnimatePresence>

                              <div className="h-px bg-black/[0.08]" />

                              {/* ── Продолжительность ── */}
                              <AnimatePresence mode="wait">
                                <motion.div
                                  key={`dur-${videoMode}`}
                                  initial={{ opacity: 0, y: 3 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -3 }}
                                  transition={{ duration: 0.15 }}
                                >
                                  {videoMode === "sync" ? (
                                    <div className="text-[11px] text-gray-400 font-medium italic py-[7px]">Автоматически</div>
                                  ) : (
                                    <div className="flex bg-black/[0.05] rounded-[11px] p-[3px] gap-[2px]">
                                      {(videoMode === "standard" ? ["4s","8s","12s"] : ["5s","10s"]).map((d) => {
                                        const active = videoDuration === d;
                                        return (
                                          <motion.button
                                            key={d}
                                            type="button"
                                            whileTap={{ scale: 0.93 }}
                                            onClick={() => setVideoDuration(d as typeof videoDuration)}
                                            className={`flex-1 py-[7px] rounded-[9px] text-[12px] font-bold transition-all duration-200 ${
                                              active
                                                ? "bg-white text-black shadow-sm ring-1 ring-black/10"
                                                : "text-gray-500 hover:text-gray-900"
                                            }`}
                                          >{d}</motion.button>
                                        );
                                      })}
                                    </div>
                                  )}
                                </motion.div>
                              </AnimatePresence>

                              {/* ── Качество ── */}
                              <AnimatePresence mode="wait">
                                <motion.div
                                  key={`q-${videoMode}`}
                                  initial={{ opacity: 0, y: 3 }}
                                  animate={{ opacity: 1, y: 0 }}
                                  exit={{ opacity: 0, y: -3 }}
                                  transition={{ duration: 0.15 }}
                                >
                                  <div className="flex bg-black/[0.05] rounded-[11px] p-[3px] gap-[2px]">
                                    {(videoMode === "standard" ? ["480p","720p","1080p"] : videoMode === "pro" ? ["1080p"] : ["720p","1080p"]).map((q) => {
                                      const active = videoQuality === q;
                                      return (
                                        <motion.button
                                          key={q}
                                          type="button"
                                          whileTap={{ scale: 0.93 }}
                                          onClick={() => setVideoQuality(q as typeof videoQuality)}
                                          className={`flex-1 py-[7px] rounded-[9px] text-[12px] font-bold transition-all duration-200 whitespace-nowrap ${
                                            active
                                              ? "bg-white text-black shadow-sm ring-1 ring-black/10"
                                              : "text-gray-500 hover:text-gray-900"
                                          }`}
                                        >{q}</motion.button>
                                      );
                                    })}
                                  </div>
                                </motion.div>
                              </AnimatePresence>

                              {/* ── Звук ── */}
                              <div className="flex items-center justify-between py-0.5">
                                <span className="text-[11px] font-medium text-gray-500">Звук</span>
                                <button
                                  type="button"
                                  onClick={() => setVideoSoundOn((v) => !v)}
                                  className={`relative h-[22px] w-[38px] rounded-full transition-colors duration-300 ${
                                    videoSoundOn ? "bg-[#070907]" : "bg-black/[0.18]"
                                  }`}
                                >
                                  <motion.span
                                    layout
                                    transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                    className="absolute top-[3px] w-4 h-4 rounded-full bg-white shadow-sm"
                                    style={{ left: videoSoundOn ? "calc(100% - 19px)" : "3px" }}
                                  />
                                </button>
                              </div>

                              {/* ── Motion Control: character_orientation ── */}
                              {videoMode === "sync" && (
                                <div className="py-0.5">
                                  <div className="flex items-center justify-between">
                                    <span className="text-[11px] font-medium text-gray-500">Ориентация</span>
                                  </div>
                                  <div className="flex bg-black/[0.05] rounded-[11px] p-[3px] gap-[2px] mt-1">
                                    {(["image", "video"] as const).map((v) => {
                                      const active = syncCharacterOrientation === v;
                                      const title =
                                        v === "image"
                                          ? "По фото: ориентация как на картинке (обычно короче)"
                                          : "По видео: ориентация как на reference-видео (обычно дольше)";
                                      return (
                                        <motion.button
                                          key={v}
                                          type="button"
                                          whileTap={{ scale: 0.93 }}
                                          onClick={() => setSyncCharacterOrientation(v)}
                                          title={title}
                                          className={`flex-1 py-[7px] rounded-[9px] text-[12px] font-bold transition-all duration-200 ${
                                            active
                                              ? "bg-white text-black shadow-sm ring-1 ring-black/10"
                                              : "text-gray-500 hover:text-gray-900"
                                          }`}
                                        >
                                          {v === "image" ? "По фото" : "По видео"}
                                        </motion.button>
                                      );
                                    })}
                                  </div>
                                  <div className="text-[10px] text-gray-400 mt-1 px-1">
                                    По фото = ориентация от картинки, по видео = от reference-видео.
                                  </div>
                                </div>
                              )}

                              {/* ── Статичная камера (fixed_lens) — только для Стандарт ── */}
                              {videoMode === "standard" && (
                                <div className="flex items-center justify-between py-0.5">
                                  <span className="text-[11px] font-medium text-gray-500">Статичная камера</span>
                                  <button
                                    type="button"
                                    onClick={() => setVideoFixedLens((v) => !v)}
                                    className={`relative h-[22px] w-[38px] rounded-full transition-colors duration-300 ${
                                      videoFixedLens ? "bg-[#070907]" : "bg-black/[0.18]"
                                    }`}
                                  >
                                    <motion.span
                                      layout
                                      transition={{ type: "spring", stiffness: 500, damping: 30 }}
                                      className="absolute top-[3px] w-4 h-4 rounded-full bg-white shadow-sm"
                                      style={{ left: videoFixedLens ? "calc(100% - 19px)" : "3px" }}
                                    />
                                  </button>
                                </div>
                              )}

                              <div className="h-px bg-black/[0.08]" />

                              {/* ── Модель — сабменю ── */}
                              <div>
                                <motion.button
                                  type="button"
                                  whileTap={{ scale: 0.98 }}
                                  onClick={() => setVideoModelSubmenuOpen((v) => !v)}
                                  className="w-full flex items-center justify-between px-2 py-1.5 rounded-xl hover:bg-black/[0.05] transition-all group"
                                >
                                  <div className="flex items-center gap-2">
                                    <div className="w-1.5 h-1.5 rounded-full bg-[#070907] shadow-[0_0_6px_rgba(74,222,128,0.7)]" />
                                    <span className="text-[13px] font-semibold text-[var(--hub-text)]">
                                      {{ standard: "Стандарт", pro: "Про", sync: "Синхрон" }[videoMode]}
                                    </span>
                                  </div>
                                  <motion.span
                                    animate={{ rotate: videoModelSubmenuOpen ? 180 : 0 }}
                                    transition={{ type: "spring", stiffness: 400, damping: 25 }}
                                    className="inline-flex"
                                  >
                                    <ChevronDown className="w-3.5 h-3.5 text-gray-400 group-hover:text-gray-700 transition-colors" />
                                  </motion.span>
                                </motion.button>
                                <AnimatePresence>
                                  {videoModelSubmenuOpen && (
                                    <motion.div
                                      initial={{ opacity: 0, height: 0 }}
                                      animate={{ opacity: 1, height: "auto" }}
                                      exit={{ opacity: 0, height: 0 }}
                                      transition={{ duration: 0.18, ease: "easeOut" }}
                                      className="overflow-hidden"
                                    >
                                      <div className="pt-1.5 space-y-[3px]">
                                        {[
                                          { id: "standard", label: "Стандарт" },
                                          { id: "pro",      label: "Про" },
                                          { id: "sync",     label: "Синхрон" },
                                        ].map((m) => {
                                          const active = videoMode === m.id;
                                          return (
                                            <motion.button
                                              key={m.id}
                                              type="button"
                                              whileHover={{ x: 2 }}
                                              whileTap={{ scale: 0.97 }}
                                              onClick={() => {
                                                setVideoMode(m.id as typeof videoMode);
                                                setVideoModelSubmenuOpen(false);
                                                if (m.id === "standard") { setVideoDuration("4s"); setVideoQuality("720p"); setVideoAspect("9:16"); }
                                                else if (m.id === "pro")  { setVideoDuration("5s"); setVideoQuality("1080p"); setVideoAspect("9:16"); }
                                                else { setVideoDuration(null); setVideoQuality("1080p"); }
                                              }}
                                              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-[12px] font-semibold transition-all duration-200 ${
                                                active
                                                  ? "bg-white text-black ring-1 ring-black/10"
                                                  : "text-gray-500 hover:text-white hover:bg-black/[0.05]"
                                              }`}
                                            >
                                              <span>{m.label}</span>
                                              {active && (
                                                <div className="w-2 h-2 rounded-full bg-[#070907] shadow-[0_0_6px_rgba(74,222,128,0.8)] flex-shrink-0" />
                                              )}
                                            </motion.button>
                                          );
                                        })}
                                      </div>
                                    </motion.div>
                                  )}
                                </AnimatePresence>
                              </div>

                            </div>
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}



              {/* Формат кадра */}
              {mediaMode === "photo" ? (
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setPhotoAspectOpen((v) => !v)}
                    aria-haspopup="listbox"
                    aria-expanded={photoAspectOpen}
                    className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-3.5 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                  >
                    <span
                      className="inline-block rounded-[3px] border-[1.6px] border-current"
                      style={{ width: slideAspectRatio === "4:3" ? 18 : slideAspectRatio === "1:1" ? 15 : slideAspectRatio === "3:4" ? 13 : 10, height: slideAspectRatio === "4:3" ? 13 : slideAspectRatio === "9:16" ? 18 : slideAspectRatio === "1:1" ? 15 : 17 }}
                      aria-hidden
                    />
                    {slideAspectRatio}
                    <ChevronDown className="h-3.5 w-3.5 text-[var(--hub-text-subtle)]" />
                  </button>
                  <AnimatePresence>
                    {photoAspectOpen ? (
                      <>
                        <button type="button" aria-label="Закрыть" onClick={() => setPhotoAspectOpen(false)} className="fixed inset-0 z-40 cursor-default" />
                        <motion.div
                          initial={{ opacity: 0, y: 8, scale: 0.97 }}
                          animate={{ opacity: 1, y: 0, scale: 1 }}
                          exit={{ opacity: 0, y: 8, scale: 0.97 }}
                          transition={{ duration: 0.16 }}
                          className="absolute bottom-full left-0 z-50 mb-2 w-[272px] rounded-[22px] border border-[var(--hub-border-strong)] bg-white p-3 shadow-[0_24px_60px_-24px_rgba(0,0,0,0.35)]"
                          role="listbox"
                          aria-label="Формат кадра"
                        >
                          <p className="mb-2.5 px-1 text-[12.5px] font-medium text-[var(--hub-text-subtle)]">Формат кадра</p>
                          <div className="grid grid-cols-4 gap-2">
                            {(
                              [
                                { v: "9:16", w: 14, h: 25, name: "Сторис" },
                                { v: "3:4", w: 18, h: 24, name: "Карточка" },
                                { v: "1:1", w: 22, h: 22, name: "Квадрат" },
                                { v: "4:3", w: 26, h: 20, name: "Альбом" },
                              ] as const
                            ).map((o) => {
                              const on = slideAspectRatio === o.v;
                              return (
                                <button
                                  key={o.v}
                                  type="button"
                                  role="option"
                                  aria-selected={on}
                                  title={o.name}
                                  onClick={() => {
                                    setSlideAspectRatio(o.v);
                                    setPhotoAspectOpen(false);
                                  }}
                                  className={`flex h-[68px] flex-col items-center justify-center gap-1.5 rounded-[14px] border outline-none transition-colors ${
                                    on ? "border-[#070907] bg-black/[0.05] text-[var(--hub-text)]" : "border-[var(--hub-border-card)] text-[var(--hub-text-muted)] hover:border-[#070907]/50"
                                  }`}
                                >
                                  <span className="rounded-[3px] border-[1.6px] border-current" style={{ width: o.w, height: o.h }} aria-hidden />
                                  <span className="text-[12.5px] font-semibold leading-none">{o.v}</span>
                                </button>
                              );
                            })}
                          </div>
                        </motion.div>
                      </>
                    ) : null}
                  </AnimatePresence>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => setVideoModeOpen(true)}
                  className="inline-flex h-9 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-3.5 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                  title="Формат, длительность и качество видео"
                >
                  <span
                    className="inline-block rounded-[3px] border-[1.6px] border-current"
                    style={{ width: videoAspect === "9:16" ? 10 : videoAspect === "16:9" || videoAspect === "21:9" ? 20 : videoAspect === "4:3" ? 18 : videoAspect === "3:4" ? 13 : 15, height: videoAspect === "9:16" ? 18 : videoAspect === "16:9" ? 12 : videoAspect === "21:9" ? 9 : videoAspect === "4:3" ? 13 : videoAspect === "3:4" ? 17 : 15 }}
                    aria-hidden
                  />
                  {videoMode === "sync" ? "Авто" : videoAspect}
                  <span className="text-[var(--hub-text-subtle)]">·</span>
                  <span className="font-medium text-[var(--hub-text-muted)]">{videoMode === "sync" ? "по эталону" : videoDuration ?? ""}</span>
                </button>
              )}

              {/* Сколько вариантов за запуск (только фото) */}
              {mediaMode === "photo" ? (
                <div className="inline-flex h-9 items-center rounded-full border border-[var(--hub-border-strong)] p-0.5" role="radiogroup" aria-label="Сколько вариантов создать">
                  {([1, 2, 4] as const).map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={photoCount === n}
                      onClick={() => setPhotoCount(n)}
                      title={n === 1 ? "Один вариант" : `${n} разных варианта по одному описанию`}
                      className={`h-8 min-w-[38px] rounded-full px-2.5 text-[13.5px] font-semibold tabular-nums outline-none transition-colors ${
                        photoCount === n ? "bg-black/[0.08] text-[var(--hub-text)]" : "text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
                      }`}
                    >
                      ×{n}
                    </button>
                  ))}
                </div>
              ) : null}

              <span className="flex-1" />

              {mediaMode === "photo" && photoCount > 1 ? (
                <span className="whitespace-nowrap text-[13px] text-[var(--hub-text-muted)]" title="Списание кредитов за этот запуск">
                  {CREDIT_PHOTO_4K * photoCount} кредитов
                </span>
              ) : null}

              <button
                type="button"
                onClick={toggleVoiceInput}
                aria-pressed={isListening}
                aria-label={isListening ? "Остановить голосовой ввод" : "Голосовой ввод"}
                title={isListening ? "Остановить запись" : "Продиктовать описание голосом"}
                className={`relative inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-full border outline-none transition-colors ${
                  isListening ? "border-transparent bg-[var(--hub-lime)] text-[var(--hub-on-lime)]" : "border-[var(--hub-border-strong)] text-[var(--hub-text-muted)] hover:border-[#070907] hover:text-[var(--hub-text)]"
                }`}
              >
                {isListening ? (
                  <>
                    <motion.span
                      className="absolute inset-0 rounded-full bg-[var(--hub-lime)]"
                      animate={{ scale: [1, 1.5], opacity: [0.55, 0] }}
                      transition={{ duration: 1.3, repeat: Infinity, ease: "easeOut" }}
                      aria-hidden
                    />
                    <Square className="relative h-4 w-4" fill="currentColor" />
                  </>
                ) : (
                  <Mic className="h-[18px] w-[18px]" />
                )}
              </button>

              {mediaMode === "video" && (
                <div
                  className="shrink-0 pr-0.5"
                  title="Списание кредитов за этот запуск по выбранным настройкам"
                >
                  <div className="flex flex-col items-end justify-center gap-0.5 rounded-2xl border border-[var(--hub-border-strong)] px-3 py-2 min-w-[5.25rem]">
                    <span className="text-[9px] font-semibold uppercase tracking-[0.14em] text-[var(--hub-text-subtle)]">
                      Стоимость
                    </span>
                    <span className="text-sm font-bold leading-none text-right text-[var(--hub-text)] tabular-nums tracking-tight">
                      {generationMode === "for-product"
                        ? productVideoTokenEstimate != null && productVideoTokenEstimate > 0
                          ? String(productVideoTokenEstimate)
                          : "—"
                        : freeVideoTokenEstimate != null && freeVideoTokenEstimate > 0
                          ? String(freeVideoTokenEstimate)
                          : videoMode === "sync"
                            ? "по эталону"
                            : "—"}
                    </span>
                    {(generationMode === "for-product"
                      ? productVideoTokenEstimate != null && productVideoTokenEstimate > 0
                      : freeVideoTokenEstimate != null && freeVideoTokenEstimate > 0) && (
                      <span className="text-[10px] font-medium text-[var(--hub-text-subtle)] leading-none mt-0.5">
                        кредитов
                      </span>
                    )}
                  </div>
                </div>
              )}


              {/* Кнопка запуска генерации */}
              {!user ? (
                <StudioLoginCta
                  href={buildStudioLoginHref("/studio/free")}
                  variant="green-pill"
                  className="h-full min-h-[48px] whitespace-nowrap px-4 text-[13px] sm:text-sm"
                />
              ) : (
              <motion.button
              whileHover={{ scale: 1.05 }}
              whileTap={{ scale: 0.95 }}
              ref={generateBtnRef}
              onClick={async () => {
                if (isListening) recognitionRef.current?.stop();
                const supabaseAuth = createBrowserClient();
                const {
                  data: { user: verifiedUser },
                } = await supabaseAuth.auth.getUser();
                if (!verifiedUser) {
                  showToast({
                    type: "info",
                    title: "Войдите в аккаунт",
                    message: "Чтобы отправить запрос, войдите или зарегистрируйтесь.",
                  });
                  router.push(buildStudioLoginHref("/studio/free"));
                  return;
                }

                if (activeSlideId === null) {
                  showToast({
                    type: "info",
                    message: "Сначала выберите слайд для генерации.",
                  });
                  return;
                }
                const isVideoRun = mediaMode === "video";
                const photoCost = CREDIT_PHOTO_4K * (mediaMode === "photo" ? photoCount : 1);
                if (!isVideoRun && creditBalance < photoCost) {
                  showToast({
                    type: "error",
                    title: "Недостаточно кредитов",
                    message:
                      `Нужно ${photoCost} кред., на балансе ${creditBalance}. Купите пакет на главной (#pricing → Креатив).`,
                  });
                  return;
                }

                if (isVideoRun && generationMode === "free") {
                  const need = freeVideoTokenEstimate ?? 0;
                  if (need < 1 || (videoMode === "sync" && (!motionControlVideoDurationSec || motionControlVideoDurationSec < 1))) {
                    showToast({
                      type: "info",
                      message:
                        videoMode === "sync"
                          ? "Загрузите эталонное видео — по нему считается стоимость (секунды × тариф)."
                          : "Проверьте настройки видео (режим, длительность, качество).",
                    });
                    return;
                  }
                  if (creditBalance < need) {
                    showToast({
                      type: "error",
                      title: "Недостаточно кредитов",
                      message: `Нужно ${need} кред., на балансе ${creditBalance}. Пополните на главной (#pricing → Креатив).`,
                    });
                    return;
                  }
                }

                if (isVideoRun && generationMode === "for-product") {
                  const need = productVideoTokenEstimate ?? 0;
                  if (creditBalance < need) {
                    showToast({
                      type: "error",
                      title: "Недостаточно кредитов",
                      message: `Нужно ${need} кред., на балансе ${creditBalance}. Пополните на главной (#pricing → Креатив).`,
                    });
                    return;
                  }
                }

                // Валидация: промпт обязателен только если не выбран сценарий (для режима "Для товара")
                if (generationMode === "for-product") {
                  if (!selectedScenario && !slidePrompt.trim()) {
                    showToast({
                      type: "info",
                      message: "Выберите сценарий или введите описание для генерации.",
                    });
                    return;
                  }
                } else {
                  // Для режима "Свободная" промпт обязателен
                  if (!slidePrompt.trim()) {
                    showToast({
                      type: "info",
                      message: "Введите описание для генерации в поле слева.",
                    });
                    return;
                  }
                }
                
                // Для видео-режима используем isVideoStarting, не isGeneratingSlide
                const isVideoMode = mediaMode === "video";
                if (isVideoMode) {
                  setVideoGenColor(nextGenColor());
                  setIsVideoStarting(true);
                } else {
                  setIsGeneratingSlide(true);
                }
                try {
                  const supabaseAuth = createBrowserClient();
                  const sessionPromise = supabaseAuth.auth.getSession();
                  const visibleUserPrompt = slidePrompt.trim();
                  const outboundPrompt = augmentFreePromptWithBrand(slidePrompt);
                  const outboundPromptTrimmed = outboundPrompt.trim();
                  const { data: { session } } = await sessionPromise;
                  const authHeaders: Record<string, string> = { "Content-Type": "application/json" };
                  if (session?.access_token) authHeaders["Authorization"] = `Bearer ${session.access_token}`;

                  if (generationMode === "free" && mediaMode === "video") {
                    // ── СВОБОДНАЯ ГЕНЕРАЦИЯ ВИДЕО (Standard=seedance, Pro=kling) ──
                    const durationMapStandard: Record<string, number> = { "4s": 4, "8s": 8, "12s": 12 };
                    const durationMapPro: Record<string, number> = { "5s": 5, "10s": 10 };
                    const durationNum =
                      videoMode === "pro"
                        ? (videoDuration && durationMapPro[videoDuration]) || 5
                        : (videoDuration && durationMapStandard[videoDuration || "4s"]) || 4;

                    const referenceSlice =
                      videoMode === "pro" || videoMode === "sync"
                        ? referenceImages.slice(0, 1)
                        : referenceImages.slice(0, 2);

                    // Для sync обязательно нужно reference video
                    if (videoMode === "sync" && referenceImages.length < 1) {
                      showToast({
                        type: "info",
                        message: "Загрузите reference image для режима Синхрон.",
                      });
                      setIsVideoStarting(false);
                      return;
                    }
                    if (videoMode === "sync" && !motionControlVideoDataUrl) {
                      showToast({
                        type: "info",
                        message: "Загрузите reference video для режима Синхрон.",
                      });
                      setIsVideoStarting(false);
                      return;
                    }

                    const payload: any = {
                      prompt: outboundPrompt,
                      aspectRatio: videoAspect,
                      resolution: videoQuality,
                      videoMode,
                      fixedLens: videoMode === "standard" ? videoFixedLens : false,
                      generateAudio: videoSoundOn,
                      referenceImageDataUrls: referenceSlice,
                    };

                    if (videoMode === "standard" || videoMode === "pro") {
                      payload.duration = durationNum;
                    }
                    if (videoMode === "sync") {
                      payload.referenceVideoDataUrl = motionControlVideoDataUrl;
                      payload.characterOrientation = syncCharacterOrientation;
                      payload.referenceVideoDurationSec = motionControlVideoDurationSec ?? 0;
                    }

                    const freeVideoRes = await fetch("/api/generate-video-free", {
                      method: "POST",
                      headers: authHeaders,
                      body: JSON.stringify(payload),
                    });

                    const freeVideoData = await freeVideoRes.json().catch(() => ({}));
                    if (!freeVideoRes.ok || !freeVideoData.success) {
                      if (
                        freeVideoData.code === "INSUFFICIENT_VIDEO_TOKENS" ||
                        freeVideoData.code === "INSUFFICIENT_CREDITS"
                      ) {
                        setCreditBalance(0);
                        showToast({
                          type: "error",
                          title: "Недостаточно кредитов",
                          message: freeVideoData.error || "Пополните баланс на главной странице.",
                        });
                        setIsVideoStarting(false);
                        return;
                      }
                      throw new Error(freeVideoData.error || "Ошибка запуска видео-генерации");
                    }

                    applyCreditBalanceUpdate(freeVideoData, setCreditBalance);

                    // Задача запущена — ставим pendingVideoTaskId + сохраняем параметры анимации
                    setSlides((prev) =>
                      prev.map((s) =>
                        s.id === activeSlideId
                          ? {
                              ...s,
                              pendingVideoTaskId: freeVideoData.taskId,
                              pendingVideoStartedAt: Date.now(),
                              pendingVideoAspect: videoAspect,
                              pendingVideoGenerationMode: "free",
                              pendingVideoError: undefined,
                              prompt: visibleUserPrompt || null,
                            }
                          : s
                      )
                    );

                    // Уведомление при старте генерации скрываем: оно мешает интерфейсу

                    setIsVideoStarting(false);
                    return;
                  }

                  if (generationMode === "free") {
                    // Свободная генерация: 1, 2 или 4 разных варианта по одному описанию
                    const total = photoCount;
                    const aspect = slideAspectRatio;
                    const [aw, ah] = aspect.split(":").map(Number);
                    const startedAt = Date.now();
                    const jobId = `job-${startedAt}`;
                    const targetSlideId = activeSlideId;
                    const refs = referenceImages;
                    setPhotoGenStartedAtMs(startedAt);
                    setPendingPhotos(
                      Array.from({ length: total }, (_, i) => ({ key: `${jobId}-${i}`, ratio: aw / ah, color: nextGenColor(), startedAt }))
                    );
                    // Запоминаем запуск: после обновления страницы результаты подтянутся из ленты
                    writeJobs([...readJobs(), { id: jobId, startedAt, total, aspect, prompt: visibleUserPrompt || outboundPrompt.trim() }]);

                    const failures: Array<{ message: string; credits: boolean }> = [];
                    let succeeded = 0;
                    let referenceIgnored = false;

                    const runOne = async (i: number) => {
                      try {
                        const response = await fetch("/api/generate-free", {
                          method: "POST",
                          headers: authHeaders,
                          body: JSON.stringify({
                            prompt: outboundPrompt,
                            visiblePrompt: visibleUserPrompt || null,
                            aspectRatio: aspect,
                            referenceImages: refs,
                            variationIndex: i,
                            variationTotal: total,
                            saveToFeed: true,
                          }),
                        });
                        const data = await response.json().catch(() => ({}));
                        if (!response.ok || !data.success) {
                          const credits =
                            response.status === 403 ||
                            data.code === "INSUFFICIENT_CREDITS" ||
                            data.code === "NO_GENERATIONS_LEFT" ||
                            data.code === "NO_CREATIVE_PLAN";
                          if (credits && typeof data.creditBalance === "number") setCreditBalance(Math.max(0, data.creditBalance));
                          failures.push({ message: data.error || "Ошибка генерации", credits });
                          return;
                        }
                        succeeded += 1;
                        applyCreditBalanceUpdate(data, setCreditBalance);
                        if (data.referenceUsed === false && refs.length > 0) referenceIgnored = true;
                        const url: string = data.imageUrl;
                        setSlides((prev) =>
                          prev.map((s) => {
                            if (s.id !== targetSlideId) return s;
                            const existing: Variant[] = (s.variants || []).map((v) =>
                              typeof v === "string" ? { url: v, aspectRatio: s.aspectRatio, prompt: s.prompt ?? "", mediaType: "image" as const } : v
                            );
                            if (existing.some((v) => v.url === url)) return s;
                            return {
                              ...s,
                              variants: [{ url, aspectRatio: aspect, prompt: visibleUserPrompt || "", mediaType: "image" as const }, ...existing],
                              imageUrl: s.imageUrl || url,
                              prompt: visibleUserPrompt || null,
                              scenario: null,
                              aspectRatio: aspect,
                            };
                          })
                        );
                        // Если сервер не смог сохранить сам, сохраняем отсюда
                        if (!data.saved && !data.mock) {
                          await saveImageToSupabase({ imageUrl: url, prompt: visibleUserPrompt || null, aspectRatio: aspect, generationMode: "free", scenario: null });
                        }
                      } catch (error) {
                        failures.push({ message: error instanceof Error ? error.message : "Нет связи с сервером", credits: false });
                      } finally {
                        setPendingPhotos((prev) => prev.filter((t) => t.key !== `${jobId}-${i}`));
                      }
                    };

                    await Promise.all(Array.from({ length: total }, (_, i) => runOne(i)));
                    writeJobs(readJobs().filter((j) => j.id !== jobId));

                    if (failures.length > 0) {
                      const first = failures[0];
                      showToast({
                        type: succeeded > 0 ? "info" : "error",
                        title: succeeded > 0 ? `Готово ${succeeded} из ${total}` : first.credits ? "Недостаточно кредитов" : "Не получилось сгенерировать",
                        message: `${first.message}${succeeded > 0 ? " За неудачные варианты кредиты не списаны." : ""}`,
                        durationMs: 7000,
                      });
                    } else if (referenceIgnored) {
                      showToast({ type: "info", title: "Референс не загрузился", message: "Изображение сделано только по описанию. Попробуйте фото меньшего размера." });
                    }

                    if (succeeded > 0) {
                      setSlidePrompt("");
                    }
                  } else {
                    // Режим "Для товара"
                    if (!productPhotoPreview) {
                      showToast({
                        type: "info",
                        message: "Для сценария нужно фото товара: добавьте его как референс кнопкой «+» рядом с полем.",
                      });
                      setIsGeneratingSlide(false);
                      setIsVideoStarting(false);
                      return;
                    }

                    // ── ВИДЕО ─────────────────────────────────────────────────
                    if (mediaMode === "video") {
                      const durationNum = videoDuration === "10s" ? 10 : 5;

                      const videoRes = await fetch("/api/generate-video-product", {
                        method: "POST",
                        headers: authHeaders,
                        body: JSON.stringify({
                          productImageDataUrl: productPhotoPreview,
                          prompt: outboundPromptTrimmed || "",
                          resolution: "1080p",
                          duration: durationNum,
                          staticCamera: videoStaticCameraOn,
                          saveInfographics: videoInfographicsOn,
                        }),
                      });

                      const videoData = await videoRes.json().catch(() => ({}));
                      if (!videoRes.ok || !videoData.success) {
                        if (
                          videoData.code === "INSUFFICIENT_VIDEO_TOKENS" ||
                          videoData.code === "INSUFFICIENT_CREDITS"
                        ) {
                          setCreditBalance(0);
                          showToast({
                            type: "error",
                            title: "Недостаточно кредитов",
                            message: videoData.error || "Пополните баланс на главной странице.",
                          });
                          setIsVideoStarting(false);
                          return;
                        }
                        throw new Error(videoData.error || "Ошибка запуска видео-генерации");
                      }

                      applyCreditBalanceUpdate(videoData, setCreditBalance);

                      // Задача запущена — ставим pendingVideoTaskId на слайд
                      setSlides((prev) =>
                        prev.map((s) =>
                          s.id === activeSlideId
                            ? {
                                ...s,
                                pendingVideoTaskId: videoData.taskId,
                                pendingVideoStartedAt: Date.now(),
                                pendingVideoAspect: "9:16",
                                pendingVideoGenerationMode: "for-product",
                                pendingVideoError: undefined,
                                prompt: visibleUserPrompt || null,
                              }
                            : s
                        )
                      );

                      // Уведомление при старте генерации скрываем: оно мешает интерфейсу

                      setIsVideoStarting(false);
                      return; // Выходим — дальше поллинг сам всё сделает
                    }

                    // ── ФОТО ──────────────────────────────────────────────────
                    setPhotoGenStartedAtMs(Date.now());
                    const response = await fetch("/api/generate-for-product", {
                      method: "POST",
                      headers: authHeaders,
                      body: JSON.stringify({
                        prompt: outboundPromptTrimmed || null,
                        aspectRatio: slideAspectRatio,
                        scenario: selectedScenario,
                        productImage: productPhotoPreview,
                      }),
                    });

                    const errorDataForProduct = await response.json().catch(() => ({}));
                    if (!response.ok) {
                      if (
                        response.status === 403 ||
                        errorDataForProduct.code === "INSUFFICIENT_CREDITS" ||
                        errorDataForProduct.code === "NO_GENERATIONS_LEFT" ||
                        errorDataForProduct.code === "NO_CREATIVE_PLAN"
                      ) {
                        setCreditBalance(
                          typeof errorDataForProduct.creditBalance === "number"
                            ? Math.max(0, errorDataForProduct.creditBalance)
                            : 0
                        );
                        showToast({
                          type: "error",
                          title: "Недостаточно кредитов",
                          message:
                            errorDataForProduct.error ||
                            "Купите пакет кредитов на главной странице (#pricing → Креатив).",
                        });
                        return;
                      }
                      throw new Error(errorDataForProduct.error || "Ошибка при запросе к серверу");
                    }

                    const data = errorDataForProduct;
                    if (!data.success) {
                      if (
                        data.code === "INSUFFICIENT_CREDITS" ||
                        data.code === "NO_GENERATIONS_LEFT" ||
                        data.code === "NO_CREATIVE_PLAN"
                      ) {
                        setCreditBalance(
                          typeof data.creditBalance === "number"
                            ? Math.max(0, data.creditBalance)
                            : 0
                        );
                        showToast({
                          type: "error",
                          title: "Недостаточно кредитов",
                          message:
                            data.error ||
                            "Купите пакет кредитов на главной странице (#pricing → Креатив).",
                        });
                        return;
                      }
                      throw new Error(data.error || "Ошибка генерации");
                    }

                    const generatedImageUrl = data.imageUrl;
                    applyCreditBalanceUpdate(data, setCreditBalance);

                    // Сохраняем в Supabase напрямую с клиента (если пользователь авторизован)
                    await saveImageToSupabase({
                      imageUrl: generatedImageUrl,
                      prompt: visibleUserPrompt || null,
                      aspectRatio: slideAspectRatio,
                      generationMode: "for-product",
                      scenario: selectedScenario,
                    });

                    setSlides(
                      slides.map((s) => {
                        if (s.id === activeSlideId) {
                          // Нормализуем существующие варианты перед добавлением нового
                          const existingVariants: Variant[] = (s.variants || []).map(v => {
                            if (typeof v === 'object' && 'url' in v && 'aspectRatio' in v) {
                              return {
                                url: (v as Variant).url,
                                aspectRatio: (v as Variant).aspectRatio,
                                prompt: (v as Variant).prompt ?? s.prompt ?? "",
                                mediaType: (v as Variant).mediaType ?? "image" as const,
                              };
                            }
                            if (typeof v === 'string') {
                              return { url: v, aspectRatio: s.aspectRatio, prompt: s.prompt ?? "", mediaType: "image" as const };
                            }
                            return { url: String(v), aspectRatio: s.aspectRatio, prompt: s.prompt ?? "", mediaType: "image" as const };
                          });
                          
                          // Новые изображения добавляем в начало (сверху)
                          const newVariants = [
                            { url: generatedImageUrl, aspectRatio: slideAspectRatio, prompt: visibleUserPrompt || "", mediaType: "image" as const },
                            ...existingVariants,
                          ];

                          return {
                            ...s,
                            variants: newVariants,
                            imageUrl: s.imageUrl || generatedImageUrl,
                            prompt: visibleUserPrompt || null,
                            scenario: selectedScenario,
                            aspectRatio: slideAspectRatio, // Оставляем для обратной совместимости
                          };
                        }
                        return s;
                      })
                    );

                    setSlidePrompt("");
                    setSelectedScenario(null);
                    // Сбрасываем высоту textarea после небольшой задержки
                    setTimeout(() => {
                      const textarea = document.querySelector('textarea[placeholder*="Опишите"]') as HTMLTextAreaElement;
                      if (textarea) {
                        textarea.style.height = "48px";
                        textarea.style.overflowY = "hidden";
                      }
                    }, 100);
                  }
                } catch (error: unknown) {
                  if (error instanceof Error && error.name === "AbortError") return;
                  let message =
                    "Не удалось сгенерировать изображение. Пожалуйста, попробуйте ещё раз чуть позже.";
                  if (error instanceof Error && error.message?.trim()) {
                    message = error.message;
                  }
                  const contentFilter =
                    message.includes("фильтром безопасности") ||
                    message.includes("отклонён фильтром");
                  showToast({
                    type: "error",
                    title: contentFilter ? "Запрос не прошёл проверку" : "Ошибка генерации",
                    message,
                    ...(contentFilter ? { durationMs: 7000 } : {}),
                  });
                  setTimeout(() => {
                    const textarea = document.querySelector('textarea[placeholder*="Опишите"]') as HTMLTextAreaElement;
                    if (textarea) {
                      textarea.style.height = "48px";
                      textarea.style.overflowY = "hidden";
                    }
                  }, 100);
                } finally {
                  setIsGeneratingSlide(false);
                  setIsVideoStarting(false);
                  setPhotoGenStartedAtMs(null);
                }
              }}
              disabled={isGeneratingSlide || isVideoStarting || activeSlideId === null}
              className="h-11 w-11 shrink-0 rounded-full bg-[var(--hub-lime)] text-[var(--hub-on-lime)] flex items-center justify-center transition-colors hover:bg-[var(--hub-lime-edge)] disabled:opacity-40 disabled:cursor-not-allowed"
              
            >
              {isGeneratingSlide || isVideoStarting ? (
                <Loader2 className="w-5 h-5 animate-spin" />
              ) : (
                <ArrowRight className="w-5 h-5" strokeWidth={2.4} />
              )}
            </motion.button>
              )}
            </div>
          </div>
        </motion.div>
      </div>

      {imageMenu ? (
        <div
          role="menu"
          className="fixed z-[300] w-[236px] rounded-[18px] border border-[var(--hub-border-strong)] bg-white p-1.5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.4)]"
          style={{ left: imageMenu.x, top: imageMenu.y }}
          onContextMenu={(e) => e.preventDefault()}
        >
          {[
            { label: "Копировать изображение", Icon: Copy, run: () => void copyImageToClipboard(imageMenu.url, imageMenu.el) },
            { label: "Скачать", Icon: Download, run: () => void downloadFeedImage(imageMenu.url) },
            {
              label: "Взять как референс",
              Icon: Plus,
              run: () => {
                setReferenceImages((prev) => (prev.includes(imageMenu.url) || prev.length >= 4 ? prev : [...prev, imageMenu.url]));
                showToast({ type: "success", message: "Добавлено в запрос как референс" });
              },
            },
            { label: favoriteImages.includes(imageMenu.url) ? "Убрать из избранного" : "В избранное", Icon: Heart, run: () => void toggleFavorite(imageMenu.url) },
          ].map(({ label, Icon, run }) => (
            <button
              key={label}
              type="button"
              role="menuitem"
              onClick={run}
              className="flex h-10 w-full items-center gap-3 rounded-[12px] px-3 text-left text-[14px] font-medium text-[var(--hub-text)] outline-none transition-colors hover:bg-black/[0.05] focus-visible:bg-black/[0.05]"
            >
              <Icon className="h-[17px] w-[17px]" />
              {label}
            </button>
          ))}
        </div>
      ) : null}

      {/* Крупный просмотр */}
      {viewingImage
        ? (() => {
            const slide = slides.find((s) => s.id === activeSlideId) ?? slides[0];
            const all: LightboxItem[] = (slide?.variants ?? []).map((v) => {
              if (typeof v === "string") return { url: v, prompt: slide?.prompt ?? "", mediaType: "image" as const, aspectRatio: slide?.aspectRatio ?? "1:1" };
              const it = v as { url: string; prompt?: string | null; mediaType?: "image" | "video"; aspectRatio: string };
              return { url: it.url, prompt: it.prompt ?? "", mediaType: it.mediaType ?? "image", aspectRatio: it.aspectRatio };
            });
            const visible = all.filter(
              (v) =>
                (activeLibraryTab !== "favorites" || favoriteImages.includes(v.url)) &&
                (feedFilter === "all" || (feedFilter === "video" ? v.mediaType === "video" : v.mediaType !== "video"))
            );
            let items = visible;
            let index = items.findIndex((v) => v.url === viewingImage);
            if (index < 0) {
              items = [all.find((v) => v.url === viewingImage) ?? { url: viewingImage, prompt: viewingPrompt ?? "", mediaType: "image", aspectRatio: "1:1" }];
              index = 0;
            }
            const item = items[index];
            const [aw, ah] = item.aspectRatio.split(":").map(Number);
            const ratio = mediaRatios[item.url] ?? (aw > 0 && ah > 0 ? aw / ah : 1);
            const close = () => {
              setViewingImage(null);
              setViewingPrompt(null);
            };
            const busyKey = `lightbox::${item.url}`;
            const focusPrompt = () => setTimeout(() => (document.querySelector('textarea[placeholder*="Опишите"]') as HTMLTextAreaElement | null)?.focus(), 80);
            return (
              <CreativeLightbox
                items={items}
                index={index}
                ratio={ratio}
                isFavorite={favoriteImages.includes(item.url)}
                downloading={mediaDownloadBusyKeys.includes(busyKey)}
                onRatio={reportRatio}
                onNavigate={(url) => setViewingImage(url)}
                onImageMenu={(e) => openImageMenu(e, item.url)}
                onClose={close}
                onFavorite={() => void toggleFavorite(item.url)}
                onCopy={() => {
                  navigator.clipboard
                    .writeText(item.prompt)
                    .then(() => showToast({ type: "success", message: "Описание скопировано" }))
                    .catch(() => showToast({ type: "error", message: "Не удалось скопировать" }));
                }}
                onDownload={async () => {
                  setMediaDownloadBusyKeys((prev) => [...prev, busyKey]);
                  try {
                    await triggerDownloadFromRemoteUrl({ url: item.url, mediaType: item.mediaType, filenameBase: `karto-${item.mediaType === "video" ? "video" : "creative"}-${Date.now()}` });
                    showToast({ type: "success", message: "Файл сохранён", durationMs: 2200 });
                  } catch (error) {
                    showToast({ type: "error", message: error instanceof Error ? error.message : "Не удалось скачать. Попробуйте ещё раз." });
                  } finally {
                    setMediaDownloadBusyKeys((prev) => prev.filter((k) => k !== busyKey));
                  }
                }}
                onRepeat={() => {
                  setSlidePrompt(item.prompt);
                  setMediaMode(item.mediaType === "video" ? "video" : "photo");
                  if (item.mediaType !== "video" && (item.aspectRatio === "3:4" || item.aspectRatio === "4:3" || item.aspectRatio === "9:16" || item.aspectRatio === "1:1")) {
                    setSlideAspectRatio(item.aspectRatio);
                  }
                  close();
                  focusPrompt();
                }}
                onSimilar={() => {
                  setMediaMode("photo");
                  setReferenceImages([item.url]);
                  setSlidePrompt(item.prompt);
                  close();
                  focusPrompt();
                  showToast({ type: "info", message: "Работа добавлена как референс. Поправьте описание и запустите.", durationMs: 3500 });
                }}
                onAnimate={() => {
                  setMediaMode("video");
                  setReferenceImages([item.url]);
                  setSlidePrompt("");
                  close();
                  focusPrompt();
                  showToast({ type: "info", message: "Кадр добавлен как основа. Опишите движение и запустите.", durationMs: 3500 });
                }}
              />
            );
          })()
        : null}

      <VideoGenerationGuideModal
        isOpen={isVideoGuideOpen}
        onClose={() => setIsVideoGuideOpen(false)}
        contextLabel="Видео"
      />
      <PhotoGenerationGuideModal
        isOpen={isPhotoGuideOpen}
        onClose={() => setIsPhotoGuideOpen(false)}
      />
    </div>

    {user ? (
      <div className="pointer-events-auto fixed right-6 top-5 z-[110] flex items-center gap-3">
        <button
          type="button"
          onClick={mediaMode === "video" ? handleOpenVideoGuide : handleOpenPhotoGuide}
          className="relative flex h-10 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-4 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
          style={{ backgroundColor: "var(--hub-canvas)" }}
        >
          <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--hub-text-subtle)] text-[12px] font-semibold text-[var(--hub-text-muted)]">?</span>
          Перед генерацией
          {(mediaMode === "video" ? shouldHighlightVideoGuide : shouldHighlightPhotoGuide) ? (
            <span className="absolute -right-0.5 -top-0.5 h-3 w-3 rounded-full bg-[var(--hub-lime)] ring-2 ring-[var(--hub-canvas)]" aria-hidden />
          ) : null}
        </button>

        <div
          className="flex h-10 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-4"
          style={{ backgroundColor: "var(--hub-canvas)" }}
          title="Кредиты на балансе. Ими оплачиваются фото и видео"
        >
          <span className="text-[13px] text-[var(--hub-text-subtle)]">Кредиты</span>
          <span className={`text-[16px] font-semibold tabular-nums ${creditBalance > 0 ? "text-[var(--hub-text)]" : "text-red-600"}`}>
            {creditBalance > 9999 ? `${Math.round(creditBalance / 100) / 10}k` : creditBalance}
          </span>
          {creditCap > 0 ? (
            <span className="text-[13px] text-[var(--hub-text-muted)]">из {creditCap > 9999 ? `${Math.round(creditCap / 100) / 10}k` : creditCap}</span>
          ) : null}
        </div>

        <div className="profile-menu-container relative flex flex-col items-center">
          <ProfileAvatarNewTag show={Boolean(profileUpdateBadge)}>
            <button
              type="button"
              onClick={() => setShowProfileMenu(!showProfileMenu)}
              className="relative flex h-10 w-10 items-center justify-center rounded-full border border-[var(--hub-border-strong)] outline-none transition-colors hover:border-[#070907]"
              style={{ backgroundColor: "var(--hub-canvas)" }}
              aria-label="Меню личного кабинета"
              title={profileUpdateBadge ? "Новое в личном кабинете" : undefined}
            >
              <User className="h-5 w-5 text-foreground" />
            </button>
          </ProfileAvatarNewTag>
          <AnimatePresence>
            {showProfileMenu && (
              <motion.div
                initial={{ opacity: 0, y: -10, scale: 0.95 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -10, scale: 0.95 }}
                transition={{ duration: 0.2, ease: "easeOut" }}
                className={`absolute right-0 top-full z-[115] mt-2 w-[min(calc(100vw-2rem),238px)] ${NAV_DROPDOWN_PANEL}`}
              >
              <Link
                href="/profile"
                className={cn(NAV_MENU_ROW_PROFILE, profileUpdateBadge && "items-start")}
                onClick={() => {
                  dismissProfileUpdateBadge();
                  setShowProfileMenu(false);
                }}
              >
                <span className={NAV_MENU_ICON_PROFILE} aria-hidden>
                  <User className="h-6 w-6" strokeWidth={2} />
                </span>
                <div className="flex min-w-0 flex-1 flex-col items-start gap-0">
                  <span className={NAV_PROFILE_LABEL}>Личный кабинет</span>
                  {profileUpdateBadge ? <ProfileMenuUpdateCue /> : null}
                </div>
              </Link>
              <button type="button" onClick={handleLogout} className={NAV_MENU_ROW_LOGOUT}>
                <span className={NAV_MENU_ICON_LOGOUT} aria-hidden>
                  <LogOut className="h-6 w-6" strokeWidth={2} />
                </span>
                <span className={NAV_LOGOUT_LABEL}>Выйти</span>
              </button>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>
    ) : (
      <Link
        href="/login"
        className="fixed right-6 top-5 z-[110] flex h-10 items-center gap-2 rounded-full bg-[var(--hub-lime)] px-5 text-[14px] font-semibold text-[var(--hub-on-lime)] transition-colors hover:bg-[var(--hub-lime-edge)]"
        aria-label="Войти"
      >
        Войти
      </Link>
    )}
    </>
  );
}
