"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { useState, useEffect } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, ChevronLeft, ChevronRight, Copy, Download, Film, Image as ImageIcon, Loader2 } from "lucide-react";
import { useRouter } from "next/navigation";
import { triggerDownloadFromRemoteUrl } from "@/lib/client/media-download";
import type { PriceAnalysis } from "@/lib/services/price-analyzer";
import { formatForCopy } from "@/lib/utils/marketplace-formatter";
import { FlowProductDescription } from "@/components/studio/ProductDescriptionDisplay";
import { demoFlowCreditsLabelRu } from "@/lib/demo-flow";
import { resolveFlowPhoto, resolveFlowProductName } from "@/lib/flow/flow-photo-cache";
import { flowPriceCacheKey, flowVisualSlidesKey } from "@/lib/flow/flow-persistence-keys";
import { GalleryProxiedImg } from "@/components/media/gallery-proxied-img";
import { GALLERY_GRID_PROXY_MAX_WIDTH, GALLERY_REFERENCE_PROXY_MAX_WIDTH } from "@/lib/client/gallery-display-url";
import { useToast } from "@/components/ui/toast";
import { createBrowserClient } from "@/lib/supabase/client";
import { clearFlowSessionClient } from "@/lib/flow/clear-flow-session-client";
import { DemoFlowBadge } from "@/components/studio/DemoFlowBadge";
import { useDemoFlowSession } from "@/lib/hooks/use-demo-flow-session";
import { KartoLogoMark } from "@/components/ui/logo";

interface VisualSlide {
  id: number;
  imageUrl: string | null;
  variants: string[];
  videoUrl?: string | null;
  videoVariants?: string[];
  prompt: string;
  scenario: string | null;
  aspectRatio: "3:4" | "4:3" | "9:16" | "1:1";
}

type ResultMediaItem =
  | { kind: "image"; url: string; posterUrl: string; slideId: number }
  | { kind: "video"; url: string; posterUrl: string | null; slideId: number };

const MARKETS = {
  WB: { logo: "/logos/marketplace-wildberries-app.png", name: "Wildberries" },
  Ozon: { logo: "/logos/marketplace-ozon-app.png", name: "Ozon" },
  "Yandex Market": { logo: "/logos/marketplace-yandex-market-app.png", name: "Яндекс Маркет" },
} as const;

function slideVideosNewestFirst(slide: VisualSlide): string[] {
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

function buildResultMediaItems(slides: VisualSlide[]): ResultMediaItem[] {
  const items: ResultMediaItem[] = [];
  for (const slide of slides) {
    if (slide.imageUrl) items.push({ kind: "image", url: slide.imageUrl, posterUrl: slide.imageUrl, slideId: slide.id });
    for (const videoUrl of slideVideosNewestFirst(slide)) {
      items.push({ kind: "video", url: videoUrl, posterUrl: slide.imageUrl, slideId: slide.id });
    }
  }
  return items;
}

function mediaLabel(item: ResultMediaItem): string {
  if (item.kind === "video") return `Видео · ${item.slideId === 1 ? "главная" : `фото ${item.slideId}`}`;
  return item.slideId === 1 ? "Главная карточка" : `Фото ${item.slideId}`;
}

function normalizeVisualSlides(raw: unknown): VisualSlide[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === "object"))
    .map((item, index) => {
      const aspect = item.aspectRatio;
      const aspectRatio: VisualSlide["aspectRatio"] = aspect === "3:4" || aspect === "4:3" || aspect === "9:16" || aspect === "1:1" ? aspect : "3:4";
      return {
        id: typeof item.id === "number" ? item.id : index + 1,
        imageUrl: typeof item.imageUrl === "string" ? item.imageUrl : null,
        variants: Array.isArray(item.variants) ? item.variants.filter((v): v is string => typeof v === "string") : [],
        videoUrl: typeof item.videoUrl === "string" ? item.videoUrl : null,
        videoVariants: Array.isArray(item.videoVariants) ? item.videoVariants.filter((v): v is string => typeof v === "string") : [],
        prompt: typeof item.prompt === "string" ? item.prompt : "",
        scenario: typeof item.scenario === "string" ? item.scenario : null,
        aspectRatio,
      };
    })
    .filter((slide) => slide.imageUrl || slide.videoUrl || (slide.videoVariants?.length ?? 0) > 0);
}

