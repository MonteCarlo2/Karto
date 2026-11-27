"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { KartoLogoMark } from "@/components/ui/logo";
import { useState, useEffect, useRef, useMemo } from "react";
import { createPortal } from "react-dom";
import { readHubCardSeed } from "@/lib/seller-hub/card-seed";
import { motion, AnimatePresence } from "framer-motion";
import { StageMenu } from "@/components/ui/stage-menu";
import { triggerDownloadFromRemoteUrl } from "@/lib/client/media-download";
import { 
  Upload, 
  Download, 
  Loader2,
  Sparkles,
  Eye,
  Image as ImageIcon,
  Loader,
  Maximize2,
  Diamond,
  Leaf,
  Zap,
  Sparkles as SparklesIcon,
  ArrowRight,
  Palette,
  CheckCircle2,
  X,
  SlidersHorizontal,
  Type,
  List,
  Edit2,
  Settings,
  ChevronDown,
  Plus,
  AlertCircle,
  RotateCcw,
  Box,
  Home,
  ZoomIn,
  Hand,
  Lock,
  Film,
  Play,
  Video,
  Check,
  Camera,
} from "lucide-react";
import { IosToggleRow } from "@/components/ui/ios-toggle-row";
import {
  FREE_BRAND_CONTEXT_ROWS,
  FREE_BRAND_TOGGLE_DEFAULTS,
  type FreeCreativityBrandToggleKey,
  buildFreeCreativityBrandPromptPrefix,
  mergeFreeCreativityPrompt,
} from "@/lib/brand/free-creativity-brand-prompt";
import { fetchUserBrandOnboarding } from "@/lib/brand/user-brand-onboarding-db";
import { useRouter } from "next/navigation";
import { createBrowserClient } from "@/lib/supabase/client";
import { resolveFlowPhoto, resolveFlowProductName, saveFlowSessionPhoto } from "@/lib/flow/flow-photo-cache";
import { compressFlowPhotoDataUrl } from "@/lib/flow/compress-flow-photo";
import {
  flowVisualSlidesKey,
  readVisualPageStateFromLs,
  writeVisualPageStateToLs,
  type PersistedVisualFormSettings,
} from "@/lib/flow/flow-persistence-keys";
import { useToast } from "@/components/ui/toast";
import { GalleryProxiedImg } from "@/components/media/gallery-proxied-img";
import {
  GALLERY_GRID_PROXY_MAX_WIDTH,
  GALLERY_REFERENCE_PROXY_MAX_WIDTH,
  withServeFilePreviewParam,
} from "@/lib/client/gallery-display-url";
import type { ImgHTMLAttributes } from "react";
import { useDemoFlowSession } from "@/lib/hooks/use-demo-flow-session";
import { isFlowDevSkipBatchEnabled, isFlowDevBypassClientEnabled } from "@/lib/flow/flow-dev-skip";
import { estimateGrokImagine720TokenCost } from "@/lib/video-token-pricing";
import { CREDIT_PHOTO_2K, CREDIT_PHOTO_4K } from "@/lib/credits-pricing";
import { demoFlowSessionCreditsTotal } from "@/lib/demo-flow";

type FlowQuotaApiPayload = {
  generationUsed?: unknown;
  generationRemaining?: unknown;
  generationLimit?: unknown;
  credits_remaining?: unknown;
  credits_total?: unknown;
};

function photoUnitCostFromCreditsTotal(total: number): number {
  if (total > 0 && total === demoFlowSessionCreditsTotal()) return CREDIT_PHOTO_2K;
  return CREDIT_PHOTO_4K;
}

function parseFlowQuotaUpdates(data: FlowQuotaApiPayload): {
  visualQuota?: { used: number; remaining: number; limit: number };
  creditsRemaining?: number;
} {
  const out: {
    visualQuota?: { used: number; remaining: number; limit: number };
    creditsRemaining?: number;
  } = {};
  if (typeof data.credits_remaining === "number" && Number.isFinite(data.credits_remaining)) {
    out.creditsRemaining = Math.max(0, Math.floor(data.credits_remaining));
  }
  if (
    typeof data.generationLimit === "number" &&
    Number.isFinite(data.generationLimit) &&
    data.generationLimit > 0 &&
    (typeof data.generationUsed === "number" || typeof data.generationRemaining === "number")
  ) {
    const limit = Math.max(1, Math.floor(Number(data.generationLimit)));
    const used = Math.max(0, Number(data.generationUsed || 0));
    out.visualQuota = {
      used,
      limit,
      remaining: Math.max(0, Number(data.generationRemaining ?? limit - used)),
    };
  } else if (
    out.creditsRemaining != null &&
    typeof data.credits_total === "number" &&
    Number.isFinite(data.credits_total)
  ) {
    const total = Math.max(0, Math.floor(Number(data.credits_total)));
    const unit = photoUnitCostFromCreditsTotal(total);
    const limit = Math.max(1, Math.floor(total / unit));
    const remaining = Math.floor(out.creditsRemaining / unit);
    out.visualQuota = {
      used: Math.max(0, limit - remaining),
      limit,
      remaining,
    };
  }
  return out;
}

type FlowSlide = {
  id: number;
  imageUrl: string | null;
  variants: string[];
  videoUrl: string | null;
  videoVariants: string[];
  pendingVideoTaskId?: string;
  pendingVideoStartedAt?: number;
  pendingVideoError?: string;
  prompt: string;
  scenario: string | null;
  aspectRatio: "3:4" | "4:3" | "9:16" | "1:1";
  /** Формат каждого сгенерированного кадра (у слайда он может быть разным) */
  variantAspects?: Record<string, "3:4" | "4:3" | "9:16" | "1:1">;
};

async function buildAuthHeaders(): Promise<Record<string, string>> {
  const supabase = createBrowserClient();
  const {
    data: { session },
  } = await supabase.auth.getSession();
  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (session?.access_token) {
    headers.Authorization = `Bearer ${session.access_token}`;
  }
  return headers;
}

function normalizeFlowSlides(raw: unknown): FlowSlide[] {
  if (!Array.isArray(raw)) return [];
  const out: FlowSlide[] = [];
  for (let index = 0; index < raw.length; index++) {
    const item = raw[index];
    if (!item || typeof item !== "object") continue;
    const s = item as Partial<FlowSlide>;
    const id = typeof s.id === "number" ? s.id : index + 1;
    const aspect = s.aspectRatio;
    const aspectRatio: FlowSlide["aspectRatio"] =
      aspect === "3:4" || aspect === "4:3" || aspect === "9:16" || aspect === "1:1"
        ? aspect
        : "3:4";
    out.push({
      id,
      imageUrl: typeof s.imageUrl === "string" ? s.imageUrl : null,
      variants: Array.isArray(s.variants)
        ? s.variants.filter((v): v is string => typeof v === "string")
        : [],
      videoUrl: typeof s.videoUrl === "string" ? s.videoUrl : null,
      videoVariants: Array.isArray(s.videoVariants)
        ? s.videoVariants.filter((v): v is string => typeof v === "string")
        : typeof s.videoUrl === "string"
          ? [s.videoUrl]
          : [],
      ...(typeof s.pendingVideoTaskId === "string"
        ? { pendingVideoTaskId: s.pendingVideoTaskId }
        : {}),
      ...(typeof s.pendingVideoStartedAt === "number"
        ? { pendingVideoStartedAt: s.pendingVideoStartedAt }
        : {}),
      ...(typeof s.pendingVideoError === "string"
        ? { pendingVideoError: s.pendingVideoError }
        : {}),
      prompt: typeof s.prompt === "string" ? s.prompt : "",
      scenario: typeof s.scenario === "string" ? s.scenario : null,
      aspectRatio,
      ...(s.variantAspects && typeof s.variantAspects === "object" ? { variantAspects: s.variantAspects as FlowSlide["variantAspects"] } : {}),
    });
  }
  return out;
}

function flowSlideAspectToVideo(
  aspect: FlowSlide["aspectRatio"]
): "1:1" | "4:3" | "3:4" | "9:16" {
  if (aspect === "4:3") return "4:3";
  if (aspect === "9:16") return "9:16";
  if (aspect === "1:1") return "1:1";
  return "3:4";
}

/** Видео слайда: сверху новее, снизу старее (без дублей). */
function getFlowSlideVideosNewestFirst(slide: FlowSlide): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  const push = (url: string | null | undefined) => {
    if (!url || seen.has(url)) return;
    seen.add(url);
    out.push(url);
  };
  push(slide.videoUrl);
  for (const url of slide.videoVariants || []) push(url);
  return out;
}

/** 4 слота вариантов; null = нет картинки (ожидание / сбой). Старые сохранения без null дополняем. */
function normalizeVisualCardSlots(raw: unknown): (string | null)[] {
  if (!Array.isArray(raw)) return [null, null, null, null];
  const out: (string | null)[] = [null, null, null, null];
  for (let i = 0; i < 4; i++) {
    const v = raw[i];
    out[i] = typeof v === "string" && v.trim() !== "" ? v : null;
  }
  return out;
}

function countFilledCardSlots(slots: (string | null)[]): number {
  return slots.filter((x): x is string => typeof x === "string" && x.length > 0).length;
}

function slotsNeedRemoteHydrate(slots: (string | null)[]): boolean {
  return slots.some((u) => typeof u === "string" && /^https?:\/\//i.test(u.trim()));
}

async function hydrateCardUrlSlots(slots: (string | null)[]): Promise<(string | null)[]> {
  if (!slotsNeedRemoteHydrate(slots)) return slots;
  try {
    const res = await fetch("/api/flow/hydrate-card-urls", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ urls: slots }),
    });
    const data = await res.json();
    if (data?.success && Array.isArray(data.urls)) {
      const hydrated = normalizeVisualCardSlots(data.urls);
      // Никогда не затираем уже готовые CDN-слоты пустыми ответами hydrate
      return hydrated.map((h, i) => {
        if (typeof h === "string" && h.length > 0) return h;
        const prev = slots[i];
        return typeof prev === "string" && prev.length > 0 ? prev : null;
      });
    }
  } catch (e) {
    console.warn("[visual] hydrate-card-urls failed:", e);
  }
  return slots;
}

/** Локальные /api/serve-file — напрямую в <img>, без proxy-display. */
function FlowCardImage({
  imageUrl,
  alt = "",
  className,
  previewMaxWidth,
  fullResolution = false,
  ...rest
}: {
  imageUrl: string;
  alt?: string;
  className?: string;
  previewMaxWidth?: number;
  fullResolution?: boolean;
} & Omit<ImgHTMLAttributes<HTMLImageElement>, "src">) {
  const directSrc = useMemo(() => {
    const t = imageUrl.trim();
    if (!t) return null;
    if (t.startsWith("/api/serve-file")) {
      return fullResolution ? t : withServeFilePreviewParam(t);
    }
    if (t.startsWith("/") && !t.startsWith("//")) return t;
    return null;
  }, [imageUrl, fullResolution]);

  if (directSrc) {
    return (
      <img
        {...rest}
        src={directSrc}
        alt={alt}
        className={className}
        decoding="async"
        referrerPolicy="no-referrer"
      />
    );
  }

  return (
    <GalleryProxiedImg
      remoteUrl={imageUrl}
      alt={alt}
      className={className}
      previewMaxWidth={previewMaxWidth}
      {...rest}
    />
  );
}

/** Те же ключи, что в «Свободное творчество» — настройки учёта бренда синхронизируются. */
const LS_FREE_BRAND_MASTER = "karto_free_brand_apply";
const LS_FREE_BRAND_TOGGLES = "karto_free_brand_toggles_v1";

function readFlowBrandMasterLs(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return localStorage.getItem(LS_FREE_BRAND_MASTER) === "1";
  } catch {
    return false;
  }
}

/** Сжатие референса на клиенте (max 1200px, JPEG) для надёжной доставки в WaveSpeed, как в «Свободное творчество». */
function compressReferenceFile(file: File): Promise<string> {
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
        resolve(canvas.toDataURL("image/jpeg", 0.85));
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
}

// Стили карточек (wireframe макеты)
const CARD_STYLES = [
  {
    id: "ai-choice",
    name: "ВЫБОР ИИ",
    layout: "ai-choice",
    icon: SparklesIcon,
    bgColor: "bg-gradient-to-br from-purple-50 to-blue-50",
    description: "ИИ выберет 4 лучших стиля",
  },
  {
    id: "minimal",
    name: "Минимализм",
    layout: "minimal",
    icon: Maximize2,
    bgColor: "bg-gray-50",
    description: "Чистый и простой",
  },
  {
    id: "premium",
    name: "Премиум",
    layout: "premium",
    icon: Diamond,
    bgColor: "bg-gray-50",
    description: "Роскошный стиль",
  },
  {
    id: "lifestyle",
    name: "Лайфстайл",
    layout: "lifestyle",
    icon: ImageIcon,
    bgColor: "bg-amber-50",
    description: "Жизненный стиль",
  },
  {
    id: "vibrant",
    name: "Яркий",
    layout: "vibrant",
    icon: Zap,
    bgColor: "bg-blue-50",
    description: "Энергичный дизайн",
  },
  {
    id: "eco",
    name: "Эко",
    layout: "eco",
    icon: Leaf,
    bgColor: "bg-green-50",
    description: "Экологичный стиль",
  },
];

// Цветовая палитра
const COLOR_PALETTE = [
  { id: "auto", name: "На усмотрение ИИ", value: "gradient" },
  { id: "white", name: "Белый", value: "#FFFFFF" },
  { id: "black", name: "Черный", value: "#000000" },
  { id: "red", name: "Красный", value: "#EF4444" },
  { id: "blue", name: "Синий", value: "#3B82F6" },
  { id: "green", name: "Зеленый", value: "#10B981" },
  { id: "yellow", name: "Желтый", value: "#F59E0B" },
  { id: "purple", name: "Фиолетовый", value: "#A855F7" },
  { id: "pink", name: "Розовый", value: "#EC4899" },
];

// Компонент карточки стиля с иконкой
function StyleCard({ style, isSelected }: { style: typeof CARD_STYLES[0]; isSelected: boolean }) {
  const Icon = style.icon;
  return (
    <div className={`w-full h-full ${style.bgColor} flex items-center justify-center`}>
      <Icon className={`w-8 h-8 ${isSelected ? "text-gray-900 opacity-70" : "text-gray-400 opacity-50"}`} />
    </div>
  );
}

// Компактный переключатель Фото / Видео (рядом с полем ввода)
function FlowSeriesMediaToggle({
  mode,
  onChange,
}: {
  mode: "photo" | "video";
  onChange: (mode: "photo" | "video") => void;
}) {
  return (
    <div className="inline-flex items-center rounded-full border border-[var(--hub-border-strong)] p-1">
      <button
        type="button"
        onClick={() => onChange("photo")}
        className={`px-4 py-1.5 rounded-full text-[13.5px] font-semibold transition-colors duration-200 flex items-center gap-1.5 ${
          mode === "photo"
            ? "bg-black/[0.08] text-[var(--hub-text)]"
            : "text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
        }`}
      >
        <ImageIcon className="w-3.5 h-3.5" />
        Фото
      </button>
      <button
        type="button"
        onClick={() => onChange("video")}
        className={`px-4 py-1.5 rounded-full text-[13.5px] font-semibold transition-colors duration-200 flex items-center gap-1.5 ${
          mode === "video"
            ? "bg-black/[0.08] text-[var(--hub-text)]"
            : "text-[var(--hub-text-muted)] hover:text-[var(--hub-text)]"
        }`}
      >
        <Video className="w-3.5 h-3.5" />
        Видео
      </button>
    </div>
  );
}

function FlowVideoReferenceThumb({
  url,
  index,
  onRemove,
  compact = false,
}: {
  url: string;
  index: number;
  onRemove: () => void;
  compact?: boolean;
}) {
  const thumbClass = compact ? "w-11 h-11" : "w-24 h-16";
  const radiusClass = compact ? "rounded-lg" : "rounded-2xl";
  const hoverRadiusClass = compact ? "rounded-xl" : "rounded-2xl";

  return (
    <div className={`relative group flex-shrink-0 ${thumbClass}`}>
      <div className={`relative w-full h-full ${radiusClass} overflow-hidden border border-gray-300 bg-white`}>
        <GalleryProxiedImg
          remoteUrl={url}
          previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
          alt={`Референс ${index + 1}`}
          className="w-full h-full object-contain"
          loading="lazy"
        />
        <div className="absolute inset-0 bg-black/40 opacity-0 group-hover:opacity-100 transition-opacity duration-200 flex items-center justify-center">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRemove();
            }}
            className={`text-white font-bold leading-none hover:text-gray-200 transition-colors flex items-center justify-center ${
              compact ? "text-2xl" : "text-5xl"
            }`}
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
      <div className="absolute bottom-full left-0 mb-2 opacity-0 group-hover:opacity-100 pointer-events-none group-hover:pointer-events-auto transition-opacity duration-200 z-50">
        <div className={`relative ${hoverRadiusClass} overflow-hidden border-2 border-gray-300 bg-gray-100 shadow-2xl`}>
          <GalleryProxiedImg
            remoteUrl={url}
            previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
            alt={`Референс ${index + 1} увеличенный`}
            className="block max-w-[240px] max-h-[280px] w-auto h-auto"
            loading="eager"
          />
        </div>
      </div>
    </div>
  );
}

// Кастомный Toggle Switch (iOS-style, зеленый)
function ToggleSwitch({ checked, onChange }: { checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ${
        checked ? "bg-[#1F4E3D]" : "bg-gray-300"
      }`}
    >
      <span
        className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
          checked ? "translate-x-5" : "translate-x-0.5"
        }`}
      />
    </button>
  );
}

// Компонент визуального паттерна стиля (CSS Art)
function StylePattern({ layout, isSelected }: { layout: string; isSelected: boolean }) {
  return (
    <div className="w-full h-full relative overflow-hidden rounded-lg">
      {layout === "minimal" && (
        <div className="w-full h-full bg-white flex items-center justify-center">
          <div className="w-3/4 h-0.5 bg-gray-300" />
        </div>
      )}
      {layout === "premium" && (
        <div className="w-full h-full bg-gray-800 flex items-center justify-center">
          <div className="w-2/3 h-1 bg-white/20 rounded" />
        </div>
      )}
      {layout === "vibrant" && (
        <div className="w-full h-full bg-gradient-to-br from-emerald-100 to-blue-100 relative">
          <div className="absolute top-2 left-2 w-8 h-8 bg-emerald-400/40 rounded-full" />
          <div className="absolute bottom-2 right-2 w-6 h-6 bg-blue-400/40 rounded-full" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-12 h-1 bg-white/60 rounded-full" />
        </div>
      )}
      {layout === "lifestyle" && (
        <div className="w-full h-full bg-gradient-to-br from-amber-50 to-orange-50 relative">
          <div className="absolute top-3 left-3 w-10 h-0.5 bg-amber-300 rounded" />
          <div className="absolute bottom-3 right-3 w-8 h-0.5 bg-orange-300 rounded" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 bg-amber-200/30 rounded-full" />
        </div>
      )}
      {layout === "eco" && (
        <div className="w-full h-full bg-gradient-to-br from-green-50 to-emerald-50 relative">
          <div className="absolute top-2 left-2 w-6 h-6 bg-green-300/40 rounded-full" />
          <div className="absolute bottom-2 right-2 w-4 h-4 bg-emerald-300/40 rounded-full" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-10 h-0.5 bg-green-400/60 rounded-full" />
        </div>
      )}
      {layout === "mixed" && (
        <div className="w-full h-full bg-gradient-to-br from-purple-50 to-pink-50 relative">
          <div className="absolute top-2 left-2 w-8 h-0.5 bg-purple-300 rounded" />
          <div className="absolute bottom-2 right-2 w-6 h-0.5 bg-pink-300 rounded" />
          <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-6 h-6 bg-purple-300/30 rounded-full" />
        </div>
      )}
    </div>
  );
}


