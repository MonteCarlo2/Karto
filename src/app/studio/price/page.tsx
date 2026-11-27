"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { ArrowRight, Check, Copy, ExternalLink, Image as ImageIcon, Loader2 } from "lucide-react";
import { StageMenu } from "@/components/ui/stage-menu";
import { KartoLogoMark } from "@/components/ui/logo";
import { useRouter } from "next/navigation";
import type { PriceAnalysis } from "@/lib/services/price-analyzer";
import { GalleryProxiedImg } from "@/components/media/gallery-proxied-img";
import { resolveFlowPhoto, resolveFlowProductName, readUnderstandingPageState } from "@/lib/flow/flow-photo-cache";
import { flowPriceCacheKey } from "@/lib/flow/flow-persistence-keys";
import { GALLERY_REFERENCE_PROXY_MAX_WIDTH } from "@/lib/client/gallery-display-url";
import { useDemoFlowSession } from "@/lib/hooks/use-demo-flow-session";
import { DemoFlowBadge } from "@/components/studio/DemoFlowBadge";
import { useToast } from "@/components/ui/toast";

/** Логотипы площадок: показываем только их, без названий словами. */
const MARKETS = {
  WB: { logo: "/logos/marketplace-wildberries-app.png", name: "Wildberries" },
  Ozon: { logo: "/logos/marketplace-ozon-app.png", name: "Ozon" },
  "Yandex Market": { logo: "/logos/marketplace-yandex-market-app.png", name: "Яндекс Маркет" },
} as const;

const PHASES = [
  "Изучаем, как продаётся такой товар",
  "Сравниваем цены на Wildberries, Ozon и Яндекс Маркете",
  "Оцениваем спрос и аудиторию",
  "Считаем цену, которая даст продажи и маржу",
];

function stripMarkdown(text: string): string {
  return (text || "").replace(/\*\*([^*]+)\*\*/g, "$1").replace(/\*([^*]+)\*/g, "$1");
}

function convertMarkdownToHtml(text: string): string {
  if (!text) return "";
  let html = text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
  html = html.replace(/\*([^*]+)\*/g, "<em>$1</em>");
  return html;
}

function renderRichText(text: string) {
  if (!text) return null;
  return text
    .trim()
    .split(/\n{2,}/)
    .map((raw, index) => <p key={index} className={index > 0 ? "mt-4" : ""} dangerouslySetInnerHTML={{ __html: convertMarkdownToHtml(raw) }} />);
}

function buildUiPriceFallback(productName: string): PriceAnalysis {
  const q = encodeURIComponent(productName || "");
  const ozon = `https://www.ozon.ru/search/?text=${q}`;
  const wb = `https://www.wildberries.ru/catalog/0/search.aspx?search=${q}`;
  const yandex = `https://market.yandex.ru/search?text=${q}`;
  return {
    trends: ["Автоанализ временно недоступен. Ниже ссылки для быстрой ручной проверки цен."],
    audience: "Данные для автоматического анализа не получены.",
    demandLevel: "Средний",
    recommendedPrice: 0,
    marginLevel: "Средняя",
    nicheSummary: "Этап цены продолжен в резервном режиме, чтобы вы могли завершить поток.",
    priceExplanation: "Откройте ссылки маркетплейсов и сравните 5–10 похожих карточек. Затем при необходимости повторите анализ.",
    competitors: [
      { platform: "Ozon", averagePrice: 0, link: ozon },
      { platform: "WB", averagePrice: 0, link: wb },
      { platform: "Yandex Market", averagePrice: 0, link: yandex },
    ],
    verdict: "Резервный режим: сервис анализа временно не выдал структурированный ответ.",
    sources: [
      { platform: "Ozon", title: "Поиск Ozon", url: ozon },
      { platform: "WB", title: "Поиск Wildberries", url: wb },
      { platform: "Yandex Market", title: "Поиск Яндекс Маркет", url: yandex },
    ],
  };
}