function stripMarkdown(text: string): string {
  return (text || "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");
}

/** Краткая выжимка вердикта: первые предложения, не длиннее ~320 знаков. */
function shortVerdict(text: string, max = 320): string {
  const clean = stripMarkdown(text).replace(/\s+/g, " ").trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max);
  const lastDot = Math.max(cut.lastIndexOf(". "), cut.lastIndexOf("! "), cut.lastIndexOf("? "));
  return lastDot > 120 ? cut.slice(0, lastDot + 1) : `${cut.replace(/\s+\S*$/, "")}…`;
}

async function writeClipboard(text: string): Promise<void> {
  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.style.cssText = "position:fixed;left:-9999px;top:-9999px";
  document.body.appendChild(ta);
  ta.focus();
  ta.select();
  const ok = document.execCommand("copy");
  document.body.removeChild(ta);
  if (!ok) throw new Error("copy failed");
}

function SectionHead({ title, hint, action }: { title: string; hint?: string; action?: React.ReactNode }) {
  return (
    <div className="mb-5 flex items-end justify-between gap-4 border-b border-[var(--hub-border-card)] pb-3">
      <div className="flex items-baseline gap-3">
        <h2 className="text-[26px] font-semibold leading-none tracking-[-0.035em] text-[var(--hub-text)]">{title}</h2>
        {hint ? <span className="text-[14px] text-[var(--hub-text-muted)]">{hint}</span> : null}
      </div>
      {action}
    </div>
  );
}

const ghostBtn = "flex h-10 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-4 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907] disabled:opacity-60";