// Компонент фона с сеткой
function CanvasGrid() {
  return (
    <div className="fixed inset-0 pointer-events-none" style={{ zIndex: 0 }}>
      {/* Едва заметная сетка (opacity 3%) */}
      <div
        className="absolute inset-0"
        style={{
          backgroundImage: `
            linear-gradient(rgba(0, 0, 0, 0.03) 1px, transparent 1px),
            linear-gradient(90deg, rgba(0, 0, 0, 0.03) 1px, transparent 1px)
          `,
          backgroundSize: "40px 40px",
        }}
      />
    </div>
  );
}

// Компонент виджета-карточки (Парящий остров)
function WidgetCard({ children, number }: { children: React.ReactNode; number?: string }) {
  return (
    <div className="relative bg-white rounded-[24px] shadow-lg shadow-black/5 border border-transparent p-5">
      {number && (
        <div className="absolute top-4 right-4 text-[10px] font-medium text-gray-300">
          {number}
        </div>
      )}
      {children}
    </div>
  );
}

// Компонент карточки стиля (вертикальный стек - чистый стиль)
function StyleCardVertical({ style, isSelected, onClick }: { style: typeof CARD_STYLES[0]; isSelected: boolean; onClick: () => void }) {
  const Icon = style.icon;
  return (
    <button
      onClick={onClick}
      className={`w-full flex items-center gap-3 p-3 rounded-lg transition-all duration-200 ${
        isSelected
          ? "bg-emerald-50"
          : "bg-white hover:bg-gray-50"
      }`}
    >
      {/* Иконка */}
      <div className="flex-shrink-0">
        <Icon className={`w-5 h-5 ${isSelected ? "text-[#1F4E3D]" : "text-gray-400"}`} />
      </div>
      {/* Текст */}
      <div className="flex-1 text-left">
        <div className={`text-sm font-semibold ${isSelected ? "text-[#1F4E3D]" : "text-gray-900"}`}>
          {style.name}
        </div>
      </div>
    </button>
  );
}

/** Ширина левой панели и правой колонки действий: подстраиваются под экран. */
const FLOW_PANEL_W = "clamp(340px, 30vw, 440px)";

// Слот для карточки (пустое состояние)
function CardSlot({ index, aspectRatio }: { index: number; aspectRatio: "3:4" | "1:1" }) {
  return (
    <div
      className="flex h-full w-full flex-col items-center justify-center gap-1.5 rounded-[18px] border border-dashed border-[var(--hub-border-strong)]"
      style={{ aspectRatio: aspectRatio === "3:4" ? "3 / 4" : "1 / 1" }}
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full border border-[var(--hub-border-strong)] text-[15px] font-semibold text-[var(--hub-text-muted)]">
        {index + 1}
      </span>
      <span className="text-[13px] font-medium text-[var(--hub-text-subtle)]">Вариант {index + 1}</span>
    </div>
  );
}

/** Палитры «переливающихся» анимаций: у каждой из четырёх карточек свой цвет. */
const GEN_PALETTES = [
  { base: "#13201a", blobs: ["rgba(163,230,53,0.95)", "rgba(52,211,153,0.85)", "rgba(254,240,138,0.65)", "rgba(16,185,129,0.85)"], dots: ["#ecfccb", "#bef264", "#a3e635", "#ffffff"], glow: "rgba(217,249,157,0.9)" },
  { base: "#0e1a2c", blobs: ["rgba(59,130,246,0.95)", "rgba(34,211,238,0.85)", "rgba(129,140,248,0.8)", "rgba(14,165,233,0.85)"], dots: ["#dbeafe", "#93c5fd", "#67e8f9", "#ffffff"], glow: "rgba(147,197,253,0.9)" },
  { base: "#1c1430", blobs: ["rgba(167,139,250,0.95)", "rgba(236,72,153,0.85)", "rgba(244,114,182,0.75)", "rgba(99,102,241,0.85)"], dots: ["#ede9fe", "#c4b5fd", "#f9a8d4", "#ffffff"], glow: "rgba(196,181,253,0.9)" },
  { base: "#26170d", blobs: ["rgba(251,146,60,0.95)", "rgba(250,204,21,0.85)", "rgba(244,63,94,0.75)", "rgba(253,186,116,0.8)"], dots: ["#ffedd5", "#fdba74", "#fde047", "#ffffff"], glow: "rgba(253,186,116,0.9)" },
] as const;

const GEN_PHASES = ["Придумываем концепцию", "Расставляем свет и композицию", "Рисуем карточку", "Доводим детали"];

/** Анимация создания карточки: тёмная основа, переливающиеся цветные пятна и мерцающие точки. */
function FlowGeneratingCard({
  aspectRatio,
  cardIndex = 0,
}: {
  aspectRatio: "3:4" | "4:3" | "9:16" | "1:1";
  cardIndex?: number;
}) {
  const pal = GEN_PALETTES[cardIndex % GEN_PALETTES.length];
  const cols = 12;
  const rows = aspectRatio === "3:4" ? 16 : aspectRatio === "4:3" ? 9 : aspectRatio === "9:16" ? 21 : 12;
  const ratio = aspectRatio === "3:4" ? "3 / 4" : aspectRatio === "4:3" ? "4 / 3" : aspectRatio === "9:16" ? "9 / 16" : "1 / 1";
  const [phase, setPhase] = useState(0);
  useEffect(() => {
    const t = setInterval(() => setPhase((p) => (p + 1) % GEN_PHASES.length), 6000 + cardIndex * 700);
    return () => clearInterval(t);
  }, [cardIndex]);
  const blobs = [
    { top: "-20%", left: "-10%", w: "80%", h: "80%", anim: "fgA 14.3s", delay: "0s", blur: 42 },
    { bottom: "-15%", left: "5%", w: "85%", h: "70%", anim: "fgC 17.1s", delay: "0.9s", blur: 46 },
    { bottom: "-10%", right: "-5%", w: "65%", h: "60%", anim: "fgE 9.8s", delay: "1.5s", blur: 44 },
    { top: "15%", right: "-15%", w: "65%", h: "65%", anim: "fgB 11.7s", delay: "2.1s", blur: 40 },
  ] as Array<{ top?: string; bottom?: string; left?: string; right?: string; w: string; h: string; anim: string; delay: string; blur: number }>;
  return (
    <div
      className="relative flex w-full flex-col items-start justify-end overflow-hidden rounded-[18px]"
      style={{ aspectRatio: ratio, background: pal.base }}
      role="status"
      aria-label={`Создаём вариант ${cardIndex + 1}`}
    >
      <style>{`
        @keyframes fgA { 0%{transform:translate(0,0) rotate(0) scale(1)} 20%{transform:translate(22%,-18%) rotate(25deg) scale(1.2)} 40%{transform:translate(-8%,30%) rotate(-15deg) scale(.85)} 60%{transform:translate(35%,15%) rotate(40deg) scale(1.15)} 80%{transform:translate(-20%,-5%) rotate(-10deg) scale(1.05)} 100%{transform:translate(0,0) rotate(0) scale(1)} }
        @keyframes fgB { 0%{transform:translate(0,0) rotate(0) scale(1.1)} 25%{transform:translate(-28%,20%) rotate(-30deg) scale(.9)} 50%{transform:translate(18%,-25%) rotate(20deg) scale(1.25)} 75%{transform:translate(-10%,35%) rotate(-5deg) scale(.95)} 100%{transform:translate(0,0) rotate(0) scale(1.1)} }
        @keyframes fgC { 0%{transform:translate(0,0) rotate(0) scale(.9)} 30%{transform:translate(30%,25%) rotate(35deg) scale(1.2)} 55%{transform:translate(-15%,-20%) rotate(-20deg) scale(1)} 80%{transform:translate(20%,-10%) rotate(15deg) scale(1.15)} 100%{transform:translate(0,0) rotate(0) scale(.9)} }
        @keyframes fgE { 0%{transform:translate(0,0) rotate(0) scale(1)} 28%{transform:translate(20%,30%) rotate(-25deg) scale(1.2)} 56%{transform:translate(-30%,5%) rotate(15deg) scale(.85)} 84%{transform:translate(10%,-28%) rotate(-35deg) scale(1.1)} 100%{transform:translate(0,0) rotate(0) scale(1)} }
        @keyframes fgDot { 0%,100%{opacity:.25;transform:scale(.75)} 50%{opacity:1;transform:scale(1.2)} }
      `}</style>
      <div className="pointer-events-none absolute inset-0 overflow-hidden">
        {blobs.map((b, i) => (
          <div
            key={i}
            style={{
              position: "absolute",
              top: b.top,
              bottom: b.bottom,
              left: b.left,
              right: b.right,
              width: b.w,
              height: b.h,
              background: `radial-gradient(ellipse 65% 60% at 50% 50%, ${pal.blobs[i]} 0%, transparent 76%)`,
              filter: `blur(${b.blur}px)`,
              animation: `${b.anim} ease-in-out infinite`,
              animationDelay: b.delay,
            }}
          />
        ))}
      </div>
      <div
        className="pointer-events-none absolute inset-0 grid p-3 opacity-70 mix-blend-screen"
        style={{ gridTemplateColumns: `repeat(${cols}, 1fr)`, gridTemplateRows: `repeat(${rows}, 1fr)`, gap: "4px" }}
      >
        {Array.from({ length: cols * rows }).map((_, i) => (
          <div
            key={i}
            className="self-center justify-self-center rounded-full"
            style={{
              width: 4,
              height: 4,
              backgroundColor: pal.dots[i % 4],
              boxShadow: i % 5 === 0 ? `0 0 6px ${pal.glow}` : undefined,
              animation: `fgDot ${0.95 + (i % 4) * 0.22}s ease-in-out ${(i * 0.045) % 1.9}s infinite`,
              willChange: "opacity, transform",
            }}
          />
        ))}
      </div>
      <div className="relative z-10 w-full bg-gradient-to-t from-black/55 via-black/10 to-transparent px-4 pb-3.5 pt-12">
        <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/55">Вариант {cardIndex + 1}</p>
        <p className="mt-1 text-[14px] font-medium leading-tight text-white/85">{GEN_PHASES[phase]}…</p>
      </div>
    </div>
  );
}

function LoadingDotsCard({ aspectRatio, cardIndex = 0 }: { aspectRatio: "3:4" | "1:1"; cardIndex?: number }) {
  return <FlowGeneratingCard aspectRatio={aspectRatio} cardIndex={cardIndex} />;
}

function LoadingDotsCardSlide({ aspectRatio }: { aspectRatio: "3:4" | "4:3" | "9:16" | "1:1" }) {
  return <FlowGeneratingCard aspectRatio={aspectRatio} cardIndex={0} />;
}

// Модальное окно для просмотра карточки
function CardModal({ 
  imageUrl, 
  isOpen, 
  onClose 
}: { 
  imageUrl: string; 
  isOpen: boolean; 
  onClose: () => void;
}) {
  if (!isOpen) return null;

  return (
    <AnimatePresence>
      {isOpen && (
        <>
          {/* Затемнение фона */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/80 z-50 flex items-center justify-center p-4"
          >
            {/* Карточка в модальном окне */}
            <motion.div
              initial={{ scale: 0.9, opacity: 0 }}
              animate={{ scale: 1, opacity: 1 }}
              exit={{ scale: 0.9, opacity: 0 }}
              onClick={(e) => e.stopPropagation()}
              className="relative max-w-5xl max-h-[85vh] w-full flex items-center justify-center"
            >
              <div className="relative w-full h-full flex items-center justify-center">
                <div className="relative max-w-full max-h-[85vh]">
                  <FlowCardImage
                    imageUrl={imageUrl}
                    fullResolution
                    alt="Сгенерированная карточка"
                    className="max-w-full max-h-[85vh] w-auto h-auto rounded-lg shadow-2xl object-contain"
                    loading="eager"
                    fetchPriority="high"
                  />
                  
                  {/* Кнопка закрытия - внутри контейнера изображения */}
                  <button
                    onClick={onClose}
                    className="absolute top-4 right-4 p-2 bg-white/90 hover:bg-white rounded-full shadow-lg transition-colors z-10"
                  >
                    <X className="w-5 h-5 text-gray-900" />
                  </button>
                </div>
              </div>
            </motion.div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
}

// Карточка результата
function ResultCard({
  imageUrl,
  aspectRatio,
  index,
  onOpenModal,
  isSelectionMode = false,
  isSelected = false,
  dimmed = false,
  onSelect,
}: {
  imageUrl: string;
  aspectRatio: "3:4" | "1:1";
  index: number;
  onOpenModal: () => void;
  isSelectionMode?: boolean;
  isSelected?: boolean;
  dimmed?: boolean;
  onSelect?: () => void;
}) {
  const [downloading, setDownloading] = useState(false);
  const [downloaded, setDownloaded] = useState(false);
  const { showToast } = useToast();

  const handleDownload = async (e: React.MouseEvent) => {
    e.stopPropagation();
    if (downloading) return;
    setDownloading(true);
    setDownloaded(false);
    try {
      await triggerDownloadFromRemoteUrl({
        url: imageUrl,
        mediaType: "image",
        filenameBase: `karto-card-${index + 1}-${Date.now()}`,
      });
      setDownloaded(true);
      showToast({ type: "success", message: `Вариант ${index + 1} сохранён в загрузки`, durationMs: 2500 });
      setTimeout(() => setDownloaded(false), 2200);
    } catch (error) {
      console.warn("Ошибка скачивания:", error);
      showToast({ type: "error", message: "Не удалось скачать. Попробуйте ещё раз." });
    } finally {
      setDownloading(false);
    }
  };

  const open = isSelectionMode && onSelect ? onSelect : onOpenModal;

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.97 }}
      animate={{ opacity: dimmed ? 0.55 : 1, scale: 1 }}
      transition={{ duration: 0.25 }}
      className={`group relative w-full cursor-pointer overflow-hidden rounded-[18px] bg-black/[0.04] transition-shadow ${
        isSelectionMode && isSelected ? "ring-[3px] ring-[#070907] ring-offset-2 ring-offset-[var(--hub-canvas)]" : "hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.45)]"
      }`}
      style={{ aspectRatio: aspectRatio === "3:4" ? "3 / 4" : "1 / 1" }}
      onClick={open}
      role={isSelectionMode ? "radio" : "button"}
      aria-checked={isSelectionMode ? isSelected : undefined}
      aria-label={isSelectionMode ? `Выбрать вариант ${index + 1}` : `Открыть вариант ${index + 1}`}
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          open();
        }
      }}
    >
      <FlowCardImage
        imageUrl={imageUrl}
        previewMaxWidth={GALLERY_GRID_PROXY_MAX_WIDTH}
        alt={`Вариант ${index + 1}`}
        className="absolute inset-0 h-full w-full object-contain"
      />

      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/90 px-2.5 py-1 text-[12px] font-semibold text-[var(--hub-text)] shadow-sm">
        Вариант {index + 1}
      </span>

      {isSelectionMode ? (
        <span
          className={`absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-full border-2 transition-colors ${
            isSelected ? "border-white bg-white text-[var(--hub-text)] shadow-md" : "border-white bg-white/40 text-transparent"
          }`}
          aria-hidden
        >
          <Check className="h-[18px] w-[18px]" strokeWidth={3} />
        </span>
      ) : (
        <div className="absolute bottom-3 right-3 flex gap-2">
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onOpenModal();
            }}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-[#070907]"
            title="Открыть крупно"
            aria-label="Открыть крупно"
          >
            <Maximize2 className="h-[18px] w-[18px]" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={downloading}
            className="flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105 focus-visible:ring-2 focus-visible:ring-[#070907] disabled:opacity-80"
            title="Скачать"
            aria-label="Скачать вариант"
          >
            {downloading ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : downloaded ? <Check className="h-[18px] w-[18px]" strokeWidth={3} /> : <Download className="h-[18px] w-[18px]" />}
          </button>
        </div>
      )}
    </motion.div>
  );
}