async function fetchJsonWithTimeout<T = Record<string, unknown>>(url: string, body: Record<string, unknown>, timeoutMs = 10_000): Promise<T | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: controller.signal });
    return (await res.json()) as T;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/** Квадратное фото товара целиком; при наведении открывается крупнее. */
function ProductPhoto({ url, name }: { url: string | null; name: string }) {
  return (
    <div className="group/photo relative h-[132px] w-[132px] shrink-0">
      {url ? (
        <GalleryProxiedImg
          remoteUrl={url}
          alt={name}
          previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
          className="h-full w-full cursor-zoom-in bg-black/[0.04] object-contain"
          style={{ width: 132, height: 132, objectFit: "contain" }}
        />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-black/[0.04]">
          <ImageIcon className="h-8 w-8 text-[var(--hub-text-subtle)]" strokeWidth={1.5} />
        </div>
      )}
      {url ? (
        <div className="pointer-events-none invisible absolute left-full top-0 z-50 ml-4 w-[min(440px,40vw)] origin-top-left scale-95 border border-[var(--hub-border-card)] bg-white p-2 opacity-0 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)] transition-all duration-200 group-hover/photo:visible group-hover/photo:scale-100 group-hover/photo:opacity-100">
          <GalleryProxiedImg remoteUrl={url} alt={name} previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH} style={{ width: "100%", maxHeight: "min(440px, 70vh)", objectFit: "contain", background: "#f6f6f3" }} />
        </div>
      ) : null}
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <p className="mb-3.5 text-[13.5px] font-semibold uppercase tracking-[0.14em] text-[var(--hub-text-muted)]">{children}</p>;
}