export default function ResultsPage() {
  const router = useRouter();
  const { showToast } = useToast();
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const [productName, setProductName] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [priceAnalysis, setPriceAnalysis] = useState<PriceAnalysis | null>(null);
  const [visualSlides, setVisualSlides] = useState<VisualSlide[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [downloadBusyKey, setDownloadBusyKey] = useState<string | null>(null);
  const [downloadingAll, setDownloadingAll] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [finishing, setFinishing] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const demoSession = useDemoFlowSession(sessionId);

  useEffect(() => {
    const navbar = document.querySelector("header");
    const footer = document.querySelector("footer");
    if (navbar) navbar.style.display = "none";
    if (footer) footer.style.display = "none";
    return () => {
      if (navbar) navbar.style.display = "";
      if (footer) footer.style.display = "";
    };
  }, []);

  // Загрузка всех данных
  useEffect(() => {
    const loadAllData = async () => {
      try {
        const savedSessionId = localStorage.getItem("karto_session_id");
        if (!savedSessionId) {
          router.push("/studio/workshop");
          return;
        }
        setSessionId(savedSessionId);

        const post = (url: string) =>
          fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ session_id: savedSessionId }) }).then((r) => r.json());

        // Понимание, описание и результаты грузим параллельно
        const [understandingData, descriptionData, resultsData] = await Promise.all([
          post("/api/supabase/get-understanding").catch(() => null),
          post("/api/supabase/get-description").catch(() => null),
          post("/api/supabase/get-results").catch(() => null),
        ]);

        if (understandingData?.success && understandingData.data) {
          setProductName(resolveFlowProductName(understandingData.data.product_name));
          setPhotoUrl(resolveFlowPhoto(savedSessionId, understandingData.data.photo_url));
        } else {
          setProductName(resolveFlowProductName(null));
          setPhotoUrl(resolveFlowPhoto(savedSessionId, null));
        }

        if (descriptionData?.success && descriptionData.data) {
          const row = descriptionData.data as { final_description?: string | null; generated_descriptions?: unknown };
          let text = (row.final_description || "").trim();
          if (!text && Array.isArray(row.generated_descriptions)) {
            for (const item of row.generated_descriptions) {
              if (item && typeof item === "object" && "description" in item) {
                const d = String((item as { description?: string }).description || "").trim();
                if (d) {
                  text = d;
                  break;
                }
              }
            }
          }
          setDescription(text);
        }

        let priceData: PriceAnalysis | null = null;
        let visualData: VisualSlide[] = [];

        if (resultsData?.success) {
          if (Array.isArray(resultsData.visual_slides)) visualData = normalizeVisualSlides(resultsData.visual_slides);
          if (visualData.length === 0 && Array.isArray(resultsData.visual_state?.generatedCards)) {
            visualData = resultsData.visual_state.generatedCards
              .filter((url: unknown): url is string => typeof url === "string" && url.length > 0)
              .map((url: string, index: number) => ({ id: index + 1, imageUrl: url, variants: [], prompt: "", scenario: null, aspectRatio: "3:4" as const }));
          }
          if (resultsData.price_analysis) priceData = resultsData.price_analysis as PriceAnalysis;
        }

        // Запасной вариант: локальный кэш
        if (visualData.length === 0) {
          try {
            const raw = localStorage.getItem(flowVisualSlidesKey(savedSessionId));
            if (raw) visualData = normalizeVisualSlides(JSON.parse(raw));
          } catch {
            /* ignore */
          }
        }
        if (!priceData) {
          try {
            const raw = localStorage.getItem(flowPriceCacheKey(savedSessionId)) || localStorage.getItem(`karto_price_analysis_${savedSessionId}`);
            if (raw) {
              const cached = JSON.parse(raw);
              if (cached?.analysis) priceData = cached.analysis as PriceAnalysis;
            }
          } catch {
            /* ignore */
          }
        }

        setVisualSlides(visualData);
        setActiveImageIndex(0);
        setPriceAnalysis(priceData);

        // Фиксируем итоги в базе: так их можно открыть позже из «Мастерской → Потоки»
        if (visualData.length > 0 || priceData) {
          fetch("/api/supabase/save-results", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session_id: savedSessionId, visual_slides: visualData.length > 0 ? visualData : null, price_analysis: priceData || null }),
          }).catch((error) => console.error("Ошибка сохранения результатов в БД:", error));
        }
      } catch (error) {
        console.error("Ошибка загрузки данных:", error);
      } finally {
        setIsLoading(false);
      }
    };

    loadAllData();
  }, [router]);

  const allMedia = buildResultMediaItems(visualSlides);
  const photoCount = allMedia.filter((m) => m.kind === "image").length;
  const videoCount = allMedia.length - photoCount;
  const activeMedia = allMedia[Math.min(activeImageIndex, Math.max(0, allMedia.length - 1))] || null;
  const hasPrice = Boolean(priceAnalysis?.recommendedPrice && priceAnalysis.recommendedPrice > 0);
  const rub = (n: number) => new Intl.NumberFormat("ru-RU").format(Math.round(n || 0));

  const go = (d: number) => {
    if (allMedia.length < 2) return;
    setActiveImageIndex((i) => (i + d + allMedia.length) % allMedia.length);
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA") return;
      if (e.key === "ArrowLeft") go(-1);
      if (e.key === "ArrowRight") go(1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [allMedia.length]);

  const downloadOne = async (item: ResultMediaItem, index: number) => {
    const key = `${item.url}::${index}`;
    if (downloadBusyKey) return;
    setDownloadBusyKey(key);
    try {
      await triggerDownloadFromRemoteUrl({
        url: item.url,
        mediaType: item.kind === "video" ? "video" : "image",
        filenameBase: item.kind === "video" ? `karto-video-${item.slideId}-${index + 1}` : `karto-photo-${item.slideId}`,
      });
      showToast({ type: "success", message: item.kind === "video" ? "Видео сохранено" : "Фото сохранено", durationMs: 2200 });
    } catch (error) {
      showToast({ type: "error", message: error instanceof Error ? error.message : "Не удалось скачать. Попробуйте ещё раз." });
    } finally {
      setDownloadBusyKey(null);
    }
  };

  const downloadAll = async () => {
    if (downloadingAll || allMedia.length === 0) return;
    setDownloadingAll(true);
    try {
      for (let i = 0; i < allMedia.length; i++) {
        const item = allMedia[i];
        await triggerDownloadFromRemoteUrl({
          url: item.url,
          mediaType: item.kind === "video" ? "video" : "image",
          filenameBase: item.kind === "video" ? `karto-video-${item.slideId}-${i + 1}` : `karto-photo-${item.slideId}`,
        });
        await new Promise((r) => setTimeout(r, 400));
      }
      showToast({ type: "success", message: `Сохранено файлов: ${allMedia.length}`, durationMs: 3000 });
    } catch {
      showToast({ type: "error", message: "Не все файлы удалось скачать. Скачайте оставшиеся по одному." });
    } finally {
      setDownloadingAll(false);
    }
  };

  const copy = async (key: string, text: string, okMessage: string) => {
    try {
      await writeClipboard(text);
      setCopiedKey(key);
      showToast({ type: "success", message: okMessage, durationMs: 2200 });
      setTimeout(() => setCopiedKey((k) => (k === key ? null : k)), 2200);
    } catch {
      showToast({ type: "error", message: "Не удалось скопировать. Выделите текст и скопируйте вручную." });
    }
  };

  const priceText = () => {
    if (!priceAnalysis) return "";
    let t = `ЦЕНА\nРекомендуемая цена: ${hasPrice ? `${rub(priceAnalysis.recommendedPrice)} ₽` : "—"} (маржа: ${priceAnalysis.marginLevel || "не указана"})\nСпрос: ${priceAnalysis.demandLevel}\n`;
    priceAnalysis.competitors.forEach((c) => {
      const m = MARKETS[c.platform];
      t += `• ${m?.name ?? c.platform}: ${c.averagePrice > 0 ? `ср. цена ${rub(c.averagePrice)} ₽` : "нет данных"}\n`;
    });
    const verdict = priceAnalysis.priceExplanation || priceAnalysis.verdict;
    if (verdict) t += `\n${stripMarkdown(verdict)}\n`;
    return t.trim();
  };

  const fullReport = () => {
    const parts = [`ИТОГИ ПОТОКА: ${productName || "товар"}`];
    parts.push(`ФОТО И ВИДЕО\nФото: ${photoCount}, видео: ${videoCount}`);
    if (description) parts.push(`ОПИСАНИЕ\n${formatForCopy(description)}`);
    if (priceAnalysis) parts.push(priceText());
    return parts.join("\n\n");
  };

  // Завершение потока: итоги уже сохранены в БД, поток доступен в «Мастерской»
  const handleCompleteFlow = async () => {
    if (finishing) return;
    setFinishing(true);
    const sid = sessionId ?? localStorage.getItem("karto_session_id");
    if (sid) {
      try {
        const supabase = createBrowserClient();
        const {
          data: { session },
        } = await supabase.auth.getSession();
        if (session?.access_token) {
          await fetch("/api/flow/burn-credits", {
            method: "POST",
            headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
            body: JSON.stringify({ sessionId: sid }),
          });
        }
      } catch {
        /* не критично */
      }
    }
    clearFlowSessionClient();
    showToast({ type: "success", message: "Поток завершён. Итоги сохранены в «Мастерская → Потоки».", durationMs: 4000 });
    router.push("/studio/workshop");
  };

  if (isLoading) {
    return (
      <div className="flex h-screen items-center justify-center" style={{ backgroundColor: "var(--hub-canvas)" }}>
        <div className="flex items-center gap-3 text-[16px] text-[var(--hub-text-muted)]">
          <Loader2 className="h-5 w-5 animate-spin" />
          Собираем итоги потока…
        </div>
      </div>
    );
  }

  const stats = [
    { label: "Фото", value: String(photoCount) },
    { label: "Видео", value: String(videoCount) },
    { label: "Описание", value: description ? `${new Intl.NumberFormat("ru-RU").format(description.replace(/[⟦⟧]/g, "").length)} зн.` : "—" },
    { label: "Цена", value: hasPrice ? `${rub(priceAnalysis!.recommendedPrice)} ₽` : "—" },
  ];

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--hub-canvas)", fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="fixed inset-x-0 top-0 z-30 h-[72px]" style={{ backgroundColor: "var(--hub-canvas)" }} aria-hidden />
      <header className="fixed inset-x-0 top-0 z-40 flex items-center justify-between gap-4 px-6 pt-4 sm:px-8">
        <div className="flex items-center gap-4">
          <button type="button" onClick={() => router.push("/")} aria-label="На главную KARTO" title="На главную KARTO" className="shrink-0 outline-none transition-opacity hover:opacity-80">
            <KartoLogoMark size={44} />
          </button>
          <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.04em] text-[var(--hub-text)] sm:text-[26px] sm:leading-8" style={{ fontFamily: "var(--font-sans), Inter, sans-serif" }}>
            Итоги потока
          </h1>
          {demoSession.isDemo ? <DemoFlowBadge /> : null}
        </div>
        <BackToWorkshop />
      </header>

      <main className="mx-auto w-full max-w-[1760px] px-6 pb-32 pt-[88px] sm:px-8">
        {demoSession.isDemo ? (
          <p className="mb-4 text-[13px] text-[var(--hub-text-muted)]">Демо · {demoFlowCreditsLabelRu()}. В полном Потоке: 1 250 кред. и видео.</p>
        ) : null}

        {/* Товар и краткая сводка */}
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="mb-10 flex flex-wrap items-center justify-between gap-x-10 gap-y-6">
          <div className="flex min-w-0 items-center gap-5">
            <div className="group/photo relative h-[96px] w-[96px] shrink-0">
              {photoUrl ? (
                <GalleryProxiedImg remoteUrl={photoUrl} alt={productName} previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH} className="h-full w-full cursor-zoom-in bg-black/[0.04] object-contain" style={{ width: 96, height: 96, objectFit: "contain" }} />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-black/[0.04]">
                  <ImageIcon className="h-7 w-7 text-[var(--hub-text-subtle)]" strokeWidth={1.5} />
                </div>
              )}
              {photoUrl ? (
                <div className="pointer-events-none invisible absolute left-full top-0 z-50 ml-4 w-[min(420px,40vw)] origin-top-left scale-95 border border-[var(--hub-border-card)] bg-white p-2 opacity-0 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)] transition-all duration-200 group-hover/photo:visible group-hover/photo:scale-100 group-hover/photo:opacity-100">
                  <GalleryProxiedImg remoteUrl={photoUrl} alt={productName} previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH} style={{ width: "100%", maxHeight: "min(420px, 70vh)", objectFit: "contain", background: "#f6f6f3" }} />
                </div>
              ) : null}
            </div>
            <p className="min-w-0 text-[30px] font-semibold leading-tight tracking-[-0.04em] text-[var(--hub-text)] sm:text-[40px]">{productName || "Товар"}</p>
          </div>
          <dl className="grid w-full grid-cols-2 gap-x-6 gap-y-5 sm:flex sm:w-auto sm:flex-wrap sm:items-stretch sm:gap-0 sm:divide-x sm:divide-[var(--hub-border-card)]">
            {stats.map((s) => (
              <div key={s.label} className="sm:px-7 sm:first:pl-0 sm:last:pr-0">
                <dt className="text-[13px] font-medium uppercase tracking-[0.14em] text-[var(--hub-text-subtle)]">{s.label}</dt>
                <dd className="mt-1 text-[30px] font-semibold leading-none tracking-[-0.03em] text-[var(--hub-text)]">{s.value}</dd>
              </div>
            ))}
          </dl>
        </motion.section>

        <div className="grid items-start gap-x-16 gap-y-14 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,0.95fr)]">
          {/* Слева: визуал и цена */}
          <div className="flex flex-col gap-14">
            <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.05 }}>
              <SectionHead
                title="Визуал"
                hint={allMedia.length ? `${photoCount} фото${videoCount ? `, ${videoCount} видео` : ""}` : undefined}
                action={
                  allMedia.length > 1 ? (
                    <button type="button" onClick={downloadAll} disabled={downloadingAll} className={ghostBtn}>
                      {downloadingAll ? <Loader2 className="h-4 w-4 animate-spin" /> : <Download className="h-4 w-4" />}
                      Скачать всё
                    </button>
                  ) : null
                }
              />
              {allMedia.length > 0 && activeMedia ? (
                <>
                  <div className="flex justify-center">
                    <div className="relative inline-block max-w-full">
                      {activeMedia.kind === "video" ? (
                        <video
                          key={activeMedia.url}
                          src={activeMedia.url}
                          poster={activeMedia.posterUrl || undefined}
                          className="block w-auto max-w-full rounded-[20px] bg-[#0a0a0a]"
                          style={{ maxHeight: "min(64dvh, 660px)" }}
                          controls
                          playsInline
                          preload="metadata"
                        />
                      ) : (
                        <GalleryProxiedImg
                          remoteUrl={activeMedia.url}
                          previewMaxWidth={GALLERY_GRID_PROXY_MAX_WIDTH}
                          alt={mediaLabel(activeMedia)}
                          className="block h-auto w-auto max-w-full rounded-[20px]"
                          style={{ maxHeight: "min(64dvh, 660px)" }}
                        />
                      )}
                      <span className="pointer-events-none absolute left-3 top-3 rounded-full bg-white/95 px-3 py-1 text-[13px] font-semibold text-[var(--hub-text)] shadow-md">{mediaLabel(activeMedia)}</span>
                      <button
                        type="button"
                        onClick={() => downloadOne(activeMedia, activeImageIndex)}
                        disabled={downloadBusyKey !== null}
                        className="absolute right-3 top-3 flex h-10 w-10 items-center justify-center rounded-full bg-white/95 text-[var(--hub-text)] shadow-md outline-none transition-transform hover:scale-105 disabled:opacity-70"
                        title="Скачать"
                        aria-label="Скачать"
                      >
                        {downloadBusyKey === `${activeMedia.url}::${activeImageIndex}` ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Download className="h-[18px] w-[18px]" />}
                      </button>
                      {allMedia.length > 1 ? (
                        <>
                          <button type="button" onClick={() => go(-1)} className="absolute left-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-md transition-transform hover:scale-105" aria-label="Предыдущее">
                            <ChevronLeft className="h-5 w-5" />
                          </button>
                          <button type="button" onClick={() => go(1)} className="absolute right-3 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 shadow-md transition-transform hover:scale-105" aria-label="Следующее">
                            <ChevronRight className="h-5 w-5" />
                          </button>
                        </>
                      ) : null}
                    </div>
                  </div>

                  {allMedia.length > 1 ? (
                    <div className="mt-5 flex flex-wrap justify-center gap-3">
                      {allMedia.map((item, index) => {
                        const active = index === activeImageIndex;
                        return (
                          <button
                            key={`thumb-${item.kind}-${item.url}-${index}`}
                            type="button"
                            onClick={() => setActiveImageIndex(index)}
                            aria-label={mediaLabel(item)}
                            aria-pressed={active}
                            className={`relative h-[88px] w-[88px] shrink-0 overflow-hidden rounded-[14px] outline-none transition-all ${active ? "ring-[2.5px] ring-[#070907] ring-offset-2 ring-offset-[var(--hub-canvas)]" : "opacity-80 hover:opacity-100"}`}
                          >
                            {item.kind === "video" && !item.posterUrl ? (
                              <span className="flex h-full w-full items-center justify-center bg-[#0a0a0a]">
                                <Film className="h-6 w-6 text-white" />
                              </span>
                            ) : (
                              <GalleryProxiedImg remoteUrl={item.kind === "video" ? (item.posterUrl as string) : item.url} previewMaxWidth={240} alt={mediaLabel(item)} className="h-full w-full object-cover" />
                            )}
                            {item.kind === "video" ? (
                              <span className="absolute bottom-1 left-1 flex items-center gap-1 rounded-full bg-white/95 px-1.5 py-0.5 text-[10px] font-semibold text-[var(--hub-text)]">
                                <Film className="h-3 w-3" />
                                Видео
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </>
              ) : (
                <p className="rounded-[22px] border border-dashed border-[var(--hub-border-strong)] p-10 text-center text-[16px] text-[var(--hub-text-muted)]">Фото и видео в этом потоке не создавались.</p>
              )}
            </motion.section>

            <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
              <SectionHead
                title="Цена"
                action={
                  priceAnalysis ? (
                    <button type="button" onClick={() => copy("price", priceText(), "Сводка по цене скопирована")} className={ghostBtn}>
                      {copiedKey === "price" ? <Check className="h-4 w-4" strokeWidth={3} /> : <Copy className="h-4 w-4" />}
                      Скопировать
                    </button>
                  ) : null
                }
              />
              {priceAnalysis ? (
                <div>
                  <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-5">
                    <div>
                      <p className="mb-2 text-[13px] font-medium uppercase tracking-[0.14em] text-[var(--hub-text-subtle)]">Рекомендуемая цена</p>
                      <p className="text-[76px] font-semibold leading-none tracking-[-0.055em] text-[var(--hub-text)]">
                        {hasPrice ? rub(priceAnalysis.recommendedPrice) : "—"}
                        {hasPrice ? <span className="ml-2 text-[44px] font-medium text-[var(--hub-text-muted)]">₽</span> : null}
                      </p>
                    </div>
                    <dl className="flex items-stretch divide-x divide-[var(--hub-border-card)] pb-1.5">
                      <div className="pr-7">
                        <dt className="text-[13px] text-[var(--hub-text-subtle)]">Маржа</dt>
                        <dd className="mt-1 text-[20px] font-semibold capitalize text-[var(--hub-text)]">{priceAnalysis.marginLevel || "—"}</dd>
                      </div>
                      <div className="pl-7">
                        <dt className="text-[13px] text-[var(--hub-text-subtle)]">Спрос</dt>
                        <dd className="mt-1 text-[20px] font-semibold capitalize text-[var(--hub-text)]">{priceAnalysis.demandLevel}</dd>
                      </div>
                    </dl>
                  </div>

                  <div className="mt-8 grid grid-cols-3 divide-x divide-[var(--hub-border-card)] border-y border-[var(--hub-border-card)]">
                    {priceAnalysis.competitors.map((c) => {
                      const m = MARKETS[c.platform];
                      return (
                        <div key={c.platform} className="flex items-center gap-3.5 px-5 py-4 first:pl-0">
                          {m ? <img src={m.logo} alt={m.name} title={m.name} className="h-11 w-11 shrink-0 object-contain" /> : <span className="text-[14px] font-semibold">{c.platform}</span>}
                          <div className="min-w-0">
                            <p className="text-[24px] font-semibold leading-none tracking-[-0.03em] text-[var(--hub-text)]">{c.averagePrice > 0 ? `${rub(c.averagePrice)} ₽` : "—"}</p>
                            <p className="mt-1.5 text-[13px] text-[var(--hub-text-muted)]">{c.averagePrice > 0 ? "средняя цена" : "нет данных"}</p>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {(priceAnalysis.priceExplanation || priceAnalysis.verdict) && (
                    <p className="mt-7 text-[18px] leading-[1.7] text-[#141714]">{shortVerdict(priceAnalysis.priceExplanation || priceAnalysis.verdict)}</p>
                  )}
                  <button type="button" onClick={() => router.push("/studio/price")} className="mt-4 inline-flex items-center gap-1.5 text-[15px] font-semibold text-[var(--hub-text)] underline underline-offset-4">
                    Полный анализ ниши и цены
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              ) : (
                <p className="text-[16px] text-[var(--hub-text-muted)]">Анализ цены в этом потоке не проводился.</p>
              )}
            </motion.section>
          </div>

          {/* Справа: описание целиком */}
          <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}>
            <SectionHead
              title="Описание"
              hint={description ? `${new Intl.NumberFormat("ru-RU").format(description.replace(/[⟦⟧]/g, "").length)} знаков` : undefined}
              action={
                description ? (
                  <button type="button" onClick={() => copy("desc", formatForCopy(description), "Описание скопировано")} className={ghostBtn}>
                    {copiedKey === "desc" ? <Check className="h-4 w-4" strokeWidth={3} /> : <Copy className="h-4 w-4" />}
                    Скопировать
                  </button>
                ) : null
              }
            />
            {description ? (
              <article className="text-[17.5px] leading-[1.75] text-[#141714]">
                <FlowProductDescription text={description} />
              </article>
            ) : (
              <p className="text-[16px] text-[var(--hub-text-muted)]">Описание в этом потоке не создавалось.</p>
            )}
          </motion.section>
        </div>
      </main>

      {/* Итоговые действия: справа внизу */}
      <div className="fixed bottom-5 right-6 z-30 flex items-center gap-3">
        <button
          type="button"
          onClick={() => copy("all", fullReport(), "Весь отчёт скопирован")}
          className="flex h-12 items-center gap-2 whitespace-nowrap rounded-full border border-[var(--hub-border-strong)] px-4 text-[14px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907] sm:px-6 sm:text-[15px]"
          style={{ backgroundColor: "var(--hub-canvas)" }}
        >
          {copiedKey === "all" ? <Check className="h-[18px] w-[18px]" strokeWidth={3} /> : <Copy className="h-[18px] w-[18px]" />}
          {copiedKey === "all" ? "Скопировано" : "Скопировать отчёт"}
        </button>
        <button
          type="button"
          onClick={handleCompleteFlow}
          disabled={finishing}
          className="flex h-12 items-center gap-2 whitespace-nowrap rounded-full bg-[var(--hub-lime)] px-5 text-[15px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)] disabled:opacity-70 sm:px-8 sm:text-[16px]"
        >
          {finishing ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : null}
          Завершить поток
          {!finishing ? <ArrowRight className="h-[18px] w-[18px]" /> : null}
        </button>
      </div>
    </div>
  );
}