/** Фото товара: квадрат; при наведении показывается крупно сбоку (поверх страницы, без обрезки панелью). */
function ProductPhotoSquare({
  url,
  name,
  size = 112,
  onReplace,
}: {
  url: string | null;
  name: string;
  size?: number;
  onReplace: () => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  const show = () => {
    const el = ref.current;
    if (!el || !url) return;
    const r = el.getBoundingClientRect();
    const panel = el.closest("[data-flow-left-panel]")?.getBoundingClientRect();
    const left = (panel?.right ?? r.right) + 12;
    const top = Math.max(76, Math.min(r.top - 8, window.innerHeight - 468));
    setPos({ left, top });
  };
  return (
    <div ref={ref} className="relative shrink-0" style={{ width: size, height: size }} onMouseEnter={show} onMouseLeave={() => setPos(null)}>
      {url ? (
        <GalleryProxiedImg
          remoteUrl={url}
          alt={name}
          previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
          className="bg-black/[0.04] object-contain"
          style={{ width: size, height: size, objectFit: "contain", cursor: "zoom-in" }}
        />
      ) : (
        <button
          type="button"
          onClick={onReplace}
          className="flex h-full w-full flex-col items-center justify-center gap-1 border border-dashed border-[var(--hub-border-strong)] text-[12px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]"
        >
          <ImageIcon className="h-6 w-6" strokeWidth={1.5} />
          Добавить
        </button>
      )}
      {url ? (
        <button
          type="button"
          onClick={onReplace}
          title="Заменить фото"
          aria-label="Заменить фото товара"
          className="absolute -bottom-1.5 -right-1.5 flex h-8 w-8 items-center justify-center rounded-full border border-[var(--hub-border-card)] bg-white text-[var(--hub-text)] shadow-sm outline-none transition-colors hover:bg-[var(--hub-lime)] hover:text-[var(--hub-on-lime)] focus-visible:ring-2 focus-visible:ring-[#070907]"
        >
          <Camera className="h-4 w-4" />
        </button>
      ) : null}
      {pos && url && typeof document !== "undefined"
        ? createPortal(
            <div
              className="pointer-events-none fixed z-[120] w-[min(440px,40vw)] border border-[var(--hub-border-card)] bg-white p-2 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)]"
              style={{ left: pos.left, top: pos.top }}
            >
              <GalleryProxiedImg
                remoteUrl={url}
                alt={name}
                previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
                className=""
                style={{ width: "100%", maxHeight: "min(440px, 70vh)", objectFit: "contain", background: "#f6f6f3" }}
              />
            </div>,
            document.body
          )
        : null}
    </div>
  );
}

export default function VisualPage() {
  const router = useRouter();
  
  // Пользователь для баг-репортов
  const [user, setUser] = useState<any>(null);
  
  // Данные из предыдущих этапов
  const [productName, setProductName] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [productDescription, setProductDescription] = useState("");
  const [sessionId, setSessionId] = useState<string | null>(null);
  const demoSession = useDemoFlowSession(sessionId);
  
  // Состояние интерфейса
  const [isGenerating, setIsGenerating] = useState(false);
  const [generatedCards, setGeneratedCards] = useState<(string | null)[]>([]);
  const filledCardCount = useMemo(() => countFilledCardSlots(generatedCards), [generatedCards]);
  const [selectedCardForModal, setSelectedCardForModal] = useState<string | null>(null);
  const [isSelectionMode, setIsSelectionMode] = useState(false);
  const [selectedCardIndex, setSelectedCardIndex] = useState<number | null>(null);
  const [isEditMode, setIsEditMode] = useState(false);
  const [editRequest, setEditRequest] = useState("");
  const [isEditing, setIsEditing] = useState(false);
  const [originalCardImage, setOriginalCardImage] = useState<string | null>(null); // Оригинальное изображение до редактирования
  const [lastEditedImage, setLastEditedImage] = useState<string | null>(null); // Последнее отредактированное изображение
  
  // Третий экран: Серия карточек
  const [isSeriesMode, setIsSeriesMode] = useState(false); // Режим создания серии
  const [slides, setSlides] = useState<FlowSlide[]>([]);
  const [activeSlideId, setActiveSlideId] = useState<number | null>(null);
  const [slidePrompt, setSlidePrompt] = useState("");
  const [selectedScenario, setSelectedScenario] = useState<string | null>(null);
  const [slideAspectRatio, setSlideAspectRatio] = useState<"3:4" | "4:3" | "9:16" | "1:1">("3:4");
  const [isGeneratingSlide, setIsGeneratingSlide] = useState(false);
  const [isAnimatingCard, setIsAnimatingCard] = useState(false);
  const [slideMediaMode, setSlideMediaMode] = useState<"photo" | "video">("photo");
  const [flowVideoDuration, setFlowVideoDuration] = useState(6);
  const [flowVideoReferences, setFlowVideoReferences] = useState<string[]>([]);
  const FLOW_VIDEO_REF_MAX = 1;
  const processedVideoTaskIdsRef = useRef<Set<string>>(new Set());
  const flowDevSkipBatch = isFlowDevSkipBatchEnabled();
  const flowDevBypass = isFlowDevBypassClientEnabled();

  const flowVideoTokenEstimate = useMemo(() => {
    if (slideMediaMode !== "video") return null;
    return estimateGrokImagine720TokenCost(flowVideoDuration);
  }, [slideMediaMode, flowVideoDuration]);
  const [viewingImage, setViewingImage] = useState<string | null>(null); // Изображение для просмотра
  const [useEnvironment, setUseEnvironment] = useState(true); // Использовать обстановку предыдущей карточки
  const [productMismatchError, setProductMismatchError] = useState<{
    show: boolean;
    recognizedProduct?: string;
    currentProduct?: string;
  }>({ show: false });
  const [isCheckingProduct, setIsCheckingProduct] = useState(false);
  const [generationError, setGenerationError] = useState<{
    show: boolean;
    message?: string;
    canRetry?: boolean;
  }>({ show: false });
  const { showToast } = useToast();
  const longWaitTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const fetchAbortRef = useRef<AbortController | null>(null);
  /** Защита от повторного запуска батча (двойной клик / Повторить пока первый запрос ещё в полёте). */
  const batchInFlightRef = useRef(false);
  /** Опрос прогресса, пока батч на сервере (даже если isGenerating уже сброшен). */
  const [batchPolling, setBatchPolling] = useState(false);
  const lastCardsJsonRef = useRef("");
  const pollInFlightRef = useRef(false);
  const cardHydrateAttemptRef = useRef("");
  const [visualQuota, setVisualQuota] = useState<{ used: number; remaining: number; limit: number }>({
    used: 0,
    remaining: 0,
    limit: 0,
  });
  const [flowCreditsRemaining, setFlowCreditsRemaining] = useState<number | null>(null);
  const applyFlowQuota = (data: FlowQuotaApiPayload) => {
    const parsed = parseFlowQuotaUpdates(data);
    if (parsed.creditsRemaining != null) setFlowCreditsRemaining(parsed.creditsRemaining);
    if (parsed.visualQuota) setVisualQuota(parsed.visualQuota);
  };
  const flowCreditsDisplay =
    flowCreditsRemaining ??
    Math.max(
      0,
      visualQuota.remaining * (demoSession.isDemo ? CREDIT_PHOTO_2K : CREDIT_PHOTO_4K)
    );
  /** Ключ variantUrl при активном скачивании слайда (анти-спам + спиннер). */
  const [slideDownloadBusy, setSlideDownloadBusy] = useState<string | null>(null);
  const [isHelpOpen, setIsHelpOpen] = useState(false); // Открыта ли подсказка справа
  
  // Настройки панели
  const [aspectRatio, setAspectRatio] = useState<"3:4" | "1:1">("3:4");
  const [addText, setAddText] = useState(false);
  const [title, setTitle] = useState("");
  const [bullets, setBullets] = useState<string[]>([""]);
  const [selectedStyle, setSelectedStyle] = useState("ai-choice");
  const [isFormatExpanded, setIsFormatExpanded] = useState(false);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [customPrompt, setCustomPrompt] = useState("");

  const [flowBrandMaster, setFlowBrandMaster] = useState(readFlowBrandMasterLs);
  const [flowBrandPanelOpen, setFlowBrandPanelOpen] = useState(readFlowBrandMasterLs);
  const [flowBrandToggles, setFlowBrandToggles] = useState<
    Record<FreeCreativityBrandToggleKey, boolean>
  >(() => ({ ...FREE_BRAND_TOGGLE_DEFAULTS }));
  const [flowBrandDraftJson, setFlowBrandDraftJson] = useState<Record<string, unknown> | null>(null);
  const [flowBrandWizardDone, setFlowBrandWizardDone] = useState(false);
  const flowBrandMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    try {
      const raw = localStorage.getItem(LS_FREE_BRAND_TOGGLES);
      if (raw) {
        const p = JSON.parse(raw) as Partial<Record<FreeCreativityBrandToggleKey, boolean>>;
        setFlowBrandToggles({ ...FREE_BRAND_TOGGLE_DEFAULTS, ...p });
      }
    } catch {
      /* ignore */
    }
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem(LS_FREE_BRAND_MASTER, flowBrandMaster ? "1" : "0");
    } catch {
      /* ignore */
    }
  }, [flowBrandMaster]);

  useEffect(() => {
    try {
      localStorage.setItem(LS_FREE_BRAND_TOGGLES, JSON.stringify(flowBrandToggles));
    } catch {
      /* ignore */
    }
  }, [flowBrandToggles]);

  useEffect(() => {
    if (!flowBrandPanelOpen) return;
    const onDocMouseDown = (e: MouseEvent) => {
      const root = flowBrandMenuRef.current;
      if (root && !root.contains(e.target as Node)) setFlowBrandPanelOpen(false);
    };
    document.addEventListener("mousedown", onDocMouseDown);
    return () => document.removeEventListener("mousedown", onDocMouseDown);
  }, [flowBrandPanelOpen]);

  useEffect(() => {
    if (!user?.id) {
      setFlowBrandDraftJson(null);
      setFlowBrandWizardDone(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      const supabase = createBrowserClient();
      const row = await fetchUserBrandOnboarding(supabase, user.id);
      if (cancelled) return;
      if (!row) {
        setFlowBrandDraftJson(null);
        setFlowBrandWizardDone(false);
        return;
      }
      const dj = row.draft_json;
      const obj =
        dj && typeof dj === "object" && !Array.isArray(dj)
          ? (dj as Record<string, unknown>)
          : null;
      setFlowBrandDraftJson(obj);
      setFlowBrandWizardDone(Boolean(row.wizard_completed_at));
    })();
    return () => {
      cancelled = true;
    };
  }, [user?.id]);

  // Получение пользователя для баг-репортов
  useEffect(() => {
    const checkUser = async () => {
      try {
        const supabase = createBrowserClient();
        const { data: { session } } = await supabase.auth.getSession();
        setUser(session?.user || null);
      } catch (error: any) {
        // Игнорируем ошибки
      }
    };
    checkUser();

    try {
      const supabase = createBrowserClient();
      const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => {
        setUser(session?.user || null);
      });
      return () => subscription.unsubscribe();
    } catch (error) {
      // Игнорируем ошибки
    }
  }, []);

  // Скрываем navbar и footer
  useEffect(() => {
    const navbar = document.querySelector('header');
    const footer = document.querySelector('footer');
    if (navbar) navbar.style.display = 'none';
    if (footer) footer.style.display = 'none';
    return () => {
      if (navbar) navbar.style.display = '';
      if (footer) footer.style.display = '';
    };
  }, []);

  // Настройка скролла на уровне body
  useEffect(() => {
    document.body.style.overflow = 'auto';
    document.documentElement.style.overflow = 'auto';
    return () => {
      document.body.style.overflow = '';
      document.documentElement.style.overflow = '';
    };
  }, []);


  // Загрузка данных из Supabase (+ localStorage fallback)
  useEffect(() => {
    const applyFormSettings = (fs?: PersistedVisualFormSettings | null) => {
      if (!fs) return;
      if (fs.aspectRatio === "3:4" || fs.aspectRatio === "1:1") setAspectRatio(fs.aspectRatio);
      if (typeof fs.addText === "boolean") setAddText(fs.addText);
      if (typeof fs.title === "string") {
        setTitle(fs.title);
        if (fs.title.trim()) titleTouchedRef.current = true;
      }
      if (Array.isArray(fs.bullets)) setBullets(fs.bullets);
      if (typeof fs.customPrompt === "string") setCustomPrompt(fs.customPrompt);
      if (typeof fs.selectedStyle === "string") setSelectedStyle(fs.selectedStyle);
      if (fs.selectedColor !== undefined) setSelectedColor(fs.selectedColor);
    };

    const loadData = async () => {
      const savedSessionId = localStorage.getItem("karto_session_id");
      if (!savedSessionId) {
        const seed = readHubCardSeed();
        if (seed) {
          setProductName(seed.title);
          setProductDescription(seed.description);
          return;
        }
        router.push("/studio/description");
        return;
      }
      
      setSessionId(savedSessionId);
      
      try {
        // Загружаем данные понимания (название, фото)
        const understandingResponse = await fetch("/api/supabase/get-understanding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: savedSessionId }),
        });
        
        const understandingData = await understandingResponse.json();
        if (understandingData.success && understandingData.data) {
          const row = understandingData.data;
          setProductName(
            resolveFlowProductName(row.product_name)
          );
          setPhotoUrl(resolveFlowPhoto(savedSessionId, row.photo_url));
        } else {
          const name = resolveFlowProductName(null);
          const photo = resolveFlowPhoto(savedSessionId, null);
          if (name) setProductName(name);
          if (photo) setPhotoUrl(photo);
        }
        
        // Загружаем описание
        const descriptionResponse = await fetch("/api/supabase/get-description", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: savedSessionId }),
        });
        
        const descriptionData = await descriptionResponse.json();
        if (descriptionData.success && descriptionData.data) {
          const row = descriptionData.data as {
            final_description?: string | null;
            generated_descriptions?: Array<{ description?: string }>;
          };
          let descText = (row.final_description || "").trim();
          if (!descText && Array.isArray(row.generated_descriptions)) {
            for (const item of row.generated_descriptions) {
              const d = String(item?.description || "").trim();
              if (d) {
                descText = d;
                break;
              }
            }
          }
          setProductDescription(descText);
          if (descText) {
            setTitle((prev) => prev || productName || "");
          }
        }

        const lsState = readVisualPageStateFromLs(savedSessionId);

        // Загружаем состояние визуала (промежуточное состояние)
        const visualStateResponse = await fetch("/api/supabase/get-results", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: savedSessionId }),
        });
        
        const visualStateData = await visualStateResponse.json();
        
        let restoredCards = false;

        // Приоритет 1: Если есть сохраненное состояние
        if (visualStateData.success && visualStateData.visual_state) {
          const state = visualStateData.visual_state;
          applyFlowQuota({
            generationUsed: state.generation_used,
            generationRemaining:
              typeof state.generation_used === "number" && typeof state.generation_limit === "number"
                ? Math.max(0, Number(state.generation_limit) - Number(state.generation_used))
                : undefined,
            generationLimit: state.generation_limit,
            credits_remaining: state.credits_remaining,
            credits_total: state.credits_total,
          });
          
          if (state.generatedCards && Array.isArray(state.generatedCards)) {
            const norm = normalizeVisualCardSlots(state.generatedCards);
            if (norm.some(Boolean)) {
              setGeneratedCards(norm);
              lastCardsJsonRef.current = JSON.stringify(norm);
              restoredCards = true;
            }
          }
          
          if (state.selectedCardIndex !== null && state.selectedCardIndex !== undefined) {
            setSelectedCardIndex(state.selectedCardIndex);
          }
          
          if (state.isSeriesMode === true) {
            setIsSeriesMode(true);
            if (visualStateData.visual_slides && Array.isArray(visualStateData.visual_slides) && visualStateData.visual_slides.length > 0) {
              setSlides(normalizeFlowSlides(visualStateData.visual_slides));
              if (visualStateData.visual_slides[0]?.id) {
                setActiveSlideId(visualStateData.visual_slides[0].id);
              }
            }
          }

          applyFormSettings(state.formSettings as PersistedVisualFormSettings | undefined);
        } 
        else if (visualStateData.success && visualStateData.visual_slides && Array.isArray(visualStateData.visual_slides) && visualStateData.visual_slides.length > 0) {
          setSlides(normalizeFlowSlides(visualStateData.visual_slides));
          if (visualStateData.visual_slides[0]?.id) {
            setActiveSlideId(visualStateData.visual_slides[0].id);
          }
          setIsSeriesMode(true);
        }

        if (!restoredCards && lsState?.generatedCards?.length) {
          const norm = normalizeVisualCardSlots(lsState.generatedCards);
          if (norm.some(Boolean)) {
            setGeneratedCards(norm);
            lastCardsJsonRef.current = JSON.stringify(norm);
          }
        }

        try {
          const progressRes = await fetch(
            `/api/flow/visual-progress?sessionId=${encodeURIComponent(savedSessionId)}`
          );
          const progressData = await progressRes.json().catch(() => ({} as Record<string, unknown>));
          if (Array.isArray(progressData.slots)) {
            const norm = normalizeVisualCardSlots(progressData.slots);
            if (norm.some(Boolean)) {
              setGeneratedCards(norm);
              lastCardsJsonRef.current = JSON.stringify(norm);
            }
            // Не включаем вечный LoadingDots после F5: только догоняющий poll
            if (progressData.inProgress === true) {
              setBatchPolling(true);
              if (!norm.some(Boolean) && !restoredCards) {
                setIsGenerating(true);
              }
            }
          }
        } catch {
          /* ignore */
        }

        if (lsState?.formSettings) applyFormSettings(lsState.formSettings);
        if (lsState?.selectedCardIndex != null) {
          setSelectedCardIndex(lsState.selectedCardIndex);
        }

        const hasSlidesFromDb =
          visualStateData.success &&
          Array.isArray(visualStateData.visual_slides) &&
          visualStateData.visual_slides.length > 0;
        if (!hasSlidesFromDb) {
          const slidesRaw = localStorage.getItem(flowVisualSlidesKey(savedSessionId));
          if (slidesRaw) {
            try {
              const parsed = JSON.parse(slidesRaw);
              if (Array.isArray(parsed) && parsed.length > 0) {
                setSlides(normalizeFlowSlides(parsed));
                setIsSeriesMode(true);
                if (parsed[0]?.id) setActiveSlideId(parsed[0].id);
              }
            } catch {
              /* ignore */
            }
          }
        }
      } catch (error) {
        console.error("Ошибка загрузки данных:", error);
      }
    };
    
    loadData();
  }, [router]);

  const syncGeneratedCardsFromServer = async (
    sid: string,
    opts?: { progressOnly?: boolean }
  ): Promise<(string | null)[] | null> => {
    try {
      const res = await fetch(
        `/api/flow/visual-progress?sessionId=${encodeURIComponent(sid)}`
      );
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      if (Array.isArray(data.slots)) {
        const norm = normalizeVisualCardSlots(data.slots);
        if (norm.some(Boolean)) return norm;
      }
    } catch {
      /* fallback */
    }

    if (opts?.progressOnly) return null;

    try {
      const res = await fetch("/api/supabase/get-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ session_id: sid }),
      });
      const data = await res.json().catch(() => ({} as Record<string, unknown>));
      const state = data?.visual_state as Record<string, unknown> | undefined;
      if (state?.generatedCards) {
        const norm = normalizeVisualCardSlots(state.generatedCards);
        if (norm.some(Boolean)) return norm;
      }
    } catch {
      /* ignore */
    }

    const lsState = readVisualPageStateFromLs(sid);
    if (lsState?.generatedCards) {
      const norm = normalizeVisualCardSlots(lsState.generatedCards);
      if (norm.some(Boolean)) return norm;
    }
    return null;
  };

  const applyGeneratedCardsIfChanged = (norm: (string | null)[]) => {
    const key = JSON.stringify(norm);
    if (key === lastCardsJsonRef.current) return;
    lastCardsJsonRef.current = key;
    setGeneratedCards(norm);
    if (sessionId) {
      writeVisualPageStateToLs(sessionId, { generatedCards: norm });
    }
  };

  // CDN → /api/serve-file без повторной генерации WaveSpeed
  useEffect(() => {
    if (filledCardCount === 0 || !slotsNeedRemoteHydrate(generatedCards)) return;
    const key = JSON.stringify(generatedCards);
    if (cardHydrateAttemptRef.current === key) return;
    cardHydrateAttemptRef.current = key;

    let cancelled = false;
    void (async () => {
      const hydrated = await hydrateCardUrlSlots(generatedCards);
      if (cancelled) return;
      const hydratedKey = JSON.stringify(hydrated);
      if (hydratedKey !== key) {
        // Не применяем «пустышку», если hydrate потерял все URL
        if (!hydrated.some(Boolean) && generatedCards.some(Boolean)) return;
        cardHydrateAttemptRef.current = hydratedKey;
        applyGeneratedCardsIfChanged(hydrated);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [generatedCards, filledCardCount, sessionId]);

  // Прогресс батча: in-memory + fallback в Supabase (карточки видны до конца HTTP-батча)
  useEffect(() => {
    if (!sessionId || (!isGenerating && !batchPolling)) return;

    let ticks = 0;
    const pollProgress = async () => {
      if (pollInFlightRef.current) return;
      pollInFlightRef.current = true;
      ticks += 1;
      try {
        const res = await fetch(
          `/api/flow/visual-progress?sessionId=${encodeURIComponent(sessionId)}`
        );
        const data = await res.json().catch(() => ({} as Record<string, unknown>));
        let gotFromMemory = false;
        if (Array.isArray(data.slots)) {
          const norm = normalizeVisualCardSlots(data.slots);
          if (norm.some(Boolean)) {
            applyGeneratedCardsIfChanged(norm);
            gotFromMemory = true;
          }
        }
        // Каждые ~2 тика или если память пуста — тянем уже сохранённые CDN из Supabase
        if (!gotFromMemory || ticks % 2 === 0) {
          const synced = await syncGeneratedCardsFromServer(sessionId);
          if (synced) applyGeneratedCardsIfChanged(synced);
        }
        if (data.inProgress === false && Array.isArray(data.slots)) {
          const norm = normalizeVisualCardSlots(data.slots);
          if (norm.some(Boolean)) {
            applyGeneratedCardsIfChanged(norm);
          } else {
            const synced = await syncGeneratedCardsFromServer(sessionId);
            if (synced) applyGeneratedCardsIfChanged(synced);
          }
          setIsGenerating(false);
          setBatchPolling(false);
        }
        if (typeof data.generationUsed === "number") {
          applyFlowQuota(data);
        }
      } finally {
        pollInFlightRef.current = false;
      }
    };

    void pollProgress();
    const id = setInterval(() => void pollProgress(), 1000);
    return () => clearInterval(id);
  }, [isGenerating, batchPolling, sessionId]);

  // Все 4 слота заполнены — сразу показываем «Перегенерировать» / «Выбрать» (не ждём hydrate/persist батча)
  useEffect(() => {
    if (filledCardCount < 4 || !sessionId) return;
    if (!isGenerating && !batchPolling) return;
    setBatchPolling(false);
    setIsGenerating(false);

    void fetch(
      `/api/flow/visual-progress?sessionId=${encodeURIComponent(sessionId)}`
    )
      .then((r) => r.json())
      .then((data: Record<string, unknown>) => {
        if (typeof data.generationUsed !== "number") return;
        applyFlowQuota(data);
      })
      .catch(() => {
        /* ignore */
      });
  }, [filledCardCount, isGenerating, batchPolling, sessionId]);

  // Сохраняем slides в localStorage и Supabase при изменении
  useEffect(() => {
    if (slides.length > 0 && sessionId) {
      localStorage.setItem(flowVisualSlidesKey(sessionId), JSON.stringify(slides));
      
      // Сохраняем в Supabase сразу
      fetch("/api/supabase/save-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          visual_slides: slides.filter(
            (slide) =>
              slide.imageUrl ||
              slide.videoUrl ||
              (slide.videoVariants?.length ?? 0) > 0
          ),
          price_analysis: null,
        }),
      }).catch((error) => {
        console.warn("Не удалось сохранить визуальные данные в Supabase:", error);
      });
    }
  }, [slides, sessionId]);

  // Сохраняем промежуточное состояние визуала — только когда есть готовые карточки и батч не идёт
  useEffect(() => {
    if (
      !sessionId ||
      batchPolling ||
      isGenerating ||
      filledCardCount === 0
    ) {
      return;
    }

    const formSettings: PersistedVisualFormSettings = {
      aspectRatio,
      addText,
      title,
      bullets,
      customPrompt,
      selectedStyle,
      selectedColor,
    };
    const visualState = {
      generatedCards: generatedCards,
      selectedCardIndex: selectedCardIndex,
      isSeriesMode: isSeriesMode,
      generation_used: visualQuota.used,
      generation_limit: visualQuota.limit,
      formSettings,
    };

    writeVisualPageStateToLs(sessionId, visualState);

    const timer = setTimeout(() => {
      fetch("/api/supabase/save-results", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          visual_state: visualState,
        }),
      }).catch((error) => {
        console.warn("Не удалось сохранить состояние визуала в Supabase:", error);
      });
    }, 2500);

    return () => clearTimeout(timer);
  }, [
    generatedCards,
    filledCardCount,
    selectedCardIndex,
    isSeriesMode,
    sessionId,
    batchPolling,
    isGenerating,
    visualQuota.used,
    visualQuota.limit,
    aspectRatio,
    addText,
    title,
    bullets,
    customPrompt,
    selectedStyle,
    selectedColor,
  ]);

  const flowBrandHasReadyProfile = Boolean(
    user?.id &&
      flowBrandWizardDone &&
      flowBrandDraftJson &&
      typeof flowBrandDraftJson === "object"
  );

  const augmentVisualPrompt = (raw: string) => {
    const t = raw.trim();
    if (!flowBrandHasReadyProfile || !flowBrandDraftJson) return t;
    const prefix = buildFreeCreativityBrandPromptPrefix(
      flowBrandDraftJson,
      flowBrandToggles,
      flowBrandMaster
    );
    return mergeFreeCreativityPrompt(raw, prefix);
  };

  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  const pollForGeneratedCards = async (
    sid: string,
    maxWaitMs: number = 480_000
  ): Promise<(string | null)[] | null> => {
    const startedAt = Date.now();
    while (Date.now() - startedAt < maxWaitMs) {
      try {
        const progressRes = await fetch(
          `/api/flow/visual-progress?sessionId=${encodeURIComponent(sid)}`
        );
        const progressData = await progressRes.json().catch(() => ({} as Record<string, unknown>));
        if (Array.isArray(progressData.slots)) {
          const norm = normalizeVisualCardSlots(progressData.slots);
          if (norm.some(Boolean)) {
            if (progressData.inProgress === false || countFilledCardSlots(norm) >= 4) {
              return norm;
            }
            return norm;
          }
        }
      } catch {
        /* fallback */
      }

      try {
        const res = await fetch("/api/supabase/get-results", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: sid }),
        });
        const data = await res.json().catch(() => ({} as any));
        const state = data?.visual_state;
        const cards = state?.generatedCards;
        if (Array.isArray(cards)) {
          const norm = normalizeVisualCardSlots(cards);
          if (norm.some(Boolean)) {
            if (typeof state.generation_used === "number" || typeof state.generation_limit === "number") {
              applyFlowQuota({
                generationUsed: state.generation_used,
                generationRemaining:
                  typeof state.generation_used === "number" &&
                  typeof state.generation_limit === "number"
                    ? Math.max(0, Number(state.generation_limit) - Number(state.generation_used))
                    : undefined,
                generationLimit: state.generation_limit,
                credits_remaining: state.credits_remaining,
                credits_total: state.credits_total,
              });
            }
            return norm;
          }
        }
      } catch (_) {
        // ignore and retry
      }
      await sleep(2000);
    }
    return null;
  };

  // Генерация карточки
  const handleGenerate = async (options?: { forceRetry?: boolean }) => {
    // Не генерируем, если уже в режиме серии
    if (isSeriesMode) {
      return;
    }
    // Защита от повторного запуска (двойной клик, «Повторить» пока первый запрос ещё в полёте)
    if (batchInFlightRef.current) {
      console.warn("⚠️ [FRONTEND] Батч уже запущен, игнорируем повторный вызов");
      showToast({ type: "info", title: "Генерация уже идёт", message: "Дождитесь завершения текущей генерации." });
      return;
    }
    
    console.log("🔴 [FRONTEND] ========== КНОПКА НАЖАТА ==========");
    console.log("🔴 [FRONTEND] handleGenerate вызвана!");
    
    if (!productName) {
      console.warn("⚠️ [FRONTEND] Нет названия товара!");
      showToast({ type: "info", message: "Впишите название товара в блоке «Ваш товар»." });
      return;
    }
    if (!sessionId) {
      setGenerationError({
        show: true,
        message: "Не найдена сессия Потока. Вернитесь на этап «Понимание» и начните заново.",
      });
      return;
    }

    console.log("🔴 [FRONTEND] Название товара:", productName);
    console.log("🔴 [FRONTEND] isGenerating:", isGenerating);

    setIsGenerating(true);
    setGeneratedCards([null, null, null, null]);
    lastCardsJsonRef.current = JSON.stringify([null, null, null, null]);
    cardHydrateAttemptRef.current = "";
    setGenerationError({ show: false });

    const refPhoto = resolveFlowPhoto(sessionId, photoUrl);
    if (!refPhoto) {
      setGenerationError({
        show: true,
        message:
          "Нужно фото товара. Нажмите на значок камеры у фото в блоке «Ваш товар» слева, загрузите фото и повторите.",
        canRetry: false,
      });
      setIsGenerating(false);
      return;
    }

    let photoForBatch = refPhoto;
    if (refPhoto.startsWith("data:")) {
      try {
        photoForBatch = await compressFlowPhotoDataUrl(refPhoto);
      } catch (e) {
        console.warn("⚠️ [FRONTEND] Сжатие фото не удалось, отправляем как есть:", e);
      }
      try {
        await fetch("/api/flow/session-photo", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ sessionId, photoUrl: photoForBatch }),
        });
      } catch {
        /* сервер подхватит photoUrl из тела батча */
      }
    }

    // Батч: чекпоинт 3 мин на сервере + гонка за 4 URL; клиент ждёт до 7 мин и опрашивает прогресс
    const FETCH_TIMEOUT_MS = 480_000;
    const LONG_WAIT_NOTIFY_MS = 120_000;

    if (longWaitTimerRef.current) clearTimeout(longWaitTimerRef.current);
    longWaitTimerRef.current = null;
    fetchAbortRef.current = new AbortController();
    let fetchTimeoutId: ReturnType<typeof setTimeout> = setTimeout(() => fetchAbortRef.current?.abort(), FETCH_TIMEOUT_MS);
    longWaitTimerRef.current = setTimeout(() => {
      showToast({
        type: "info",
        title: "Генерация занимает больше времени",
        message: "Приносим извинения за ожидание. Сервер продолжает работу — не закрывайте страницу.",
      });
    }, LONG_WAIT_NOTIFY_MS);

    try {
      // Подготовка данных для генерации
      const requestData = {
        productName: productName,
        photoUrl: photoForBatch,
        customPrompt: augmentVisualPrompt(customPrompt || ""),
        addText: addText,
        title: addText ? (title || productName) : "",
        bullets: addText ? bullets.filter((b: string) => b && b.trim()) : [],
        aspectRatio: aspectRatio,
        count: 4,
        sessionId: sessionId,
      };

      console.log("🚀 [FRONTEND] Запуск генерации 4 карточек с умными концепциями");
      console.log("🚀 [FRONTEND] Данные:", {
        ...requestData,
        photoUrl: photoForBatch.startsWith("data:")
          ? `data:image… (${Math.round(photoForBatch.length / 1024)} KB)`
          : photoForBatch.slice(0, 80),
      });
      console.log("🚀 [FRONTEND] Вызываю endpoint: /api/generate-cards-batch");

      batchInFlightRef.current = true;
      setBatchPolling(true);
      // Используем batch endpoint для генерации 4 карточек с разными концепциями от OpenRouter
      const response = await fetch("/api/generate-cards-batch", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify(requestData),
        signal: fetchAbortRef.current.signal,
      });
      clearTimeout(fetchTimeoutId);

      console.log("📡 [FRONTEND] Ответ получен, статус:", response.status);

      const data = await response.json();
      console.log("📡 [FRONTEND] Данные ответа:", data);

      if (!response.ok || !data.success) {
        console.error("❌ [FRONTEND] Ошибка в ответе:", data);

        if (data.code === "PHOTO_REQUIRED") {
          setGenerationError({
            show: true,
            message: data.error || "Загрузите фото товара на этапе «Понимание».",
            canRetry: false,
          });
          setIsGenerating(false);
          return;
        }

        if (data.code === "PHOTO_UPLOAD_FAILED") {
          setGenerationError({
            show: true,
            message:
              data.error ||
              "Не удалось загрузить фото для WaveSpeed. Проверьте Supabase Storage (bucket generated-images).",
            canRetry: true,
          });
          setIsGenerating(false);
          return;
        }

        // Сервис временно недоступен (сеть/хостинг)
        if (response.status === 503 || data.code === "SERVICE_UNAVAILABLE") {
          setGenerationError({
            show: true,
            message: data.error || "Сервис генерации временно недоступен. Попробуйте позже или нажмите «Повторить».",
            canRetry: true,
          });
          setIsGenerating(false);
          return;
        }

        if (data.code === "IMAGE_PROVIDER_AUTH" || response.status === 401) {
          setGenerationError({
            show: true,
            message:
              data.error ||
              "Неверный ключ WaveSpeed/EvoLink. Проверьте WAVESPEED_API_KEY и EVOLINK_API_KEY в .env.local.",
            canRetry: true,
          });
          setIsGenerating(false);
          return;
        }

        if (data.code === "INSUFFICIENT_CREDITS" || response.status === 402) {
          setGenerationError({
            show: true,
            message:
              data.error ||
              "Недостаточно кредитов на счёте WaveSpeed/EvoLink. Пополните баланс в личном кабинете провайдера.",
            canRetry: true,
          });
          setIsGenerating(false);
          return;
        }

        if (data.code === "IMAGE_PROVIDER_NOT_CONFIGURED") {
          setGenerationError({
            show: true,
            message:
              data.error ||
              "Не настроен ключ генерации изображений (WAVESPEED_API_KEY или EVOLINK_API_KEY).",
            canRetry: false,
          });
          setIsGenerating(false);
          return;
        }

        // Если это ошибка несоответствия товара - показываем красивое сообщение
        if (data.error && data.error.includes("не соответствует")) {
          setGenerationError({
            show: true,
            message: `Генерация заблокирована: фотография не соответствует указанному названию товара. Это запрещено. Пожалуйста, загрузите фотографию соответствующего товара или измените название товара.`,
          });
          setIsGenerating(false);
          return;
        }
        if (typeof data.generationUsed === "number" || typeof data.generationRemaining === "number") {
          applyFlowQuota(data);
        }
        
        throw new Error(data.error || data.details || "Ошибка генерации");
      }

      // Сохраняем слоты 1..4 (с null для неготовых вариантов)
      if (data.imageUrls && Array.isArray(data.imageUrls) && data.imageUrls.some(Boolean)) {
        const norm = normalizeVisualCardSlots(data.imageUrls);
        applyGeneratedCardsIfChanged(norm);
        if (sessionId) {
          writeVisualPageStateToLs(sessionId, { generatedCards: norm });
        }
        if (typeof data.generationUsed === "number" || typeof data.generationRemaining === "number") {
          applyFlowQuota(data);
        }
        console.log(
          `✅ [FRONTEND] Сгенерировано ${countFilledCardSlots(normalizeVisualCardSlots(data.imageUrls))} карточек с уникальными концепциями`
        );
        
        if (data.concepts && data.concepts.length > 0) {
          console.log("📋 [FRONTEND] Использованные концепции:");
          data.concepts.forEach((concept: any, index: number) => {
            console.log(`  Концепция ${index + 1}:`, {
              style: concept.style?.substring(0, 80) + "...",
              mood: concept.mood,
              colors: concept.colors?.substring(0, 60) + "...",
            });
          });
        } else {
          console.warn("⚠️ [FRONTEND] Концепции не получены в ответе!");
        }
      } else {
        throw new Error("Не получены URL карточек");
      }

    } catch (error: unknown) {
      clearTimeout(fetchTimeoutId);
      if (longWaitTimerRef.current) {
        clearTimeout(longWaitTimerRef.current);
        longWaitTimerRef.current = null;
      }
      if (error instanceof Error && error.name === "AbortError") {
        showToast({
          type: "info",
          title: "Долгое ожидание",
          message: "Проверяем, успел ли сервер сохранить готовые карточки…",
        });
        const cards = sessionId ? await pollForGeneratedCards(sessionId, 120_000) : null;
        if (cards && cards.some(Boolean)) {
          applyGeneratedCardsIfChanged(normalizeVisualCardSlots(cards));
          return;
        }
        setGenerationError({
          show: true,
          message: "Время ожидания истекло (генерация заняла более 7 минут). Попробуйте ещё раз.",
          canRetry: true,
        });
        return;
      }
      const isNetworkError =
        error instanceof TypeError &&
        (error.message === "Failed to fetch" || (error.message ?? "").toLowerCase().includes("network"));
      if (isNetworkError) {
        showToast({
          type: "info",
          title: "Соединение прервалось",
          message: "Сервер мог продолжить генерацию. Пытаемся восстановить результат…",
        });
        const cards = sessionId ? await pollForGeneratedCards(sessionId, 480_000) : null;
        if (cards && cards.some(Boolean)) {
          setGeneratedCards(normalizeVisualCardSlots(cards));
          return;
        }
        setGenerationError({
          show: true,
          message: "Соединение прервалось во время генерации. Нажмите «Повторить», чтобы попробовать снова.",
          canRetry: true,
        });
        return;
      }
      console.error("❌ Ошибка генерации:", error);
      setGenerationError({
        show: true,
        message: error instanceof Error ? error.message : "Неизвестная ошибка при генерации карточки. Попробуйте еще раз.",
        canRetry: true,
      });
    } finally {
      clearTimeout(fetchTimeoutId);
      if (longWaitTimerRef.current) {
        clearTimeout(longWaitTimerRef.current);
        longWaitTimerRef.current = null;
      }
      if (sessionId) {
        const synced = await syncGeneratedCardsFromServer(sessionId);
        if (synced) applyGeneratedCardsIfChanged(synced);
      }
      batchInFlightRef.current = false;
      setBatchPolling(false);
      setIsGenerating(false);
    }
  };

  const photoInputRef = useRef<HTMLInputElement>(null);
  const titleTouchedRef = useRef(false);
  const savedNameRef = useRef("");
  const [suggestingText, setSuggestingText] = useState(false);
  const [downloadingAll, setDownloadingAll] = useState(false);

  /** Сверка фото и названия: предупреждаем до генерации, а не после. */
  const checkProductMatch = async (name: string, photo: string) => {
    if (!name.trim() || !photo) return;
    setIsCheckingProduct(true);
    try {
      const checkResponse = await fetch("/api/check-product-match", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productName: name.trim(), photoUrl: photo }),
      });
      const checkData = await checkResponse.json();
      if (!checkData.success && checkData.mismatch) {
        setProductMismatchError({ show: true, recognizedProduct: checkData.recognizedProduct, currentProduct: name.trim() });
      } else {
        setProductMismatchError({ show: false });
      }
    } catch {
      // проверка не должна мешать работе
    } finally {
      setIsCheckingProduct(false);
    }
  };

  const persistUnderstanding = (name: string, photo: string | null) => {
    if (!sessionId) return;
    fetch("/api/supabase/save-understanding", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        session_id: sessionId,
        product_name: name.trim(),
        photo_url: photo && !photo.startsWith("data:") ? photo : null,
        selected_method: "photo",
      }),
    }).catch(console.error);
  };

  const handlePhotoFile = async (file: File) => {
    try {
      const result = await compressReferenceFile(file);
      setPhotoUrl(result);
      setProductMismatchError({ show: false });
      if (sessionId) {
        saveFlowSessionPhoto(sessionId, result);
        persistUnderstanding(productName, result);
      }
      void checkProductMatch(productName, result);
    } catch (err) {
      console.warn("Не удалось обработать изображение:", err);
      showToast({ type: "error", message: "Не получилось загрузить это фото. Попробуйте другой файл." });
    }
  };

  /** Название поменяли: сохраняем в сессии и заново сверяем с фото. */
  const commitProductName = () => {
    const name = productName.trim();
    if (!name || name === savedNameRef.current) return;
    savedNameRef.current = name;
    persistUnderstanding(name, photoUrl);
    if (photoUrl) void checkProductMatch(name, photoUrl);
  };

  /** Подбор заголовка и коротких преимуществ по названию и описанию из прошлого этапа. */
  const suggestCardText = async () => {
    if (suggestingText || !productName.trim()) return;
    setSuggestingText(true);
    try {
      const res = await fetch("/api/suggest-card-text", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productName: productName.trim(), description: productDescription }),
      });
      const data = (await res.json()) as { title?: string; bullets?: string[] };
      if (data.title || (data.bullets && data.bullets.length > 0)) {
        if (data.title) {
          titleTouchedRef.current = true;
          setTitle(data.title);
        }
        if (data.bullets && data.bullets.length > 0) setBullets(data.bullets.slice(0, 4));
      } else {
        showToast({ type: "info", message: "Не удалось подобрать текст. Попробуйте ещё раз или впишите свой." });
      }
    } catch {
      showToast({ type: "info", message: "Не удалось подобрать текст. Попробуйте ещё раз или впишите свой." });
    } finally {
      setSuggestingText(false);
    }
  };

  const handleDownloadAll = async () => {
    if (downloadingAll) return;
    const urls = generatedCards.filter((u): u is string => typeof u === "string" && u.length > 0);
    if (urls.length === 0) return;
    setDownloadingAll(true);
    try {
      for (let i = 0; i < urls.length; i++) {
        await triggerDownloadFromRemoteUrl({ url: urls[i], mediaType: "image", filenameBase: `karto-card-${i + 1}-${Date.now()}` });
        await new Promise((r) => setTimeout(r, 350));
      }
      showToast({ type: "success", message: `Сохранено карточек: ${urls.length}`, durationMs: 3000 });
    } catch (error) {
      console.warn("Ошибка скачивания:", error);
      showToast({ type: "error", message: "Не все файлы удалось скачать. Попробуйте скачать по одному." });
    } finally {
      setDownloadingAll(false);
    }
  };

  // Выход из режима выбора по Esc
  useEffect(() => {
    if (!isSelectionMode) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setIsSelectionMode(false);
        setSelectedCardIndex(null);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isSelectionMode]);

  useEffect(() => {
    if (productName.trim() && !savedNameRef.current) savedNameRef.current = productName.trim();
  }, [productName]);

  // Заголовок на карточке повторяет название, пока пользователь не отредактировал его сам
  useEffect(() => {
    if (productName && (!title || !titleTouchedRef.current)) {
      setTitle(productName.length > 40 ? productName.slice(0, 40).replace(/\s+\S*$/, "") : productName);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productName]);

  useEffect(() => {
    const sl = slides.find((x) => x.id === activeSlideId);
    if (sl) setSlideAspectRatio(sl.aspectRatio);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeSlideId]);

  const composerRef = useRef<HTMLDivElement>(null);
  const promptRef = useRef<HTMLTextAreaElement>(null);
  const [composerH, setComposerH] = useState(196);
  useEffect(() => {
    if (!isSeriesMode) return;
    const el = composerRef.current;
    if (!el || typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(() => setComposerH(Math.round(el.getBoundingClientRect().height)));
    ro.observe(el);
    setComposerH(Math.round(el.getBoundingClientRect().height));
    return () => ro.disconnect();
  }, [isSeriesMode]);
  useEffect(() => {
    const t = promptRef.current;
    if (!t) return;
    t.style.height = "auto";
    t.style.height = `${Math.min(t.scrollHeight, 168)}px`;
  }, [slidePrompt, isSeriesMode, slideMediaMode]);
  useEffect(() => {
    if (!viewingImage) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setViewingImage(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [viewingImage]);

  // Размер окна: нужен, чтобы подбирать размер карточек под любой экран и формат
  const [vp, setVp] = useState({ w: 1440, h: 900 });
  useEffect(() => {
    const onResize = () => setVp({ w: window.innerWidth, h: window.innerHeight });
    onResize();
    window.addEventListener("resize", onResize);
    return () => window.removeEventListener("resize", onResize);
  }, []);

  const closeEditMode = () => {
    setIsEditMode(false);
    setEditRequest("");
    setOriginalCardImage(null);
    setLastEditedImage(null);
  };

  /** Правка выбранной карточки по описанию пользователя. */
  const handleApplyEdit = async () => {
    if (!editRequest.trim() || isEditing || selectedCardIndex === null) return;
    const srcUrl = generatedCards[selectedCardIndex];
    if (typeof srcUrl !== "string" || !srcUrl) return;
    setIsEditing(true);
    try {
      const response = await fetch("/api/edit-card", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          imageUrl: srcUrl,
          editRequest: editRequest.trim(),
          productName,
          aspectRatio,
          sessionId: sessionId ?? undefined,
        }),
      });
      const data = await response.json();
      if (data.success && data.imageUrl) {
        if (typeof data.generationUsed === "number" || typeof data.generationRemaining === "number") {
          applyFlowQuota(data);
        }
        if (!originalCardImage) setOriginalCardImage(srcUrl);
        setLastEditedImage(srcUrl);
        const next = normalizeVisualCardSlots([...generatedCards]);
        next[selectedCardIndex] = data.imageUrl;
        setGeneratedCards(next);
        setEditRequest("");
      } else {
        if (response.status === 403 && (data.generationUsed != null || data.generationRemaining != null)) {
          applyFlowQuota(data);
        }
        throw new Error(data.error || "Не получилось изменить карточку");
      }
    } catch (error: any) {
      console.error("Ошибка редактирования:", error);
      showToast({ type: "error", message: `Не получилось изменить карточку: ${error?.message || "попробуйте ещё раз"}` });
    } finally {
      setIsEditing(false);
    }
  };

  /** Переход к серии: выбранная карточка становится первым слайдом. */
  const goToSeriesFromEdit = () => {
    if (selectedCardIndex === null) return;
    const picked = generatedCards[selectedCardIndex];
    if (typeof picked !== "string" || !picked) return;
    const firstSlide: FlowSlide = {
      id: 1,
      imageUrl: picked,
      variants: [picked],
      videoUrl: null,
      videoVariants: [],
      prompt: "",
      scenario: null,
      aspectRatio: aspectRatio === "3:4" ? "3:4" : "1:1",
    };
    setSlides([firstSlide]);
    setActiveSlideId(1);
    setIsEditMode(false);
    setIsSeriesMode(true);
    setEditRequest("");
    setOriginalCardImage(null);
    setLastEditedImage(null);
  };

  // Автозаполнение текста
  const handleAutoFill = () => {
    if (productDescription) {
      setTitle(productName || "Товар");
      const lines = productDescription.split("\n").filter((l) => l.trim());
      const newBullets = lines.slice(0, 3).map((l) => l.substring(0, 60));
      setBullets(newBullets.length > 0 ? newBullets : [""]);
    }
  };

  // Добавление нового буллита
  const addBullet = () => {
    setBullets([...bullets, ""]);
  };

  // Обновление буллита
  const updateBullet = (index: number, value: string) => {
    const newBullets = [...bullets];
    newBullets[index] = value;
    setBullets(newBullets);
  };

  // Удаление буллита
  const removeBullet = (index: number) => {
    if (bullets.length > 1) {
      setBullets(bullets.filter((_, i) => i !== index));
    }
  };

  const enterSeriesModeWithCard = (cardUrl: string, ratio: "3:4" | "4:3" | "9:16" | "1:1" = "3:4") => {
    const firstSlide: FlowSlide = {
      id: 1,
      imageUrl: cardUrl,
      variants: [cardUrl],
      videoUrl: null,
      videoVariants: [],
      prompt: "",
      scenario: null,
      aspectRatio: ratio,
    };
    setSlides([firstSlide]);
    setActiveSlideId(1);
    setIsEditMode(false);
    setIsSeriesMode(true);
    setEditRequest("");
    setOriginalCardImage(null);
    setLastEditedImage(null);
    try {
      localStorage.setItem("karto_flow_dev_last_card", cardUrl);
    } catch {
      /* ignore */
    }
  };

  const handleDevSkipToSeries = () => {
    if (!sessionId) {
      showToast({
        type: "error",
        message: "Нет сессии Потока. Вернитесь на этап «Понимание».",
      });
      return;
    }
    const refPhoto = resolveFlowPhoto(sessionId, photoUrl);
    if (!refPhoto) {
      showToast({
        type: "error",
        message: "Загрузите фото товара на этапе «Понимание».",
      });
      return;
    }
    const ratio: "3:4" | "1:1" = aspectRatio === "1:1" ? "1:1" : "3:4";
    enterSeriesModeWithCard(refPhoto, ratio);
    showToast({
      type: "info",
      title: "Dev: пропуск батча",
      message: "Перешли в режим серии с фото товара как карточкой.",
    });
  };

  const startFlowVideoTask = async (opts: {
    mode: "animate" | "generate";
    cardImageUrl: string;
    aspectRatio: FlowSlide["aspectRatio"];
    slideId: number;
  }) => {
    if (!sessionId) {
      showToast({ type: "error", message: "Не найдена сессия Потока." });
      return;
    }
    if (demoSession.isDemo && !flowDevBypass) {
      showToast({
        type: "error",
        title: "Только полный Поток",
        message: "Видео доступно в платном Потоке.",
      });
      return;
    }

    const busy = slides.some((s) => s.id === opts.slideId && s.pendingVideoTaskId);
    if (busy) {
      showToast({ type: "info", message: "Видео уже генерируется…" });
      return;
    }

    if (opts.mode === "generate" && slidePrompt.trim().length < 3) {
      showToast({
        type: "info",
        message: "Опишите видео в поле ниже (минимум 3 символа).",
      });
      return;
    }

    setIsAnimatingCard(true);
    try {
      const headers = await buildAuthHeaders();
      const customRefs =
        opts.mode === "generate" && flowVideoReferences.length > 0
          ? flowVideoReferences.slice(0, FLOW_VIDEO_REF_MAX)
          : [];

      const response = await fetch("/api/generate-video-flow", {
        method: "POST",
        headers,
        body: JSON.stringify({
          sessionId,
          cardImageUrl: opts.cardImageUrl,
          referenceImageUrls: customRefs,
          mode: opts.mode,
          prompt: slidePrompt.trim() || undefined,
          aspectRatio: flowSlideAspectToVideo(opts.aspectRatio),
          duration: opts.mode === "animate" ? 4 : flowVideoDuration,
        }),
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok || !data.success) {
        if (data.code === "FLOW_VIDEO_DEMO_BLOCKED") {
          showToast({
            type: "error",
            title: "Только полный Поток",
            message: data.error || "Видео доступно в платном Потоке.",
          });
          return;
        }
        throw new Error(data.error || data.details || "Ошибка запуска видео");
      }

      if (typeof data.credits_remaining === "number") {
        applyFlowQuota(data);
      }

      setSlides((prev) =>
        prev.map((s) =>
          s.id === opts.slideId
            ? {
                ...s,
                pendingVideoTaskId: data.taskId as string,
                pendingVideoStartedAt: Date.now(),
                pendingVideoError: undefined,
                prompt: slidePrompt.trim() || s.prompt,
              }
            : s
        )
      );

      showToast({
        type: "info",
        title: opts.mode === "animate" ? "Оживляем карточку" : "Генерируем видео",
        message:
          opts.mode === "animate"
            ? "Короткое видео (4 с) — обычно 2–5 минут."
            : `Видео ${flowVideoDuration} с — обычно 2–5 минут.`,
        durationMs: 6000,
      });

      if (opts.mode === "generate") {
        setSlidePrompt("");
      }
    } catch (error: unknown) {
      const message =
        error instanceof Error ? error.message : "Не удалось запустить видео-генерацию";
      showToast({ type: "error", title: "Ошибка видео", message });
    } finally {
      setIsAnimatingCard(false);
    }
  };

  const handleAnimateCard = async () => {
    if (activeSlideId === null) return;
    const activeSlide = slides.find((s) => s.id === activeSlideId);
    if (!activeSlide?.imageUrl) {
      showToast({ type: "info", message: "Сначала выберите изображение карточки." });
      return;
    }
    const firstSlide = slides.find((s) => s.id === 1);
    const refUrl = activeSlide.imageUrl || firstSlide?.imageUrl;
    if (!refUrl) return;

    await startFlowVideoTask({
      mode: "animate",
      cardImageUrl: refUrl,
      aspectRatio: activeSlide.aspectRatio,
      slideId: activeSlideId,
    });
  };

  const handleSeriesGenerate = async () => {
    if (activeSlideId === null) {
      showToast({ type: "info", message: "Выберите слайд для генерации." });
      return;
    }

    const activeSlide = slides.find((s) => s.id === activeSlideId);
    const firstSlide = slides.find((s) => s.id === 1);
    if (!firstSlide?.imageUrl) {
      showToast({ type: "error", message: "Первый слайд не найден или не имеет изображения." });
      return;
    }
    if (!sessionId) {
      showToast({ type: "error", message: "Не найдена сессия Потока." });
      return;
    }

    const refCardUrl = activeSlide?.imageUrl || firstSlide.imageUrl;
    if (!refCardUrl) {
      showToast({ type: "info", message: "Нужна карточка-референс для генерации." });
      return;
    }

    if (slideMediaMode === "video") {
      await startFlowVideoTask({
        mode: "generate",
        cardImageUrl: refCardUrl,
        aspectRatio: activeSlide?.aspectRatio ?? firstSlide.aspectRatio,
        slideId: activeSlideId,
      });
      return;
    }

    setIsGeneratingSlide(true);
    const slideAbort = new AbortController();
    const slideFetchTimeout = setTimeout(() => slideAbort.abort(), 480_000);
    try {
      const productPhoto = resolveFlowPhoto(sessionId, photoUrl);
      if (!productPhoto) {
        showToast({ type: "error", message: "Нужно фото товара. Нажмите на значок камеры у фото в блоке «Ваш товар» слева и загрузите его." });
        return;
      }

      const response = await fetch("/api/generate-slide", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        signal: slideAbort.signal,
        body: JSON.stringify({
          sessionId,
          productName: productName,
          productPhotoUrl: productPhoto,
          referenceImageUrl: firstSlide.imageUrl,
          environmentImageUrl: useEnvironment ? firstSlide.imageUrl : null,
          userPrompt: slidePrompt.trim() || "",
          scenario: selectedScenario || null,
          aspectRatio: slideAspectRatio,
        }),
      });

      const data = await response.json();

      if (!data.success) {
        if (typeof data.generationUsed === "number" || typeof data.generationRemaining === "number") {
          applyFlowQuota(data);
        }
        setGenerationError({
          show: true,
          message:
            data.error ||
            "Ошибка произошла на нашей стороне. Извиняемся, пожалуйста, попробуйте еще раз чуть позже.",
        });
        return;
      }
      if (typeof data.generationUsed === "number" || typeof data.generationRemaining === "number") {
        applyFlowQuota(data);
      }

      const newUrl = typeof data.imageUrl === "string" ? data.imageUrl : "";
      if (!newUrl) {
        setGenerationError({
          show: true,
          message: "Сервер не вернул URL изображения. Попробуйте ещё раз.",
        });
        return;
      }
      setSlides((prev) =>
        prev.map((s) => {
          if (s.id !== activeSlideId) return s;
          const existingVariants = s.variants || [];
          const newVariants = existingVariants.includes(newUrl)
            ? existingVariants
            : [...existingVariants, newUrl];
          return {
            ...s,
            variants: newVariants,
            imageUrl: newUrl,
            prompt: slidePrompt.trim(),
            scenario: selectedScenario,
            aspectRatio: slideAspectRatio,
            variantAspects: {
              ...(s.variantAspects || {}),
              // кадры, созданные раньше, сохраняют прежний формат
              ...Object.fromEntries(existingVariants.filter((u) => !(s.variantAspects || {})[u]).map((u) => [u, s.aspectRatio])),
              [newUrl]: slideAspectRatio,
            },
          };
        })
      );

      setSlidePrompt("");
      setSelectedScenario(null);
    } catch (error: unknown) {
      const aborted = error instanceof DOMException && error.name === "AbortError";
      setGenerationError({
        show: true,
        message: aborted
          ? "Время ожидания истекло (генерация заняла более 8 минут). Попробуйте ещё раз."
          : "Ошибка произошла на нашей стороне. Извиняемся, пожалуйста, попробуйте еще раз чуть позже.",
      });
    } finally {
      clearTimeout(slideFetchTimeout);
      setIsGeneratingSlide(false);
    }
  };

  // Поллинг статуса видео-задач в режиме серии
  useEffect(() => {
    const pending = slides.filter((s) => s.pendingVideoTaskId);
    if (pending.length === 0) return;

    const timers: { intervalId: ReturnType<typeof setInterval> }[] = [];

    for (const slide of pending) {
      const taskId = slide.pendingVideoTaskId!;
      if (processedVideoTaskIdsRef.current.has(taskId)) continue;

      const slideId = slide.id;
      const intervalId = setInterval(async () => {
        if (processedVideoTaskIdsRef.current.has(taskId)) {
          clearInterval(intervalId);
          return;
        }
        try {
          const headers = await buildAuthHeaders();
          const res = await fetch(`/api/video-status/${taskId}`, { headers });
          const data = await res.json();

          if (data.status === "success" && data.videoUrl) {
            clearInterval(intervalId);
            if (processedVideoTaskIdsRef.current.has(taskId)) return;
            processedVideoTaskIdsRef.current.add(taskId);

            if (typeof data.credits_remaining === "number") {
              applyFlowQuota(data);
            }

            setSlides((prev) =>
              prev.map((s) => {
                if (s.id !== slideId) return s;
                const newVideo = data.videoUrl as string;
                const prevVideos = s.videoVariants || [];
                const merged = prevVideos.includes(newVideo)
                  ? prevVideos
                  : [newVideo, ...prevVideos];
                return {
                  ...s,
                  videoUrl: newVideo,
                  videoVariants: merged,
                  pendingVideoTaskId: undefined,
                  pendingVideoStartedAt: undefined,
                  pendingVideoError: undefined,
                };
              })
            );
            showToast({
              type: "success",
              title: "Видео готово",
              message: "Можно посмотреть, скачать или продолжить работу.",
            });
          } else if (data.status === "failed") {
            clearInterval(intervalId);
            processedVideoTaskIdsRef.current.add(taskId);
            if (typeof data.credits_remaining === "number") applyFlowQuota(data);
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
              title: "Ошибка видео",
              message: data.error || "Не удалось оживить карточку.",
            });
          }
        } catch (e) {
          console.warn("[flow-visual] video polling error:", e);
        }
      }, 7000);

      timers.push({ intervalId });
    }

    return () => timers.forEach(({ intervalId }) => clearInterval(intervalId));
  }, [slides.map((s) => s.pendingVideoTaskId).join("|"), showToast]);


  // Узкие экраны: на телефоне карточки и настройки рядом не помещаются, честно говорим об этом
  if (vp.w < 900) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center px-8 text-center" style={{ backgroundColor: "var(--hub-canvas)", fontFamily: "Inter, system-ui, sans-serif" }}>
        <KartoLogoMark size={52} />
        <h1 className="mt-8 text-[32px] font-semibold leading-tight tracking-[-0.04em] text-[var(--hub-text)]">Визуал удобнее на компьютере</h1>
        <p className="mt-4 max-w-[420px] text-[17px] leading-relaxed text-[var(--hub-text-muted)]">Здесь рядом лежат карточки, настройки и серия фото, на узком экране они не помещаются. Откройте KARTO на компьютере или на планшете в горизонтальном положении. Ваш прогресс сохранён.</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button type="button" onClick={() => router.push("/studio/description")} className="h-12 rounded-full border border-[var(--hub-border-strong)] px-6 text-[15px] font-semibold text-[var(--hub-text)] outline-none hover:border-[#070907]">
            К описанию
          </button>
          <button type="button" onClick={() => router.push("/")} className="h-12 rounded-full bg-[var(--hub-lime)] px-6 text-[15px] font-semibold text-[var(--hub-on-lime)] outline-none hover:bg-[var(--hub-lime-edge)]">
            На главную
          </button>
        </div>
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-transparent relative" 
      style={{ fontFamily: "Inter, system-ui, sans-serif" }}
      suppressHydrationWarning
    >
      {/* Основной контент - скрываем в режиме серии */}
      {!isSeriesMode && (
        <>
      {/* Фон: спокойный светлый, как на остальных этапах */}
      <div className="fixed inset-0 pointer-events-none z-0" style={{ backgroundColor: "var(--hub-canvas)" }}
        suppressHydrationWarning
      />
      
      <header className="fixed left-0 top-0 z-40 flex items-center gap-4 px-6 pt-4 sm:px-8">
        <button type="button" onClick={() => router.push("/")} aria-label="На главную KARTO" title="На главную KARTO" className="shrink-0 outline-none transition-opacity hover:opacity-80">
          <KartoLogoMark size={44} />
        </button>
        <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.04em] text-[var(--hub-text)] sm:text-[26px] sm:leading-8" style={{ fontFamily: "var(--font-sans), Inter, sans-serif" }}>Визуал</h1>
        <BackToWorkshop />
      </header>

      <StageMenu
        currentStage="visual"
        position="right"
        visualQuota={visualQuota}
        creditsRemaining={flowCreditsDisplay}
        isDemo={demoSession.isDemo}
      />
      
      {/* Сообщение об ошибке генерации */}
      <AnimatePresence>
        {generationError.show && (
          <motion.div
            initial={{ opacity: 0, y: -16 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -16 }}
            className="fixed right-6 top-20 z-50 w-[min(420px,calc(100vw-48px))]"
            role="alert"
          >
            <div className="rounded-[22px] border border-[var(--hub-border-strong)] bg-white p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.4)]">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--hub-text)]">Не получилось создать карточки</p>
                  <p className="mt-1.5 text-[14px] leading-snug text-[var(--hub-text-muted)]">
                    {generationError.message || "Что-то пошло не так. Попробуйте ещё раз."}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setGenerationError({ show: false })}
                  className="shrink-0 rounded-full p-1 text-[var(--hub-text-subtle)] outline-none transition-colors hover:text-[var(--hub-text)]"
                  aria-label="Закрыть"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>
              <div className="mt-4 flex gap-2">
                {generationError.canRetry ? (
                  <button
                    type="button"
                    onClick={() => {
                      setGenerationError({ show: false });
                      handleGenerate({ forceRetry: true });
                    }}
                    className="h-11 flex-1 rounded-full bg-[var(--hub-lime)] px-5 text-[15px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)]"
                  >
                    Повторить
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setGenerationError({ show: false })}
                  className="h-11 flex-1 rounded-full border border-[var(--hub-border-strong)] px-5 text-[15px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                >
                  Понятно
                </button>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Левая панель - висящая в воздухе, создает скролл */}
      <motion.div
        initial={{ x: -400, opacity: 0 }}
        animate={{ x: 0, opacity: 1 }}
        transition={{ type: "spring", damping: 25, stiffness: 200 }}
        data-flow-left-panel className="fixed left-6 top-[84px] bottom-5 z-10 flex flex-col gap-4 overflow-y-auto pr-1 [scrollbar-width:thin]" style={{ width: FLOW_PANEL_W }}
      >
      
        {/* Блок: Ваш товар */}
        <div className="rounded-[22px] border border-[var(--hub-border-card)] p-5 relative">
          <h2 className="mb-4 text-[19px] font-semibold tracking-[-0.03em] text-[var(--hub-text)]" style={{ fontFamily: "Inter, sans-serif" }}>Ваш товар</h2>

          <div className="flex items-start gap-4">
            <ProductPhotoSquare url={photoUrl} name={productName} size={116} onReplace={() => photoInputRef.current?.click()} />
            <div className="min-w-0 flex-1">
              <label htmlFor="flow-product-name" className="mb-1.5 block text-[12.5px] font-medium text-[var(--hub-text-subtle)]">
                Название
              </label>
              <textarea
                id="flow-product-name"
                value={productName}
                rows={3}
                maxLength={160}
                onChange={(e) => setProductName(e.target.value)}
                onBlur={commitProductName}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    (e.target as HTMLTextAreaElement).blur();
                  }
                }}
                placeholder="Название товара"
                className="w-full resize-none rounded-[14px] border border-[var(--hub-border-strong)] bg-white px-3.5 py-2.5 text-[15px] font-semibold leading-snug text-black outline-none transition-colors placeholder:font-normal placeholder:text-gray-400 focus:border-[#070907]"
              />
            </div>
          </div>
          <input
            ref={photoInputRef}
            type="file"
            accept="image/*"
            className="hidden"
            onChange={(e) => {
              const file = e.target.files?.[0];
              e.target.value = "";
              if (file) void handlePhotoFile(file);
            }}
          />

          {isCheckingProduct ? (
            <p className="mt-3 flex items-center gap-2 text-[13px] text-[var(--hub-text-muted)]">
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
              Сверяем фото и название…
            </p>
          ) : null}
          {productMismatchError.show ? (
            <div className="mt-3 rounded-[16px] border border-[#070907]/25 bg-black/[0.03] p-3.5">
              <p className="text-[13.5px] font-semibold text-[var(--hub-text)]">Фото и название не совпадают</p>
              <p className="mt-1 text-[13px] leading-snug text-[var(--hub-text-muted)]">
                На фото похоже на «{productMismatchError.recognizedProduct || "другой товар"}», а в названии «{productMismatchError.currentProduct}». Карточки будут собраны по названию, поэтому лучше привести их в соответствие.
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {productMismatchError.recognizedProduct ? (
                  <button
                    type="button"
                    onClick={() => {
                      setProductName(productMismatchError.recognizedProduct || productName);
                      setProductMismatchError({ show: false });
                      setTimeout(commitProductName, 0);
                    }}
                    className="h-9 rounded-full bg-[var(--hub-lime)] px-4 text-[13px] font-semibold text-[var(--hub-on-lime)] outline-none transition-opacity hover:opacity-85"
                  >
                    Назвать так, как на фото
                  </button>
                ) : null}
                <button
                  type="button"
                  onClick={() => setProductMismatchError({ show: false })}
                  className="h-9 rounded-full border border-[var(--hub-border-strong)] px-4 text-[13px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                >
                  Оставить как есть
                </button>
              </div>
            </div>
          ) : null}
        </div>

        {/* Блок: Настройки генерации */}
        <div className="rounded-[22px] border border-[var(--hub-border-card)] p-5 flex flex-col relative">
          <h2 className="mb-4 text-[19px] font-semibold tracking-[-0.03em] text-[var(--hub-text)]" style={{ fontFamily: "Inter, sans-serif" }}>Настройки генерации</h2>
            
            {/* Пожелания к стилю */}
            <div className="mb-6">
              <p className="text-xs text-gray-500 mb-2">Опишите желаемый стиль и атмосферу для карточки</p>
              <textarea
                value={customPrompt}
                onChange={(e) => setCustomPrompt(e.target.value)}
                placeholder="Например: минималистичный стиль, светлый фон, акцент на товаре..."
                rows={4}
                className="w-full px-4 py-4 bg-white border border-[var(--hub-border-strong)] rounded-[14px] text-sm text-black placeholder:text-gray-400 resize-none focus:outline-none focus:border-[#070907] transition-all"
              />
            </div>

            {/* Текст на карточке */}
            <div className="mb-6">
              <div className="flex items-center justify-between mb-3">
                <div>
                  <p className="text-[15px] font-semibold text-black">Текст на карточке</p>
                  <p className="mt-0.5 text-xs text-gray-500">Заголовок и короткие преимущества прямо на картинке</p>
                </div>
                <button
                  type="button"
                  role="switch"
                  aria-checked={addText}
                  aria-label="Добавить текст на карточку"
                  onClick={() => setAddText(!addText)}
                  className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors duration-200 ${
                    addText ? "bg-[#070907]" : "bg-gray-300"
                  }`}
                >
                  <span
                    className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                      addText ? "translate-x-5" : "translate-x-0.5"
                    }`}
                  />
                </button>
              </div>

              <AnimatePresence>
                {addText && (
                  <motion.div
                    initial={{ height: 0, opacity: 0 }}
                    animate={{ height: "auto", opacity: 1 }}
                    exit={{ height: 0, opacity: 0 }}
                    className="overflow-hidden space-y-4"
                  >
                    <button
                      type="button"
                      onClick={suggestCardText}
                      disabled={suggestingText || !productName.trim()}
                      className="flex h-10 w-full items-center justify-center gap-2 rounded-full border border-[var(--hub-border-strong)] text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907] disabled:opacity-60"
                    >
                      {suggestingText ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                      {suggestingText ? "Подбираем текст…" : "Подобрать по описанию товара"}
                    </button>

                    {/* Заголовок */}
                    <div>
                      <div className="mb-2 flex items-baseline justify-between">
                        <p className="text-xs text-gray-500">Заголовок. Короткий читается лучше</p>
                        <span className="text-xs tabular-nums text-gray-400">{title.length}/40</span>
                      </div>
                      <input
                        type="text"
                        value={title}
                        maxLength={40}
                        onChange={(e) => {
                          titleTouchedRef.current = true;
                          setTitle(e.target.value);
                        }}
                        placeholder={productName || "Заголовок"}
                        className="w-full px-4 py-3 bg-white border border-[var(--hub-border-strong)] rounded-[14px] text-sm font-bold text-black placeholder:text-gray-400 focus:outline-none focus:border-[#070907] transition-all"
                      />
                    </div>

                    {/* Буллиты */}
                    <div>
                      <p className="mb-2 text-xs text-gray-500">Ключевые преимущества: 2–4 слова, до четырёх штук</p>
                      <div className="space-y-2">
                        {bullets.map((bullet, index) => (
                          <div key={index} className="flex items-center gap-2">
                            <input
                              type="text"
                              value={bullet}
                              maxLength={40}
                              onChange={(e) => updateBullet(index, e.target.value)}
                              placeholder={`Преимущество ${index + 1}`}
                              className="flex-1 px-4 py-3 bg-white border border-[var(--hub-border-strong)] rounded-[14px] text-sm text-black placeholder:text-gray-400 focus:outline-none focus:border-[#070907] transition-all"
                            />
                            {bullets.length > 1 && (
                              <button
                                type="button"
                                onClick={() => removeBullet(index)}
                                className="p-2 text-gray-400 hover:text-gray-600 transition-colors"
                              >
                                <X className="w-4 h-4" />
                              </button>
                            )}
                          </div>
                        ))}
                        {bullets.length < 4 ? (
                        <button
                          type="button"
                          onClick={addBullet}
                          className="w-full flex items-center justify-center gap-2 px-4 py-2 border-2 border-dashed border-gray-300 rounded-xl text-sm text-gray-500 hover:border-[#070907] hover:text-[#070907] transition-colors"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Добавить преимущество</span>
                        </button>
                        ) : null}
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {flowBrandHasReadyProfile && (
              <div ref={flowBrandMenuRef} className="mb-6">
                <div className="flex items-center justify-between gap-3 mb-3">
                  <div className="min-w-0 flex-1">
                    <p className="text-xs text-gray-500 mb-1">
                      Учитывать данные бренда из профиля
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        if (!flowBrandMaster) {
                          setFlowBrandMaster(true);
                          setFlowBrandPanelOpen(true);
                        } else {
                          setFlowBrandPanelOpen((o) => !o);
                        }
                      }}
                      title="Открыть список полей бренда (когда включено)"
                      className="flex max-w-full items-center gap-2 text-left"
                    >
                      <span className="text-sm font-black text-black">Применить бренд</span>
                      <motion.span
                        transition={{ type: "spring", stiffness: 440, damping: 30 }}
                        animate={{ rotate: flowBrandPanelOpen ? 180 : 0 }}
                        className="inline-flex shrink-0"
                      >
                        <ChevronDown className="h-4 w-4 text-gray-600" />
                      </motion.span>
                    </button>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={flowBrandMaster}
                    aria-label={
                      flowBrandMaster
                        ? "Выключить учёт бренда в промпте"
                        : "Включить учёт бренда в промпте"
                    }
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors duration-200 ${
                      flowBrandMaster ? "bg-[#070907]" : "bg-gray-300"
                    }`}
                    onClick={() => {
                      setFlowBrandMaster((m) => {
                        const next = !m;
                        if (!next) setFlowBrandPanelOpen(false);
                        else setFlowBrandPanelOpen(true);
                        return next;
                      });
                    }}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow-sm transition-transform duration-200 ${
                        flowBrandMaster ? "translate-x-5" : "translate-x-0.5"
                      }`}
                    />
                  </button>
                </div>

                <AnimatePresence>
                  {flowBrandMaster && flowBrandPanelOpen ? (
                    <motion.div
                      key="flow-brand-context-panel"
                      initial={{ height: 0, opacity: 0 }}
                      animate={{ height: "auto", opacity: 1 }}
                      exit={{ height: 0, opacity: 0 }}
                      className="overflow-hidden"
                    >
                      <div className="mt-2.5 w-full rounded-[1.25rem] border border-[#070907]/12 bg-[#FDFCF9]/98 p-3.5 shadow-[0_12px_40px_-28px_rgba(7,9,7,0.45)] backdrop-blur-lg ring-1 ring-white/60">
                        <p className="border-b border-[#070907]/8 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-neutral-400 md:text-[11px]">
                          УЧИТЫВАТЬ
                        </p>
                        <div className="mt-2.5 grid max-h-[min(52vh,300px)] grid-cols-2 gap-x-5 gap-y-1 overflow-y-auto overscroll-contain pr-0.5 [-webkit-overflow-scrolling:touch]">
                          {FREE_BRAND_CONTEXT_ROWS.map((item) => (
                            <IosToggleRow
                              key={item.key}
                              label={item.label}
                              checked={flowBrandToggles[item.key]}
                              onChange={(next) =>
                                setFlowBrandToggles((prev) => ({ ...prev, [item.key]: next }))
                              }
                            />
                          ))}
                        </div>
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>
              </div>
            )}
            {user?.id && !flowBrandHasReadyProfile && (
              <p className="mb-6 text-[10px] leading-snug text-neutral-400 md:text-[11px]">
                Завершите настройку бренда в профиле — тогда здесь можно будет подставлять название, нишу, описание и стиль в промпт.
              </p>
            )}
          
            {/* Формат карточки */}
            <div>
              <p className="mb-2 text-sm font-semibold text-black">Формат карточки</p>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Формат карточки">
                {(["3:4", "1:1"] as const).map((ratio) => (
                  <button
                    key={ratio}
                    type="button"
                    role="radio"
                    aria-checked={aspectRatio === ratio}
                    onClick={() => setAspectRatio(ratio)}
                    className={`h-11 rounded-full border text-[15px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/50 ${
                      aspectRatio === ratio ? "border-[#070907] bg-black/[0.04]" : "border-[var(--hub-border-card)] text-[var(--hub-text-muted)] hover:border-[#070907]/60"
                    }`}
                  >
                    {ratio === "3:4" ? "3:4 вертикально" : "1:1 квадрат"}
                  </button>
                ))}
              </div>
            </div>
        </div>
        
        {/* Кнопка Сгенерировать - отдельно */}
        <motion.button
          whileHover={{ scale: 1.02 }}
          whileTap={{ scale: 0.98 }}
          onClick={() => handleGenerate()}
          disabled={isGenerating || batchPolling || visualQuota.remaining <= 0}
          className="sticky bottom-0 z-10 flex h-14 w-full shrink-0 items-center justify-center gap-2 overflow-hidden rounded-full bg-[var(--hub-lime)] shadow-[0_0_0_10px_var(--hub-canvas)] px-6 text-[17px] font-semibold tracking-[-0.01em] text-[var(--hub-on-lime)] transition-colors hover:bg-[var(--hub-lime-edge)] disabled:cursor-not-allowed disabled:opacity-40"
          style={{ willChange: 'transform' }}
        >
            {isGenerating ? (
              <>
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>Генерация...</span>
              </>
            ) : (
              <>
                <span>{filledCardCount > 0 ? "Перегенерировать" : "Сгенерировать"}</span>
              </>
            )}
          </motion.button>
          {visualQuota.remaining <= 0 && (
            <p className="mt-2 text-xs text-red-500 text-center">
              Кредиты {demoSession.isDemo ? "демо-потока" : "Потока"} исчерпаны ({flowCreditsDisplay}{" "}
              кред.).
              {demoSession.isDemo
                ? ` В полном Потоке — 1 250 кред. и видео.`
                : ""}
            </p>
          )}
          {flowDevSkipBatch && !isSeriesMode && (
            <button
              type="button"
              onClick={handleDevSkipToSeries}
              className="mt-3 w-full py-2.5 px-4 rounded-xl border border-dashed border-amber-400 bg-amber-50 text-amber-900 text-xs font-semibold hover:bg-amber-100 transition-colors"
            >
              Dev: пропустить 4 карточки → серия
            </button>
          )}
      </motion.div>
      
      {/* Правая часть: сетка карточек, кнопки действий в правом нижнем углу. Размер считается под экран и формат */}
      {(() => {
        const r = aspectRatio === "3:4" ? 0.75 : 1;
        const panelPx = Math.min(440, Math.max(340, vp.w * 0.3));
        const areaLeft = panelPx + 40;
        const availW = Math.max(300, vp.w - areaLeft - 48);
        const fullH = vp.h - 112;
        const BUTTONS_W = 380;
        // Если сетка в полный рост помещается рядом с кнопками, кнопки стоят в углу справа. Иначе забираем у сетки полоску высоты под них.
        const gridWFull = r * fullH + 16;
        const cornerFits = gridWFull + 24 + BUTTONS_W <= availW;
        const gridW = Math.floor(cornerFits ? gridWFull : Math.min(availW, r * (fullH - 64) + 16));
        const actionBase = "flex h-12 items-center justify-center gap-2 rounded-full px-6 text-[15px] font-semibold outline-none transition-colors";
        return (
          <>
            <div
              className="fixed bottom-0 right-0 top-[72px] z-0 flex items-center justify-center overflow-y-auto px-6 pb-5 pt-1"
              style={{ left: areaLeft - 0, paddingRight: cornerFits ? BUTTONS_W + 24 : 24, paddingBottom: cornerFits ? 20 : 76 }}
              suppressHydrationWarning
            >
              <div
                className="grid shrink-0 grid-cols-2 gap-4"
                style={{ width: cornerFits ? Math.min(gridW, availW - BUTTONS_W - 24) : gridW }}
                role={isSelectionMode ? "radiogroup" : undefined}
                aria-label={isSelectionMode ? "Выберите вариант карточки" : undefined}
                suppressHydrationWarning
              >
                {[0, 1, 2, 3].map((index) => {
                  const imageUrl = generatedCards[index];
                  if (typeof imageUrl === "string" && imageUrl.length > 0) {
                    return (
                      <ResultCard
                        key={index}
                        index={index}
                        imageUrl={imageUrl}
                        aspectRatio={aspectRatio}
                        onOpenModal={() => setSelectedCardForModal(imageUrl)}
                        isSelectionMode={isSelectionMode}
                        isSelected={selectedCardIndex === index}
                        dimmed={isSelectionMode && selectedCardIndex !== null && selectedCardIndex !== index}
                        onSelect={() => setSelectedCardIndex(index)}
                      />
                    );
                  }
                  if (isGenerating) {
                    return <LoadingDotsCard key={index} aspectRatio={aspectRatio} cardIndex={index} />;
                  }
                  return <CardSlot key={`slot-${index}`} index={index} aspectRatio={aspectRatio} />;
                })}
              </div>
            </div>

            {/* Действия: горизонтально, в правом нижнем углу */}
            <div className="fixed bottom-5 right-6 z-20 flex items-center justify-end gap-3">
              {isGenerating ? (
                <p className="text-[14px] text-[var(--hub-text-muted)]">Создаём четыре варианта…</p>
              ) : filledCardCount === 0 ? <p className="text-[14px] text-[var(--hub-text-muted)]">Нажмите «Сгенерировать» слева</p> : !isSelectionMode ? (
                <>
                  <button
                    type="button"
                    onClick={handleDownloadAll}
                    disabled={downloadingAll}
                    className={`${actionBase} border border-[var(--hub-border-strong)] text-[var(--hub-text)] hover:border-[#070907] disabled:opacity-60`}
                  >
                    {downloadingAll ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Download className="h-[18px] w-[18px]" />}
                    Скачать все
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsSelectionMode(true)}
                    className={`${actionBase} bg-[var(--hub-lime)] px-8 text-[16px] text-[var(--hub-on-lime)] hover:bg-[var(--hub-lime-edge)]`}
                  >
                    Выбрать карточку
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => {
                      setIsSelectionMode(false);
                      setSelectedCardIndex(null);
                    }}
                    className={`${actionBase} border border-[var(--hub-border-strong)] text-[var(--hub-text)] hover:border-[#070907]`}
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled={selectedCardIndex === null}
                    onClick={() => {
                      if (selectedCardIndex !== null) {
                        const picked = generatedCards[selectedCardIndex];
                        setOriginalCardImage(typeof picked === "string" ? picked : null);
                        setIsSelectionMode(false);
                        setIsEditMode(true);
                      }
                    }}
                    className={`${actionBase} bg-[var(--hub-lime)] px-7 text-[16px] text-[var(--hub-on-lime)] hover:bg-[var(--hub-lime-edge)] disabled:cursor-not-allowed disabled:opacity-40`}
                  >
                    {selectedCardIndex === null ? "Выберите карточку" : `Продолжить с вариантом ${selectedCardIndex + 1}`}
                  </button>
                </>
              )}
            </div>
          </>
        );
      })()}

      {/* Доработка выбранной карточки */}
      <AnimatePresence>
        {isEditMode && selectedCardIndex !== null && (() => {
          const cur = generatedCards[selectedCardIndex];
          const curUrl = typeof cur === "string" && cur.length > 0 ? cur : null;
          const r = aspectRatio === "3:4" ? 0.75 : 1;
          const cardW = Math.floor(Math.max(200, Math.min(vp.w - 480 - 40 - 48, (vp.h - 150) * r, 720)));
          const changed = Boolean(originalCardImage && curUrl && curUrl !== originalCardImage);
          const canStepForward = Boolean(originalCardImage && lastEditedImage && curUrl === originalCardImage);
          const QUICK: Array<[string, string]> = [["Светлее фон", "Сделай фон светлее"], ["Мягкая тень", "Добавь мягкую тень"], ["Убрать лишнее", "Убери лишние предметы"], ["Товар крупнее", "Сделай товар крупнее"], ["Другой фон", "Поменяй цвет фона"], ["Контрастнее", "Добавь больше контраста"]];
          return (
            <motion.div
              key="edit-overlay"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-[100] flex flex-col"
              style={{ backgroundColor: "var(--hub-canvas)" }}
            >
              <header className="flex items-center gap-4 px-6 pt-4 sm:px-8">
                <button type="button" onClick={closeEditMode} className="flex h-10 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-4 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]">
                  <ArrowRight className="h-4 w-4 rotate-180" />
                  К вариантам
                </button>
                <h1 className="text-[22px] font-semibold tracking-[-0.04em] text-[var(--hub-text)] sm:text-[26px]" style={{ fontFamily: "var(--font-sans), Inter, sans-serif" }}>
                  Вариант {selectedCardIndex + 1}
                </h1>
              </header>

              <div className="flex min-h-0 flex-1 flex-wrap items-center justify-center gap-10 overflow-y-auto px-6 pb-6 pt-2">
                <div className="relative shrink-0 overflow-hidden rounded-[22px] bg-black/[0.04]" style={{ width: cardW, aspectRatio: aspectRatio === "3:4" ? "3 / 4" : "1 / 1" }}>
                  {curUrl ? (
                    <FlowCardImage imageUrl={curUrl} previewMaxWidth={GALLERY_GRID_PROXY_MAX_WIDTH} alt="Выбранная карточка" className="absolute inset-0 h-full w-full object-contain" />
                  ) : (
                    <p className="flex h-full items-center justify-center text-[14px] text-[var(--hub-text-muted)]">Изображение не найдено</p>
                  )}
                  {isEditing ? (
                    <div className="absolute inset-0">
                      <FlowGeneratingCard aspectRatio={aspectRatio} cardIndex={selectedCardIndex} />
                    </div>
                  ) : null}
                </div>

                <div className="flex w-[min(480px,100%)] shrink-0 flex-col gap-4">
                  <div>
                    <h2 className="text-[40px] font-semibold leading-[1.05] tracking-[-0.045em] text-[var(--hub-text)]">Доработать карточку</h2>
                    <p className="mt-2 text-[16px] leading-snug text-[var(--hub-text-muted)]">Опишите, что изменить. Всё остальное останется как есть.</p>
                  </div>

                  <textarea
                    value={editRequest}
                    onChange={(e) => setEditRequest(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                        e.preventDefault();
                        void handleApplyEdit();
                      }
                    }}
                    rows={7}
                    placeholder="Например: сделай фон светлее и добавь мягкую тень"
                    className="w-full resize-none rounded-[20px] border border-[var(--hub-border-strong)] bg-white px-5 py-4 text-[17px] leading-snug text-black outline-none transition-colors placeholder:text-gray-400 focus:border-[#070907]"
                  />

                  <div className="flex flex-wrap gap-2">
                    {QUICK.map(([label, text]) => (
                      <button
                        key={label}
                        type="button"
                        onClick={() => setEditRequest(text)}
                        className="rounded-full border border-[var(--hub-border-card)] px-3 py-1 text-[12.5px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]"
                      >
                        {label}
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => void handleApplyEdit()}
                    disabled={isEditing || !editRequest.trim()}
                    className="flex h-12 w-full items-center justify-center gap-2 rounded-full border border-[var(--hub-border-strong)] text-[16px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907] disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    {isEditing ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
                    {isEditing ? "Меняем карточку…" : "Применить правку"}
                  </button>

                  {changed || canStepForward ? (
                    <div className="flex gap-2">
                      {changed ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (originalCardImage) {
                              setLastEditedImage(curUrl);
                              const next = normalizeVisualCardSlots([...generatedCards]);
                              next[selectedCardIndex] = originalCardImage;
                              setGeneratedCards(next);
                            }
                          }}
                          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--hub-border-strong)] text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Вернуть как было
                        </button>
                      ) : null}
                      {canStepForward ? (
                        <button
                          type="button"
                          onClick={() => {
                            if (lastEditedImage) {
                              const next = normalizeVisualCardSlots([...generatedCards]);
                              next[selectedCardIndex] = lastEditedImage;
                              setGeneratedCards(next);
                            }
                          }}
                          className="flex h-11 flex-1 items-center justify-center gap-2 rounded-full border border-[var(--hub-border-strong)] text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                        >
                          <ArrowRight className="h-4 w-4" />
                          Вернуть правку
                        </button>
                      ) : null}
                    </div>
                  ) : null}

                  <div className="mt-1 border-t border-[var(--hub-border-card)] pt-4">
                    <button
                      type="button"
                      onClick={goToSeriesFromEdit}
                      disabled={isEditing || !curUrl}
                      className="flex h-14 w-full items-center justify-center gap-2 rounded-full bg-[var(--hub-lime)] text-[17px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)] disabled:cursor-not-allowed disabled:opacity-40"
                    >
                      {changed ? "Продолжить с этой версией" : "Продолжить без изменений"}
                      <ArrowRight className="h-5 w-5" />
                    </button>
                    <p className="mt-2 text-center text-[13px] text-[var(--hub-text-subtle)]">Дальше создадим серию: дополнительные кадры и видео.</p>
                  </div>
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Модальное окно для просмотра карточки */}
      <CardModal
        imageUrl={selectedCardForModal || ""}
        isOpen={!!selectedCardForModal}
        onClose={() => setSelectedCardForModal(null)}
      />
        </>
      )}
      
      {/* Серия карточек: дополнительные кадры и видео */}
      <AnimatePresence>
        {isSeriesMode && (() => {
          const SERIES_RAIL_W = 168;
          const SERIES_COMPOSER_H = Math.max(190, composerH + 8);
          const activeSlide = slides.find((s) => s.id === activeSlideId) ?? null;
          const ratioOf = (a: string) => (a === "3:4" ? 0.75 : a === "4:3" ? 4 / 3 : a === "9:16" ? 9 / 16 : 1);
          const cssRatio = (a: string) => (a === "3:4" ? "3 / 4" : a === "4:3" ? "4 / 3" : a === "9:16" ? "9 / 16" : "1 / 1");

          // Все кадры активного слайда: выбранный вариант первым
          const allVariants = activeSlide
            ? activeSlide.variants && activeSlide.variants.length > 0
              ? Array.from(new Set(activeSlide.variants))
              : activeSlide.imageUrl
                ? [activeSlide.imageUrl]
                : []
            : [];
          const sortedVariants =
            activeSlide?.imageUrl && allVariants.includes(activeSlide.imageUrl)
              ? [activeSlide.imageUrl, ...allVariants.filter((v) => v !== activeSlide.imageUrl)]
              : allVariants;
          const videos = activeSlide ? getFlowSlideVideosNewestFirst(activeSlide) : [];
          const itemCount =
            sortedVariants.length + videos.length + (activeSlide?.pendingVideoTaskId ? 1 : 0) + (isGeneratingSlide ? 1 : 0) || 1;

          // Размер кадров подбираем под экран и под формат каждого кадра: всё помещается, лишнее листается вниз
          type Asp = "3:4" | "4:3" | "9:16" | "1:1";
          const slideAsp: Asp = activeSlide?.aspectRatio ?? "3:4";
          const aspectOfVariant = (url: string): Asp => activeSlide?.variantAspects?.[url] ?? slideAsp;
          const ratios: number[] = [
            ...(activeSlide?.pendingVideoTaskId ? [ratioOf(slideAsp)] : []),
            ...videos.map(() => ratioOf(slideAsp)),
            ...sortedVariants.map((u) => ratioOf(aspectOfVariant(u))),
            ...(isGeneratingSlide ? [ratioOf(slideAspectRatio)] : []),
          ];
          if (ratios.length === 0) ratios.push(ratioOf(slideAsp));
          const availW = Math.max(320, vp.w - SERIES_RAIL_W - 24 - 48 - 24);
          const availH = Math.max(260, vp.h - 72 - SERIES_COMPOSER_H - 24);
          let cardH: number;
          if (ratios.length <= 3) {
            const sum = ratios.reduce((x, y) => x + y, 0);
            cardH = Math.min(availH, (availW - (ratios.length - 1) * 16) / sum, 760);
          } else {
            cardH = Math.min(availH, 460);
          }
          cardH = Math.floor(Math.max(160, cardH));
          const widthFor = (asp: string) => Math.floor(cardH * ratioOf(asp));
          const styleFor = (asp: string) => ({ width: widthFor(asp), aspectRatio: cssRatio(asp) }) as const;

          const downloadOne = async (url: string, type: "image" | "video") => {
            if (slideDownloadBusy) return;
            setSlideDownloadBusy(url);
            try {
              await triggerDownloadFromRemoteUrl({
                url,
                mediaType: type,
                filenameBase: `karto-${type === "video" ? "video" : "slide"}-${Date.now()}`,
              });
              showToast({ type: "success", message: type === "video" ? "Видео сохранено" : "Кадр сохранён", durationMs: 2200 });
            } catch (error) {
              showToast({ type: "error", message: error instanceof Error ? error.message : "Не удалось скачать. Попробуйте ещё раз." });
            } finally {
              setSlideDownloadBusy(null);
            }
          };

          const SCENARIOS = [
            { id: "studio", name: "Студийный подиум", icon: Box },
            { id: "lifestyle", name: "Жилое пространство", icon: Home },
            { id: "macro", name: "Макро-деталь", icon: ZoomIn },
            { id: "with-person", name: "С человеком", icon: Hand },
          ];
          const FORMATS = ["9:16", "3:4", "1:1", "4:3"] as const;

          return (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              key="series-screen"
              className="fixed inset-0 z-50"
              style={{ backgroundColor: "var(--hub-canvas)" }}
              suppressHydrationWarning
            >
              {/* Ошибка генерации */}
              <AnimatePresence>
                {generationError.show && (
                  <motion.div
                    initial={{ opacity: 0, y: -16 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -16 }}
                    className="fixed right-6 top-20 z-[120] w-[min(420px,calc(100vw-48px))]"
                    role="alert"
                  >
                    <div className="rounded-[22px] border border-[var(--hub-border-strong)] bg-white p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.4)]">
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="text-[17px] font-semibold tracking-[-0.02em] text-[var(--hub-text)]">Не получилось создать кадр</p>
                          <p className="mt-1.5 text-[14px] leading-snug text-[var(--hub-text-muted)]">
                            {generationError.message || "Что-то пошло не так. Попробуйте ещё раз."}
                          </p>
                        </div>
                        <button type="button" onClick={() => setGenerationError({ show: false })} className="shrink-0 rounded-full p-1 text-[var(--hub-text-subtle)] hover:text-[var(--hub-text)]" aria-label="Закрыть">
                          <X className="h-5 w-5" />
                        </button>
                      </div>
                      <div className="mt-4 flex gap-2">
                        {generationError.canRetry ? (
                          <button
                            type="button"
                            onClick={() => {
                              setGenerationError({ show: false });
                              void handleSeriesGenerate();
                            }}
                            className="h-11 flex-1 rounded-full bg-[var(--hub-lime)] px-5 text-[15px] font-semibold text-[var(--hub-on-lime)] hover:bg-[var(--hub-lime-edge)]"
                          >
                            Повторить
                          </button>
                        ) : null}
                        <button type="button" onClick={() => setGenerationError({ show: false })} className="h-11 flex-1 rounded-full border border-[var(--hub-border-strong)] px-5 text-[15px] font-semibold text-[var(--hub-text)] hover:border-[#070907]">
                          Понятно
                        </button>
                      </div>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Шапка */}
              <header className="fixed left-0 top-0 z-40 flex items-center gap-4 px-6 pt-4 sm:px-8">
                <button type="button" onClick={() => router.push("/")} aria-label="На главную KARTO" title="На главную KARTO" className="shrink-0 outline-none transition-opacity hover:opacity-80">
                  <KartoLogoMark size={44} />
                </button>
                <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.04em] text-[var(--hub-text)] sm:text-[26px] sm:leading-8" style={{ fontFamily: "var(--font-sans), Inter, sans-serif" }}>
                  Серия карточек
                </h1>
                <BackToWorkshop />
                <div className="relative">
                  <button
                    type="button"
                    onClick={() => setIsHelpOpen((p) => !p)}
                    aria-expanded={isHelpOpen}
                    className="flex h-9 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-4 text-[14px] font-medium text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
                  >
                    <span className="flex h-5 w-5 items-center justify-center rounded-full border border-[var(--hub-text-subtle)] text-[12px] font-semibold text-[var(--hub-text-muted)]">?</span>
                    Как это работает
                  </button>
                  <AnimatePresence>
                    {isHelpOpen && (
                      <motion.div
                        initial={{ opacity: 0, y: -6 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -6 }}
                        transition={{ duration: 0.18 }}
                        className="absolute left-0 top-full z-50 mt-2 w-[360px] rounded-[22px] border border-[var(--hub-border-strong)] bg-white p-5 shadow-[0_24px_60px_-20px_rgba(0,0,0,0.35)]"
                      >
                        <ul className="divide-y divide-[var(--hub-border-card)] text-[14px] leading-snug text-[var(--hub-text-muted)]">
                          {[
                            ["Главная", "это карточка, которую вы выбрали и доработали. К ней можно добавить дополнительные фото: так карточка товара выглядит полной."],
                            ["Новое фото", "добавьте фото кнопкой слева, опишите кадр, выберите сценарий и формат, нажмите стрелку. Появятся варианты: нажмите «Выбрать» на том, что останется в карточке."],
                            ["Использовать обстановку", "берёт фон и атмосферу из главной карточки, чтобы все фото были в одной стилистике."],
                            ["Видео", "переключите на «Видео», опишите движение на 3–10 секунд. На выбранном кадре есть кнопка «Сделать видео»."],
                            ["Готово", "скачайте нужные кадры и нажмите «Продолжить» в правом нижнем углу."],
                          ].map(([h, t]) => (
                            <li key={h} className="py-2.5 first:pt-0 last:pb-0">
                              <span className="font-semibold text-[var(--hub-text)]">{h}: </span>
                              {t}
                            </li>
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              </header>

              <StageMenu currentStage="visual" position="right" visualQuota={visualQuota} creditsRemaining={flowCreditsDisplay} isDemo={demoSession.isDemo} />

              {/* Лента слайдов: главная карточка и дополнительные фото */}
              <aside className="fixed bottom-5 left-6 top-[84px] z-10 flex flex-col" style={{ width: SERIES_RAIL_W }} aria-label="Фото карточки">
                <p className="mb-2 px-1.5 text-[13px] font-medium text-[var(--hub-text-subtle)]">Фото карточки: {slides.length}</p>
                <div className="flex min-h-0 flex-1 flex-col gap-4 overflow-y-auto p-1.5 [scrollbar-width:thin]">
                  {slides.map((slide) => {
                    const active = activeSlideId === slide.id;
                    const hasVideo = Boolean(slide.videoUrl) || (slide.videoVariants?.length ?? 0) > 0;
                    return (
                      <button
                        key={slide.id}
                        type="button"
                        onClick={() => setActiveSlideId(slide.id)}
                        aria-pressed={active}
                        className="group flex w-full shrink-0 flex-col gap-1.5 text-left outline-none"
                      >
                        <span
                          className={`relative block w-full overflow-hidden rounded-[14px] bg-black/[0.04] transition-shadow ${
                            active ? "shadow-[0_0_0_2px_#070907]" : "shadow-[0_0_0_1px_var(--hub-border-card)] group-hover:shadow-[0_0_0_1.5px_rgba(7,9,7,0.45)]"
                          }`}
                          style={{ aspectRatio: cssRatio(slide.aspectRatio) }}
                        >
                          {slide.imageUrl ? (
                            <GalleryProxiedImg remoteUrl={slide.imageUrl} previewMaxWidth={360} alt={`Фото ${slide.id}`} className="absolute inset-0 h-full w-full object-contain" />
                          ) : (
                            <span className="absolute inset-0 flex items-center justify-center text-[12.5px] text-[var(--hub-text-subtle)]">Пока пусто</span>
                          )}
                        </span>
                        <span className={`flex items-center gap-1.5 px-0.5 text-[13.5px] ${active ? "font-semibold text-[var(--hub-text)]" : "font-medium text-[var(--hub-text-muted)]"}`}>
                          {slide.id === 1 ? "Главная" : `Фото ${slide.id}`}
                          {hasVideo ? <Film className="h-3.5 w-3.5 text-[var(--hub-text-subtle)]" aria-label="Есть видео" /> : null}
                        </span>
                      </button>
                    );
                  })}
                  <button
                    type="button"
                    onClick={() => {
                      const newSlideId = slides.length + 1;
                      const newSlide: FlowSlide = {
                        id: newSlideId,
                        imageUrl: null,
                        variants: [],
                        videoUrl: null,
                        videoVariants: [],
                        prompt: "",
                        scenario: null,
                        aspectRatio: slideAspectRatio,
                      };
                      setSlides([...slides, newSlide]);
                      setActiveSlideId(newSlideId);
                      setSlidePrompt("");
                      setSelectedScenario(null);
                    }}
                    className="flex h-12 w-full shrink-0 items-center justify-center gap-2 rounded-full border border-dashed border-[var(--hub-border-strong)] text-[14px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)]"
                    aria-label="Добавить фото в карточку"
                  >
                    <Plus className="h-4 w-4" />
                    Добавить фото
                  </button>
                </div>
              </aside>

              {/* Кадры активного слайда */}
              <main
                className="fixed right-0 top-[72px] z-0 flex overflow-y-auto px-6 py-1"
                style={{ left: SERIES_RAIL_W + 24 + 24, bottom: SERIES_COMPOSER_H + 12 }}
              >
                {activeSlide ? (
                  <div className="m-auto flex flex-wrap items-center justify-center gap-4">
                    {activeSlide.pendingVideoTaskId && (
                      <div className="flex flex-col items-center justify-center gap-3 rounded-[18px] border border-dashed border-[var(--hub-border-strong)] p-6 text-center" style={styleFor(slideAsp)}>
                        <Loader2 className="h-9 w-9 animate-spin text-[#070907]" />
                        <p className="text-[15px] font-semibold text-[var(--hub-text)]">Создаём видео…</p>
                        <p className="text-[13px] text-[var(--hub-text-muted)]">Обычно 2–5 минут. Можно продолжать работу.</p>
                      </div>
                    )}

                    {videos.map((videoSrc) => (
                      <motion.div key={videoSrc} initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative overflow-hidden rounded-[18px] bg-[#0a0a0a]" style={styleFor(slideAsp)}>
                        <video
                          src={videoSrc}
                          poster={activeSlide.imageUrl && !activeSlide.imageUrl.startsWith("data:") ? activeSlide.imageUrl : undefined}
                          className="h-full w-full object-contain"
                          controls
                          playsInline
                          preload="metadata"
                        />
                        <span className="pointer-events-none absolute left-3 top-3 flex items-center gap-1.5 rounded-full bg-white/95 px-3 py-1 text-[12px] font-semibold text-[var(--hub-text)] shadow-md">
                          <Film className="h-3.5 w-3.5" />
                          Видео
                        </span>
                        <button
                          type="button"
                          onClick={() => void downloadOne(videoSrc, "video")}
                          disabled={slideDownloadBusy !== null}
                          className="absolute right-3 top-3 z-20 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md transition-transform hover:scale-105 disabled:opacity-60"
                          title="Скачать видео"
                          aria-label="Скачать видео"
                        >
                          {slideDownloadBusy === videoSrc ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Download className="h-[18px] w-[18px]" />}
                        </button>
                      </motion.div>
                    ))}

                    {sortedVariants.map((variantUrl, index) => {
                      const chosen = activeSlide.imageUrl === variantUrl;
                      const circle = "flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105 disabled:opacity-70";
                      return (
                        <motion.div
                          key={`${variantUrl}-${index}`}
                          initial={{ opacity: 0, y: 16 }}
                          animate={{ opacity: 1, y: 0 }}
                          className={`group relative cursor-pointer overflow-hidden rounded-[18px] bg-black/[0.04] transition-shadow ${
                            chosen ? "ring-[3px] ring-[#070907] ring-offset-2 ring-offset-[var(--hub-canvas)]" : "hover:shadow-[0_18px_40px_-20px_rgba(0,0,0,0.45)]"
                          }`}
                          style={styleFor(aspectOfVariant(variantUrl))}
                          onClick={() => setViewingImage(variantUrl)}
                        >
                          <GalleryProxiedImg remoteUrl={variantUrl} previewMaxWidth={GALLERY_GRID_PROXY_MAX_WIDTH} alt={`Вариант ${index + 1}`} className="absolute inset-0 h-full w-full object-contain" />

                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSlides(slides.map((s) => (s.id === activeSlideId ? { ...s, imageUrl: variantUrl, aspectRatio: s.variantAspects?.[variantUrl] ?? s.aspectRatio } : s)));
                            }}
                            className="absolute left-3 top-3 z-20 flex h-8 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[12.5px] font-semibold text-[var(--hub-text)] shadow-md outline-none transition-colors hover:bg-white"
                            aria-pressed={chosen}
                            title={chosen ? "Этот кадр стоит в карточке" : "Поставить этот кадр в карточку"}
                          >
                            {chosen ? <Check className="h-4 w-4" strokeWidth={3} /> : <span className="h-3.5 w-3.5 rounded-full border-2 border-[var(--hub-text-subtle)]" />}
                            {chosen ? "Выбрано" : "Выбрать"}
                          </button>

                          {slideMediaMode === "video" && flowVideoReferences.length < FLOW_VIDEO_REF_MAX && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                if (flowVideoReferences.includes(variantUrl)) {
                                  showToast({ type: "info", message: "Этот кадр уже в референсах" });
                                  return;
                                }
                                setFlowVideoReferences((prev) => [...prev, variantUrl].slice(0, FLOW_VIDEO_REF_MAX));
                                showToast({ type: "success", message: "Добавлено в референс для видео" });
                              }}
                              className="absolute right-3 top-3 z-20 flex h-8 items-center gap-1.5 rounded-full bg-white/95 px-3 text-[12.5px] font-semibold text-[var(--hub-text)] shadow-md hover:bg-white"
                              title="Добавить кадр в референсы для видео"
                            >
                              <Plus className="h-4 w-4" />
                              {flowVideoReferences.includes(variantUrl) ? "В референсах" : "В референс"}
                            </button>
                          )}

                          <div className="absolute inset-x-3 bottom-3 z-20 flex flex-wrap-reverse items-center justify-end gap-2">
                            {chosen ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleAnimateCard();
                                }}
                                disabled={Boolean(activeSlide.pendingVideoTaskId) || isAnimatingCard || (demoSession.isDemo && !flowDevBypass)}
                                className={widthFor(aspectOfVariant(variantUrl)) >= 300 ? "flex h-10 items-center gap-2 rounded-full bg-white/95 px-4 text-[13.5px] font-semibold text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-[1.03] disabled:cursor-not-allowed disabled:opacity-60" : circle}
                                title={demoSession.isDemo && !flowDevBypass ? "Видео доступно в полном Потоке (не в демо)" : "Оживить кадр: сделать короткое видео"}
                                aria-label="Сделать видео из кадра"
                              >
                                {activeSlide.pendingVideoTaskId || isAnimatingCard ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Play className="h-[18px] w-[18px]" />}
                                {widthFor(aspectOfVariant(variantUrl)) >= 300 ? "Сделать видео" : null}
                              </button>
                            ) : null}
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setViewingImage(variantUrl);
                              }}
                              className={circle}
                              title="Открыть крупно"
                              aria-label="Открыть крупно"
                            >
                              <Maximize2 className="h-[18px] w-[18px]" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void downloadOne(variantUrl, "image");
                              }}
                              disabled={slideDownloadBusy !== null}
                              className={circle}
                              title="Скачать"
                              aria-label="Скачать кадр"
                            >
                              {slideDownloadBusy === variantUrl ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Download className="h-[18px] w-[18px]" />}
                            </button>
                          </div>
                        </motion.div>
                      );
                    })}

                    {isGeneratingSlide && (
                      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} style={styleFor(slideAspectRatio)}>
                        <LoadingDotsCardSlide aspectRatio={slideAspectRatio} />
                      </motion.div>
                    )}

                    {sortedVariants.length === 0 && !isGeneratingSlide && !activeSlide.pendingVideoTaskId && videos.length === 0 && (
                      <div className="flex flex-col items-center justify-center gap-2 rounded-[18px] border border-dashed border-[var(--hub-border-strong)] p-6 text-center" style={styleFor(slideAsp)}>
                        <p className="text-[17px] font-semibold text-[var(--hub-text)]">{activeSlide.id === 1 ? "Главная" : `Фото ${activeSlide.id}`}: пока пусто</p>
                        <p className="max-w-[260px] text-[14px] leading-snug text-[var(--hub-text-muted)]">Опишите кадр внизу, выберите сценарий и нажмите стрелку.</p>
                      </div>
                    )}

                    {activeSlide.pendingVideoError && (
                      <div className="flex w-full items-center justify-center gap-3 rounded-[16px] border border-[var(--hub-border-strong)] px-4 py-3 text-[14px] text-[var(--hub-text)]">
                        {activeSlide.pendingVideoError}
                        <button
                          type="button"
                          className="font-semibold underline"
                          onClick={() => setSlides((prev) => prev.map((s) => (s.id === activeSlideId ? { ...s, pendingVideoError: undefined } : s)))}
                        >
                          Скрыть
                        </button>
                      </div>
                    )}
                  </div>
                ) : null}
              </main>

              {/* Итоговая кнопка: в правом нижнем углу */}
              <button
                type="button"
                onClick={() => router.push("/studio/price")}
                className="fixed bottom-5 right-6 z-30 flex h-12 w-[190px] items-center justify-center gap-2 rounded-full bg-[var(--hub-lime)] text-[16px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)]"
              >
                Продолжить
                <ArrowRight className="h-[18px] w-[18px]" />
              </button>

              {/* Панель создания кадров */}
              <div className="fixed bottom-5 z-20 flex justify-center" style={{ left: SERIES_RAIL_W + 24 + 24, right: 24 + 190 + 16 }}>
                <div ref={composerRef} className="w-full max-w-[1140px] rounded-[26px] border border-[var(--hub-border-strong)] p-4" style={{ backgroundColor: "var(--hub-canvas)" }}>
                  <div className="mb-3 flex flex-wrap items-center gap-3">
                    <FlowSeriesMediaToggle mode={slideMediaMode} onChange={setSlideMediaMode} />
                    {slideMediaMode === "photo" && (
                      <button
                        type="button"
                        role="switch"
                        aria-checked={useEnvironment}
                        onClick={() => setUseEnvironment(!useEnvironment)}
                        className="flex items-center gap-2 text-[13.5px] font-medium text-[var(--hub-text)] outline-none"
                        title="Взять фон и атмосферу из первой карточки"
                      >
                        <span className={`relative h-5 w-9 rounded-full transition-colors ${useEnvironment ? "bg-[#070907]" : "bg-black/20"}`}>
                          <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${useEnvironment ? "left-[18px] bg-white" : "left-0.5 bg-white"}`} />
                        </span>
                        Использовать обстановку
                      </button>
                    )}
                  </div>

                  <div className="flex items-start gap-3">
                    {slideMediaMode === "video" && flowVideoReferences.length > 0 && (
                      <div className="flex shrink-0 items-center gap-1.5 self-center">
                        {flowVideoReferences.map((refUrl, idx) => (
                          <FlowVideoReferenceThumb key={`${refUrl}-${idx}`} url={refUrl} index={idx} compact onRemove={() => setFlowVideoReferences((prev) => prev.filter((_, i) => i !== idx))} />
                        ))}
                      </div>
                    )}
                    <textarea
                      ref={promptRef}
                      value={slidePrompt}
                      onChange={(e) => setSlidePrompt(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) {
                          e.preventDefault();
                          if (slideMediaMode === "photo" && !isGeneratingSlide && activeSlideId !== null && visualQuota.remaining > 0) void handleSeriesGenerate();
                          if (slideMediaMode === "video" && !isAnimatingCard && activeSlideId !== null && slidePrompt.trim().length >= 3) void handleSeriesGenerate();
                        }
                      }}
                      placeholder={slideMediaMode === "video" ? "Опишите видео: например, человек берёт товар в руки" : "Опишите кадр: например, товар на кухонном столе у окна"}
                      rows={2}
                      className="max-h-[168px] min-h-[64px] min-w-0 flex-1 resize-none rounded-[16px] border border-[var(--hub-border-strong)] bg-white px-4 py-3 text-[16px] leading-snug text-black outline-none transition-[min-height,border-color] duration-200 placeholder:text-gray-400 focus:min-h-[96px] focus:border-[#070907]"
                    />
                    {slideMediaMode === "video" && (
                      <>
                        <div className="flex h-[64px] w-[170px] shrink-0 flex-col justify-center rounded-[16px] border border-[var(--hub-border-strong)] px-3.5">
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="text-[12px] font-medium text-[var(--hub-text-muted)]">Длительность</span>
                            <span className="text-[13px] font-semibold tabular-nums text-[var(--hub-text)]">{flowVideoDuration} сек</span>
                          </div>
                          <input
                            type="range"
                            min={3}
                            max={10}
                            step={1}
                            value={flowVideoDuration}
                            onChange={(e) => setFlowVideoDuration(Number(e.target.value))}
                            aria-label="Длительность видео"
                            className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-black/15 accent-[var(--hub-lime-edge)]"
                          />
                        </div>
                        <div className="flex h-[64px] w-[76px] shrink-0 flex-col items-center justify-center rounded-[16px] border border-[var(--hub-border-strong)]" title="Ориентировочная стоимость">
                          <span className="text-[11px] font-medium text-[var(--hub-text-muted)]">кредитов</span>
                          <span className="text-[16px] font-semibold tabular-nums text-[var(--hub-text)]">~{flowVideoTokenEstimate ?? "—"}</span>
                        </div>
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => void handleSeriesGenerate()}
                      disabled={
                        slideMediaMode === "photo"
                          ? isGeneratingSlide || activeSlideId === null || visualQuota.remaining <= 0
                          : isAnimatingCard || activeSlideId === null || Boolean(activeSlide?.pendingVideoTaskId)
                      }
                      className="flex h-[64px] w-[64px] shrink-0 items-center justify-center rounded-full bg-[var(--hub-lime)] text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)] disabled:cursor-not-allowed disabled:opacity-40"
                      aria-label={slideMediaMode === "video" ? "Создать видео" : "Создать кадр"}
                      title={slideMediaMode === "video" ? "Создать видео" : "Создать кадр"}
                    >
                      {(slideMediaMode === "photo" ? isGeneratingSlide : isAnimatingCard) ? (
                        <Loader2 className="h-6 w-6 animate-spin" />
                      ) : slideMediaMode === "video" ? (
                        <Video className="h-6 w-6" strokeWidth={2.2} />
                      ) : (
                        <ArrowRight className="h-6 w-6" strokeWidth={2.4} />
                      )}
                    </button>
                  </div>

                  {slideMediaMode === "video" && activeSlide ? (
                    <p className="mt-3 text-[13px] text-[var(--hub-text-muted)]">Формат видео совпадает с кадром: {activeSlide.aspectRatio}. Видео делается из выбранного кадра этого слайда.</p>
                  ) : null}

                  {slideMediaMode === "photo" && (
                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      {SCENARIOS.map((sc) => {
                        const Icon = sc.icon;
                        const on = selectedScenario === sc.id;
                        return (
                          <button
                            key={sc.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            onClick={() => setSelectedScenario(on ? null : sc.id)}
                            className={`flex h-9 items-center gap-1.5 rounded-full border px-3.5 text-[13.5px] font-semibold outline-none transition-colors ${
                              on ? "border-[#070907] bg-black/[0.04] text-[var(--hub-text)]" : "border-[var(--hub-border-card)] text-[var(--hub-text-muted)] hover:border-[#070907]/60"
                            }`}
                          >
                            <Icon className="h-4 w-4" />
                            {sc.name}
                          </button>
                        );
                      })}
                      <div className="ml-auto flex items-center gap-1.5" role="radiogroup" aria-label="Формат кадра">
                        {FORMATS.map((f) => (
                          <button
                            key={f}
                            type="button"
                            role="radio"
                            aria-checked={slideAspectRatio === f}
                            onClick={() => {
                              setSlideAspectRatio(f);
                              // пустой слайд сразу получает выбранный формат; у слайда с кадрами формат относится к следующей генерации
                              setSlides((prev) => prev.map((sl) => (sl.id === activeSlideId && !sl.imageUrl && sl.variants.length === 0 ? { ...sl, aspectRatio: f } : sl)));
                            }}
                            className={`h-9 rounded-full border px-3.5 text-[13.5px] font-semibold tabular-nums outline-none transition-colors ${
                              slideAspectRatio === f ? "border-[#070907] bg-black/[0.04] text-[var(--hub-text)]" : "border-[var(--hub-border-card)] text-[var(--hub-text-muted)] hover:border-[#070907]/60"
                            }`}
                          >
                            {f}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>

      {/* Просмотр кадра крупно: листать, скачать, закрыть */}
      <AnimatePresence>
        {viewingImage && (() => {
          const sl = slides.find((x) => x.id === activeSlideId);
          const list = sl ? Array.from(new Set([...(sl.variants || []), ...(sl.imageUrl ? [sl.imageUrl] : [])])) : [viewingImage];
          const idx = Math.max(0, list.indexOf(viewingImage));
          const go = (d: number) => {
            if (list.length < 2) return;
            setViewingImage(list[(idx + d + list.length) % list.length]);
          };
          const iconBtn = "flex h-11 w-11 items-center justify-center rounded-full bg-white text-[#070907] shadow-lg outline-none transition-transform hover:scale-105 disabled:opacity-70";
          return (
            <motion.div
              key="viewer"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setViewingImage(null)}
              className="fixed inset-0 z-[200] flex items-center justify-center bg-black/75 p-6 backdrop-blur-sm"
              role="dialog"
              aria-modal="true"
              aria-label="Просмотр кадра"
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.96 }}
                transition={{ duration: 0.2 }}
                onClick={(e) => e.stopPropagation()}
                className="relative flex max-h-full max-w-full items-center justify-center"
              >
                <FlowCardImage
                  imageUrl={viewingImage}
                  fullResolution
                  alt="Просмотр кадра"
                  className="block h-auto w-auto max-w-[min(92vw,1100px)] rounded-[18px] bg-black/20 object-contain"
                  style={{ maxHeight: "86vh" }}
                  loading="eager"
                  fetchPriority="high"
                />
                <div className="absolute right-3 top-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      void (async () => {
                        if (slideDownloadBusy) return;
                        setSlideDownloadBusy(viewingImage);
                        try {
                          await triggerDownloadFromRemoteUrl({ url: viewingImage, mediaType: "image", filenameBase: `karto-slide-${Date.now()}` });
                          showToast({ type: "success", message: "Кадр сохранён", durationMs: 2200 });
                        } catch (error) {
                          showToast({ type: "error", message: error instanceof Error ? error.message : "Не удалось скачать. Попробуйте ещё раз." });
                        } finally {
                          setSlideDownloadBusy(null);
                        }
                      })();
                    }}
                    disabled={slideDownloadBusy !== null}
                    className={iconBtn}
                    title="Скачать"
                    aria-label="Скачать"
                  >
                    {slideDownloadBusy === viewingImage ? <Loader2 className="h-5 w-5 animate-spin" /> : <Download className="h-5 w-5" />}
                  </button>
                  <button type="button" onClick={() => setViewingImage(null)} className={iconBtn} title="Закрыть (Esc)" aria-label="Закрыть">
                    <X className="h-5 w-5" />
                  </button>
                </div>
                {list.length > 1 ? (
                  <>
                    <button type="button" onClick={() => go(-1)} className={`${iconBtn} absolute left-3 top-1/2 -translate-y-1/2`} aria-label="Предыдущий кадр">
                      <ArrowRight className="h-5 w-5 rotate-180" />
                    </button>
                    <button type="button" onClick={() => go(1)} className={`${iconBtn} absolute right-3 top-1/2 -translate-y-1/2`} aria-label="Следующий кадр">
                      <ArrowRight className="h-5 w-5" />
                    </button>
                    <span className="absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-white/95 px-3 py-1 text-[13px] font-semibold text-[#070907] shadow-md">
                      {idx + 1} из {list.length}
                    </span>
                  </>
                ) : null}
              </motion.div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </div>
  );
}