export default function PriceStrategyPage() {
  const router = useRouter();
  const { showToast } = useToast();

  const [isLoading, setIsLoading] = useState(true);
  const [productName, setProductName] = useState<string>("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [analysis, setAnalysis] = useState<PriceAnalysis | null>(null);
  const [phase, setPhase] = useState(0);
  const [copied, setCopied] = useState(false);
  const [showAllSources, setShowAllSources] = useState(false);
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

  useEffect(() => {
    if (!isLoading) return;
    const t = setInterval(() => setPhase((p) => (p + 1) % PHASES.length), 5000);
    return () => clearInterval(t);
  }, [isLoading]);

  // Загружаем данные товара и запускаем анализ цены
  useEffect(() => {
    const loadAndAnalyze = async () => {
      try {
        const savedSessionId = localStorage.getItem("karto_session_id");
        if (!savedSessionId) {
          router.push("/studio/understanding");
          return;
        }
        setSessionId(savedSessionId);

        const lsState = readUnderstandingPageState();
        let name = resolveFlowProductName(null);
        let photo = resolveFlowPhoto(savedSessionId, null);
        if (!name && lsState.productName) name = lsState.productName.trim();
        if (!photo && lsState.photoDataUrl) photo = lsState.photoDataUrl;

        setProductName(name);
        setPhotoUrl(photo);
        setIsLoading(true);

        const cacheKey = flowPriceCacheKey(savedSessionId);
        const cachedRaw = localStorage.getItem(cacheKey);
        if (cachedRaw) {
          try {
            const cached = JSON.parse(cachedRaw);
            if (cached?.productName === name && cached?.analysis) {
              setAnalysis(cached.analysis as PriceAnalysis);
              setIsLoading(false);
              return;
            }
          } catch {
            /* ignore */
          }
        }

        const [understandingData, resultsData] = await Promise.all([
          fetchJsonWithTimeout<{ success?: boolean; data?: { product_name?: string; photo_url?: string } }>("/api/supabase/get-understanding", { session_id: savedSessionId }, 12_000),
          fetchJsonWithTimeout<{ success?: boolean; price_analysis?: PriceAnalysis }>("/api/supabase/get-results", { session_id: savedSessionId }, 12_000),
        ]);

        if (understandingData?.success && understandingData.data) {
          name = resolveFlowProductName(understandingData.data.product_name) || name;
          photo = resolveFlowPhoto(savedSessionId, understandingData.data.photo_url) || photo;
          setProductName(name);
          setPhotoUrl(photo);
        } else if (!name) {
          router.push("/studio/understanding");
          return;
        }

        // Анализ из базы подходит, только если он сделан для этого же названия (название можно поменять на этапе «Визуал»)
        const dbForName = (resultsData?.price_analysis as { _forName?: string } | undefined)?._forName;
        if (resultsData?.success && resultsData.price_analysis && (!dbForName || dbForName === name)) {
          const fromDb = resultsData.price_analysis as PriceAnalysis;
          setAnalysis(fromDb);
          try {
            localStorage.setItem(cacheKey, JSON.stringify({ productName: name, analysis: fromDb }));
          } catch {
            /* ignore */
          }
          setIsLoading(false);
          return;
        }

        const priceResponse = await fetch("/api/price-analysis", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ productName: name, photoUrl: photo }),
        });
        const priceData = await priceResponse.json();
        if (!priceResponse.ok || !priceData.success) {
          throw new Error(priceData.error || "Не удалось получить анализ цены");
        }

        setAnalysis(priceData.data as PriceAnalysis);
        try {
          localStorage.setItem(cacheKey, JSON.stringify({ productName: name, analysis: priceData.data }));
          fetch("/api/supabase/save-results", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session_id: savedSessionId, visual_slides: null, price_analysis: { ...priceData.data, _forName: name } }),
          }).catch((error) => console.warn("Не удалось сохранить данные цены в Supabase:", error));
        } catch {
          // localStorage может быть переполнен
        }
      } catch (e: unknown) {
        console.error(e);
        setAnalysis(buildUiPriceFallback(productName || ""));
      } finally {
        setIsLoading(false);
      }
    };

    loadAndAnalyze();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [router]);

  const demandActiveDots = useMemo(() => {
    if (!analysis) return 0;
    return analysis.demandLevel === "Высокий" ? 3 : analysis.demandLevel === "Средний" ? 2 : 1;
  }, [analysis]);

  const rub = (n: number) => new Intl.NumberFormat("ru-RU").format(Math.round(n || 0));
  const hasPrice = Boolean(analysis?.recommendedPrice && analysis.recommendedPrice > 0);

  const handleCopyReport = async () => {
    if (!analysis) return;
    try {
      let text = `ЦЕНОВАЯ СТРАТЕГИЯ: ${productName || "товар"}\n\n`;
      text += `РЕКОМЕНДУЕМАЯ ЦЕНА\n${hasPrice ? `${rub(analysis.recommendedPrice)} ₽` : "—"} (маржа: ${analysis.marginLevel || "не указана"})\n\n`;
      text += `СРАВНЕНИЕ С МАРКЕТПЛЕЙСАМИ\n`;
      analysis.competitors.forEach((c) => {
        const m = MARKETS[c.platform] ?? { name: c.platform };
        text += `• ${m.name}: ср. цена ${rub(c.averagePrice)} ₽\n`;
      });
      text += `\n`;
      if (analysis.nicheSummary) text += `АНАЛИЗ НИШИ\n${stripMarkdown(analysis.nicheSummary)}\n\n`;
      if (analysis.trends?.length) text += `ТРЕНДЫ\n${analysis.trends.map((t) => `• ${stripMarkdown(t)}`).join("\n")}\n\n`;
      if (analysis.audience) text += `АУДИТОРИЯ\n${stripMarkdown(analysis.audience)}\n\n`;
      text += `УРОВЕНЬ СПРОСА: ${analysis.demandLevel}\n\n`;
      const verdict = analysis.priceExplanation || analysis.verdict;
      if (verdict) text += `ВЕРДИКТ ИИ ПО ЦЕНЕ\n${stripMarkdown(verdict)}\n\n`;
      if (analysis.sources?.length) {
        text += `ИСТОЧНИКИ\n`;
        analysis.sources.forEach((s) => {
          const label = s.platform ? `${s.platform}: ${s.title || s.url}` : s.title || s.url;
          text += `• ${label}${s.url ? `\n  ${s.url}` : ""}\n`;
        });
      }

      if (navigator.clipboard?.writeText) {
        await navigator.clipboard.writeText(text.trim());
      } else {
        const ta = document.createElement("textarea");
        ta.value = text.trim();
        ta.style.cssText = "position:fixed;left:-9999px;top:-9999px";
        document.body.appendChild(ta);
        ta.focus();
        ta.select();
        const ok = document.execCommand("copy");
        document.body.removeChild(ta);
        if (!ok) throw new Error("copy failed");
      }
      setCopied(true);
      showToast({ type: "success", message: "Отчёт скопирован", durationMs: 2200 });
      setTimeout(() => setCopied(false), 2200);
    } catch (e) {
      console.error("Ошибка копирования:", e);
      showToast({ type: "error", message: "Не удалось скопировать. Выделите текст и скопируйте вручную." });
    }
  };

  const sources = analysis?.sources ?? [];
  const shownSources = showAllSources ? sources : sources.slice(0, 4);

  return (
    <div className="min-h-screen" style={{ backgroundColor: "var(--hub-canvas)", fontFamily: "Inter, system-ui, sans-serif" }}>
      <div className="fixed inset-x-0 top-0 z-30 h-[72px]" style={{ backgroundColor: "var(--hub-canvas)" }} aria-hidden />
      <header className="fixed left-0 top-0 z-40 flex items-center gap-4 px-6 pt-4 sm:px-8">
        <button type="button" onClick={() => router.push("/")} aria-label="На главную KARTO" title="На главную KARTO" className="shrink-0 outline-none transition-opacity hover:opacity-80">
          <KartoLogoMark size={44} />
        </button>
        <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.04em] text-[var(--hub-text)] sm:text-[26px] sm:leading-8" style={{ fontFamily: "var(--font-sans), Inter, sans-serif" }}>
          Цена
        </h1>
        {demoSession.isDemo ? <DemoFlowBadge /> : null}
        <BackToWorkshop />
      </header>

      <StageMenu currentStage="price" position="right" isDemo={demoSession.isDemo} />

      <main className="mx-auto w-full max-w-[1760px] px-6 pb-32 pt-[88px] sm:px-8">
        {/* Товар */}
        <div className="mb-8 flex items-center gap-6">
          <ProductPhoto url={photoUrl} name={productName} />
          <div className="min-w-0">
            <p className="mb-1.5 text-[13px] font-medium uppercase tracking-[0.14em] text-[var(--hub-text-subtle)]">Ценовая стратегия</p>
            <p className="text-[28px] font-semibold leading-tight tracking-[-0.035em] text-[var(--hub-text)] sm:text-[36px]">{productName || "Товар не найден"}</p>
          </div>
        </div>

        {isLoading ? (
          <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="grid gap-6 lg:grid-cols-2" role="status" aria-label="Анализируем рынок">
            <div className="rounded-[26px] border border-[var(--hub-border-card)] p-8">
              <div className="flex items-center gap-3">
                <Loader2 className="h-5 w-5 animate-spin text-[var(--hub-text-muted)]" />
                <p className="text-[18px] font-medium tracking-[-0.02em] text-[var(--hub-text)]">{PHASES[phase]}…</p>
              </div>
              <p className="mt-2 text-[14px] text-[var(--hub-text-muted)]">Обычно это занимает около минуты. Страницу можно не закрывать.</p>
              <div className="mt-8 space-y-3">
                {[92, 100, 78, 96, 60].map((w, i) => (
                  <div key={i} className="h-3.5 animate-pulse rounded-full bg-black/[0.06]" style={{ width: `${w}%`, animationDelay: `${i * 120}ms` }} />
                ))}
              </div>
            </div>
            <div className="rounded-[26px] border border-[var(--hub-border-card)] p-8">
              <div className="h-4 w-40 animate-pulse rounded-full bg-black/[0.06]" />
              <div className="mt-5 h-16 w-72 animate-pulse rounded-2xl bg-black/[0.06]" />
              <div className="mt-8 grid grid-cols-3 gap-3">
                {[0, 1, 2].map((i) => (
                  <div key={i} className="h-24 animate-pulse rounded-2xl bg-black/[0.05]" style={{ animationDelay: `${i * 120}ms` }} />
                ))}
              </div>
            </div>
          </motion.div>
        ) : analysis ? (
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} className="grid items-start gap-6 lg:grid-cols-[1.05fr_1fr]">
            {/* Левая колонка: цена, площадки, вердикт */}
            <section className="rounded-[26px] border border-[var(--hub-border-card)] p-8">
              <SectionLabel>Рекомендуемая цена</SectionLabel>
              <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                <p className="text-[72px] font-semibold leading-none tracking-[-0.05em] text-[var(--hub-text)] sm:text-[92px]">
                  {hasPrice ? `${rub(analysis.recommendedPrice)} ₽` : "—"}
                </p>
                <span className="mb-2 rounded-full bg-[var(--hub-lime)] px-4 py-1.5 text-[14px] font-semibold text-[var(--hub-on-lime)]">
                  Маржа: {String(analysis.marginLevel || "не указана").toLowerCase()}
                </span>
              </div>

              <div className="mt-10">
                <SectionLabel>Цены на маркетплейсах</SectionLabel>
                <div className="grid gap-3 sm:grid-cols-3">
                  {analysis.competitors.map((c) => {
                    const m = MARKETS[c.platform];
                    const diff = hasPrice && c.averagePrice > 0 ? Math.round(((analysis.recommendedPrice - c.averagePrice) / c.averagePrice) * 100) : null;
                    const inner = (
                      <>
                        <div className="flex items-center justify-between">
                          {m ? <img src={m.logo} alt={m.name} title={m.name} className="h-12 w-12 object-contain" /> : <span className="text-[14px] font-semibold">{c.platform}</span>}
                          {c.link ? <ExternalLink className="h-4 w-4 text-[var(--hub-text-subtle)] opacity-0 transition-opacity group-hover/m:opacity-100" /> : null}
                        </div>
                        <p className="mt-4 text-[26px] font-semibold leading-none tracking-[-0.03em] text-[var(--hub-text)]">{c.averagePrice > 0 ? `${rub(c.averagePrice)} ₽` : "—"}</p>
                        <p className="mt-1.5 text-[13px] text-[var(--hub-text-muted)]">
                          {c.averagePrice <= 0 ? "цену найти не удалось" : diff === null ? "средняя цена" : diff === 0 ? "как у вас" : diff > 0 ? `вы дороже на ${diff}%` : `вы дешевле на ${Math.abs(diff)}%`}
                        </p>
                      </>
                    );
                    const cls = "group/m block rounded-[20px] border border-[var(--hub-border-card)] p-4 outline-none transition-colors hover:border-[#070907]/50";
                    return c.link ? (
                      <a key={c.platform} href={c.link} target="_blank" rel="noreferrer" className={cls} aria-label={`${m?.name ?? c.platform}: открыть поиск`}>
                        {inner}
                      </a>
                    ) : (
                      <div key={c.platform} className={cls}>
                        {inner}
                      </div>
                    );
                  })}
                </div>
              </div>

              <div className="mt-10">
                <SectionLabel>Вердикт ИИ</SectionLabel>
                <div className="text-[18.5px] leading-[1.75] text-[#141714] [&_strong]:font-semibold [&_strong]:text-[#070907]">{renderRichText(analysis.priceExplanation || analysis.verdict)}</div>
              </div>
            </section>

            {/* Правая колонка: ниша */}
            <section className="rounded-[26px] border border-[var(--hub-border-card)] p-8">
              {analysis.nicheSummary ? (
                <div className="mb-9">
                  <SectionLabel>Обзор ниши</SectionLabel>
                  <div className="text-[18.5px] leading-[1.75] text-[#141714] [&_strong]:font-semibold [&_strong]:text-[#070907]">{renderRichText(analysis.nicheSummary)}</div>
                </div>
              ) : null}

              {analysis.trends?.length ? (
                <div className="mb-9">
                  <SectionLabel>Тренды</SectionLabel>
                  <div className="flex flex-wrap gap-2">
                    {analysis.trends.map((trend) => (
                      <span key={trend} className="rounded-[16px] border border-[var(--hub-border-strong)] px-4 py-2 text-[16px] leading-[1.55] text-[#141714]">
                        {stripMarkdown(trend)}
                      </span>
                    ))}
                  </div>
                </div>
              ) : null}

              <div className="mb-9">
                <SectionLabel>Аудитория</SectionLabel>
                <div className="text-[18.5px] leading-[1.75] text-[#141714] [&_strong]:font-semibold [&_strong]:text-[#070907]">{renderRichText(analysis.audience)}</div>
              </div>

              <div className={sources.length ? "mb-9" : ""}>
                <SectionLabel>Уровень спроса</SectionLabel>
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-1.5" aria-hidden>
                    {[1, 2, 3].map((dot) => (
                      <span key={dot} className={`h-2.5 w-10 rounded-full ${dot <= demandActiveDots ? "bg-[var(--hub-lime-edge)]" : "bg-black/[0.08]"}`} />
                    ))}
                  </div>
                  <span className="text-[17px] font-semibold text-[var(--hub-text)]">{analysis.demandLevel}</span>
                </div>
              </div>

              {sources.length > 0 ? (
                <div>
                  <SectionLabel>Источники</SectionLabel>
                  <div className="flex flex-col items-start gap-1.5">
                    {shownSources.map((source, idx) => (
                      <a key={`${source.url}-${idx}`} href={source.url} target="_blank" rel="noreferrer" className="inline-flex max-w-full items-center gap-2 text-[15px] text-[var(--hub-text-muted)] underline-offset-2 hover:text-[var(--hub-text)] hover:underline">
                        <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                        <span className="truncate">{source.title || source.url}</span>
                      </a>
                    ))}
                    {sources.length > 4 ? (
                      <button type="button" onClick={() => setShowAllSources((v) => !v)} className="mt-1 text-[14px] font-medium text-[var(--hub-text)] underline underline-offset-2">
                        {showAllSources ? "Свернуть" : `Ещё ${sources.length - 4}`}
                      </button>
                    ) : null}
                  </div>
                </div>
              ) : null}
            </section>
          </motion.div>
        ) : null}
      </main>

      {/* Итоговые действия: справа внизу */}
      {!isLoading && analysis ? (
        <div className="fixed bottom-5 right-6 z-30 flex items-center gap-3">
          <button
            type="button"
            onClick={handleCopyReport}
            className="flex h-12 items-center gap-2 rounded-full border border-[var(--hub-border-strong)] px-6 text-[15px] font-semibold text-[var(--hub-text)] outline-none transition-colors hover:border-[#070907]"
            style={{ backgroundColor: "var(--hub-canvas)" }}
          >
            {copied ? <Check className="h-[18px] w-[18px]" strokeWidth={3} /> : <Copy className="h-[18px] w-[18px]" />}
            {copied ? "Скопировано" : "Скопировать отчёт"}
          </button>
          <button
            type="button"
            onClick={() => router.push("/studio/results")}
            className="flex h-12 items-center gap-2 rounded-full bg-[var(--hub-lime)] px-8 text-[16px] font-semibold text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)]"
          >
            Завершить поток
            <ArrowRight className="h-[18px] w-[18px]" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
