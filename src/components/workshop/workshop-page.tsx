"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { ArrowRight, Check, HelpCircle, Package } from "lucide-react";
import { createBrowserClient } from "@/lib/supabase/client";
import { GalleryProxiedImg } from "@/components/media/gallery-proxied-img";
import { Fragment } from "react";
import { useSellerHubDemo } from "@/components/seller-hub/demo-context";
import { AgentShell } from "@/components/agent/agent-shell";
import { hubSerif } from "@/components/seller-hub/hub-ui";
import { fetchUserBrandOnboarding } from "@/lib/brand/user-brand-onboarding-db";
import { BRAND_PRESET_PALETTES } from "@/lib/brand/brand-preset-palettes";
import { BRAND_VISUAL_STYLE_OPTIONS } from "@/lib/brand/brand-visual-style-presets";
import { loadFlowSessionPhoto } from "@/lib/flow/flow-photo-cache";
import { loadNameIdeas, loadSeoHistory, type NameIdea, type SeoHistoryItem } from "@/lib/workshop/history";
import { stripDescriptionMarkup } from "@/lib/utils/description-markup";
import { BrandPreview, CreativePreview, FlowPreview, PreviewMotion, ReviewsPreview, SeoPreview, UnitPreview } from "./workshop-previews";
import { TOOL_ABOUT, type ToolId } from "./workshop-about";
import { WorkshopDialog } from "./workshop-dialog";

type Project = {
  id: string;
  createdAt?: string;
  updatedAt: string;
  productName: string;
  photoUrl: string | null;
  previewUrl?: string | null;
  isCompleted?: boolean;
  progress?: {
    hasUnderstanding: boolean;
    hasDescription: boolean;
    hasVisual: boolean;
    hasPrice: boolean;
    nextStage: "understanding" | "description" | "visual" | "price" | "results" | null;
  };
};

type BrandSummary = {
  name: string;
  niche: string;
  description: string;
  paletteTitle: string;
  colors: string[];
  style: string;
  tone: string;
  logos: string[];
  chosenLogo: string;
  done: boolean;
};

type Load<T> = { state: "loading" | "guest" | "error" | "ready"; data: T };

const TONE_TITLES: Record<string, string> = {
  expert: "Экспертный",
  friendly: "Дружелюбный",
  premium: "Премиальный",
  bold: "Смелый",
  minimal: "Лаконичный",
  promo: "Акционный",
  lifestyle: "Lifestyle",
  story: "История бренда",
  marketplace: "Маркетплейс",
  direct: "Прямой отклик",
};

const STAGE_ROUTE: Record<string, string> = {
  understanding: "/studio/understanding",
  description: "/studio/description",
  visual: "/studio/visual",
  price: "/studio/price",
  results: "/studio/results",
};

const shortDate = (iso?: string) => {
  const d = new Date(iso ?? "");
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("ru-RU", { day: "numeric", month: "short" }).replace(".", "");
};

function flowSteps(p: Project): number {
  if (p.isCompleted) return 4;
  const g = p.progress;
  return g ? [g.hasUnderstanding, g.hasDescription, g.hasVisual, g.hasPrice].filter(Boolean).length : 0;
}

function flowStatus(p: Project): string {
  if (p.isCompleted) return "Готово";
  const g = p.progress;
  if (!g || !g.hasUnderstanding) return "Начать";
  if (!g.hasDescription) return "Дальше: описание";
  if (!g.hasVisual) return "Дальше: визуал";
  if (!g.hasPrice) return "Дальше: цена";
  return "Продолжить";
}

/** Фото потока: снимок из этого браузера, иначе ссылка из базы, иначе первый готовый слайд. */
function flowPhoto(p: Project): string | null {
  return loadFlowSessionPhoto(p.id) || p.photoUrl || p.previewUrl || null;
}

function useWorkshopData(demo: boolean) {
  const [flows, setFlows] = useState<Load<Project[]>>({ state: "loading", data: [] });
  const [seo, setSeo] = useState<SeoHistoryItem[]>([]);
  const [names, setNames] = useState<NameIdea[]>([]);
  const [brand, setBrand] = useState<Load<BrandSummary | null>>({ state: "loading", data: null });

  const load = useCallback(async () => {
    const supabase = createBrowserClient();
    let session: Awaited<ReturnType<typeof supabase.auth.getSession>>["data"]["session"] = null;
    try {
      session = (await supabase.auth.getSession()).data.session;
    } catch {
      session = null;
    }
    if (!session?.access_token) {
      setFlows({ state: "guest", data: [] });
      setBrand({ state: "guest", data: null });
      return;
    }
    const userId = session.user.id;
    const token = session.access_token;
    void loadSeoHistory(userId).then(setSeo);
    void loadNameIdeas(userId).then(setNames);

    void (async () => {
      try {
        const res = await fetch("/api/profile/get-projects", { credentials: "include", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` } });
        const data = await res.json().catch(() => null);
        if (res.status === 401) return setFlows({ state: "guest", data: [] });
        if (!res.ok || !data?.success) return setFlows({ state: "error", data: [] });
        const sorted = [...((data.projects as Project[]) || [])].sort((a, b) => new Date(b.updatedAt || b.createdAt || 0).getTime() - new Date(a.updatedAt || a.createdAt || 0).getTime());
        setFlows({ state: "ready", data: sorted });
      } catch {
        setFlows({ state: "error", data: [] });
      }
    })();

    void (async () => {
      try {
        const row = await fetchUserBrandOnboarding(supabase, userId);
        const d = (row?.draft_json ?? {}) as Record<string, unknown>;
        const text = (v: unknown) => String(v ?? "").trim();
        const list = (v: unknown) => (Array.isArray(v) ? v.filter((x): x is string => typeof x === "string" && x.length > 0) : []);
        const palette = BRAND_PRESET_PALETTES.find((p) => p.id === d.paletteId);
        const style = BRAND_VISUAL_STYLE_OPTIONS.find((s) => s.id === d.styleId);
        const chosenLogo = text(d.logoApprovedUrl) || text(d.logoChosenUrl);
        const colors = list(d.customPaletteColors);
        const summary: BrandSummary = {
          name: text(d.name),
          niche: text(d.niche),
          description: text(d.description),
          paletteTitle: d.paletteId === "custom" ? "Своя палитра" : (palette?.title ?? ""),
          colors: (d.paletteId ? (colors.length ? colors : (palette?.colors ?? [])) : []).slice(0, 6),
          style: d.styleId === "custom-style" ? text(d.customVisualStyle) || "Индивидуальный" : (style?.title ?? ""),
          tone: TONE_TITLES[text(d.toneId)] ?? "",
          logos: [...new Set([chosenLogo, ...list(d.logoGeneratedUrls)].filter(Boolean))],
          chosenLogo,
          done: Boolean(row?.wizard_completed_at),
        };
        setBrand({ state: "ready", data: summary.name || summary.niche || summary.logos.length ? summary : null });
      } catch {
        setBrand({ state: "error", data: null });
      }
    })();
  }, []);

  useEffect(() => {
    if (!demo) void load();
  }, [load, demo]);

  return { flows, seo, names, brand, reload: load };
}

/** Плитка инструмента: живая сцена, название, пояснение с «?», кнопка и история. */
function Tool({
  id,
  href,
  action,
  tint,
  preview,
  previewHeight = "h-[250px]",
  primary,
  onAbout,
  children,
  className = "",
}: {
  id: ToolId;
  href: string;
  action: string;
  tint: string;
  preview: ReactNode;
  previewHeight?: string;
  primary?: boolean;
  onAbout: (id: ToolId) => void;
  children?: ReactNode;
  className?: string;
}) {
  const demo = useSellerHubDemo();
  const about = TOOL_ABOUT[id];
  return (
    <section className={`flex min-w-0 flex-col overflow-hidden rounded-[30px] border border-[rgba(1,20,8,0.18)] bg-white transition-[border-color,box-shadow] duration-300 hover:border-[rgba(1,20,8,0.34)] hover:shadow-[0_30px_60px_-44px_rgba(1,20,8,0.45)] ${className}`}>
      {demo ? <div aria-hidden className="m-2 flex-1 overflow-hidden rounded-[24px] p-4 sm:p-6" style={{ background: tint }}><div className={previewHeight}>{preview}</div></div> : <Link href={href} tabIndex={-1} aria-hidden className="m-2 block flex-1 overflow-hidden rounded-[24px] p-4 sm:p-6" style={{ background: tint }}>
        <div className={`h-full ${previewHeight}`}>{preview}</div>
      </Link>}
      <div className="px-5 pb-5 pt-3 sm:px-6">
        <div className="flex items-center gap-2.5">
          <h2 className="text-[28px] font-semibold leading-tight tracking-tight text-[#011408]" style={hubSerif}>
            {about.title}
          </h2>
          <button type="button" onClick={() => onAbout(id)} aria-label={`Что такое «${about.title}»`} title="Что это и как работает" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-[#5B6B62] outline-none transition-colors hover:bg-[rgba(1,20,8,0.07)] hover:text-[#011408] focus-visible:ring-2 focus-visible:ring-[#579400]">
            <HelpCircle className="h-[22px] w-[22px]" />
          </button>
        </div>
        <div className="mt-1.5 flex flex-wrap items-end justify-between gap-x-6 gap-y-4">
          <p className="min-w-[240px] max-w-[56ch] flex-1 text-[15px] leading-relaxed text-[#45564C]">{about.short}</p>
          {demo ? <button disabled className="h-12 rounded-full bg-[#eef0eb] px-6 text-sm font-medium text-[#526159]">Только просмотр</button> : <Link
            href={href}
            className={`group/btn inline-flex h-12 shrink-0 items-center gap-2 rounded-full px-6 text-[15px] font-bold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#579400] ${
              primary ? "bg-[#B9FF4B] !text-[#011408] hover:bg-[#A8F032]" : "border border-[rgba(1,20,8,0.2)] hover:border-[#011408]"
            }`}
          >
            {action}
            <ArrowRight className="h-4 w-4 transition-transform group-hover/btn:translate-x-0.5" />
          </Link>}
        </div>
      </div>
      {!demo && children ? <div className="border-t border-[rgba(1,20,8,0.1)] bg-[#FBFCF9] px-5 py-4 sm:px-6">{children}</div> : null}
    </section>
  );
}

function HistoryHead({ title, total, onAll }: { title: string; total: number; onAll?: () => void }) {
  return (
    <div className="mb-3 flex items-center justify-between gap-3">
      <h3 className="text-[14.5px] font-bold text-[#011408]">
        {title}
        {total ? <span className="ml-2 font-medium text-[#8B988F]">{total}</span> : null}
      </h3>
      {onAll ? (
        <button type="button" onClick={onAll} className="rounded-full border border-[rgba(1,20,8,0.16)] px-3.5 py-1.5 text-[12.5px] font-semibold transition-colors hover:border-[#011408]">
          Показать всё
        </button>
      ) : null}
    </div>
  );
}

const Empty = ({ children }: { children: ReactNode }) => <p className="text-[13.5px] leading-relaxed text-[#5B6B62]">{children}</p>;

function Skeleton() {
  return (
    <div className="grid animate-pulse gap-2.5 sm:grid-cols-2" role="status" aria-label="Загружаю">
      <span className="h-[76px] rounded-[18px] bg-[rgba(1,20,8,0.05)]" />
      <span className="h-[76px] rounded-[18px] bg-[rgba(1,20,8,0.05)]" />
    </div>
  );
}

function Thumb({ src, className }: { src: string | null; className: string }) {
  // Старые ссылки на картинки могут уже не открываться: тогда спокойный значок вместо «битой» картинки.
  const [failed, setFailed] = useState(false);
  return (
    <span onErrorCapture={() => setFailed(true)} className={`relative flex shrink-0 items-center justify-center overflow-hidden bg-[rgba(1,20,8,0.05)] ${className}`}>
      {!src || failed ? (
        <Package className="h-5 w-5 text-[#8B988F]" />
      ) : src.startsWith("data:") || src.startsWith("/") ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={src} alt="" className="h-full w-full object-cover" />
      ) : (
        <GalleryProxiedImg remoteUrl={src} alt="" className="h-full w-full object-cover" previewMaxWidth={240} />
      )}
    </span>
  );
}

function Steps({ done }: { done: number }) {
  return (
    <span className="mt-1.5 flex gap-1" aria-label={`Пройдено ${done} из 4 шагов`}>
      {[0, 1, 2, 3].map((i) => (
        <span key={i} className={`h-1 flex-1 rounded-full ${i < done ? "bg-[#86C62A]" : "bg-[rgba(1,20,8,0.1)]"}`} />
      ))}
    </span>
  );
}

function FlowList({ items, onOpen, className }: { items: Project[]; onOpen: (p: Project) => void; className: string }) {
  return (
    <ul className={`grid gap-2.5 ${className}`}>
      {items.map((p) => (
        <li key={p.id} className="min-w-0">
          <button type="button" onClick={() => onOpen(p)} className="flex w-full items-center gap-3 rounded-[18px] border border-[rgba(1,20,8,0.12)] bg-white p-2.5 text-left outline-none transition-colors hover:border-[#A5E83A] hover:bg-[#F6FCEB] focus-visible:ring-2 focus-visible:ring-[#579400]">
            <Thumb src={flowPhoto(p)} className="h-[68px] w-[54px] rounded-[12px]" />
            <span className="min-w-0 flex-1">
              <span className="line-clamp-2 text-[14px] font-semibold leading-snug text-[#011408]">{p.productName || "Без названия"}</span>
              <span className="mt-0.5 flex items-center gap-1 text-[12px] text-[#5B6B62]">
                {p.isCompleted ? <Check className="h-3.5 w-3.5 text-[#067A55]" strokeWidth={3} /> : null}
                {flowStatus(p)}
                <span className="ml-auto text-[#8B988F]">{shortDate(p.updatedAt || p.createdAt)}</span>
              </span>
              <Steps done={flowSteps(p)} />
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

const seoSnippet = (item: SeoHistoryItem) => stripDescriptionMarkup((item.variants.find((v) => v.id === 2) ?? item.variants[0])?.description ?? "").slice(0, 220);

function SeoList({ items, detailed }: { items: SeoHistoryItem[]; detailed?: boolean }) {
  return (
    <ul className={detailed ? "grid gap-3 md:grid-cols-2" : "divide-y divide-[rgba(1,20,8,0.08)]"}>
      {items.map((item) => (
        <li key={item.id} className="min-w-0">
          <Link
            href={`/studio/descriptions?h=${encodeURIComponent(item.id)}`}
            className={detailed ? "block h-full rounded-[20px] border border-[rgba(1,20,8,0.14)] p-4 outline-none transition-colors hover:border-[#A5E83A] hover:bg-[#F6FCEB] focus-visible:ring-2 focus-visible:ring-[#579400]" : "group/row flex items-center gap-3 py-2.5 outline-none hover:underline focus-visible:underline"}
          >
            {detailed ? (
              <>
                <span className="flex items-start justify-between gap-3">
                  <span className="min-w-0 break-words text-[15px] font-bold text-[#011408]">{item.productName || "Без названия"}</span>
                  <span className="shrink-0 text-[12.5px] text-[#8B988F]">{shortDate(item.at)}</span>
                </span>
                <span className="mt-2 line-clamp-3 text-[13px] leading-relaxed text-[#5B6B62]">{seoSnippet(item)}</span>
                <span className="mt-3 block text-[12px] font-semibold text-[#067A55]">
                  Вариантов: {item.variants.length}, ключей: {item.seoKeywords.length}
                </span>
              </>
            ) : (
              <>
                <span className="min-w-0 flex-1 truncate text-[14px] font-semibold text-[#011408]">{item.productName || "Без названия"}</span>
                <span className="shrink-0 text-[12.5px] text-[#8B988F]">{shortDate(item.at)}</span>
                <ArrowRight className="h-4 w-4 shrink-0 text-[#8B988F] transition-transform group-hover/row:translate-x-0.5" />
              </>
            )}
          </Link>
        </li>
      ))}
    </ul>
  );
}

function BrandFacts({ data, names, full }: { data: BrandSummary | null; names: NameIdea[]; full?: boolean }) {
  const facts = data
    ? [
        { label: "Ниша", value: data.niche },
        { label: "Стиль", value: data.style },
        { label: "Тон общения", value: data.tone },
        { label: "Палитра", value: data.paletteTitle },
      ]
    : [];
  return (
    <div className="space-y-4">
      {data ? (
        <>
          <div className="flex flex-wrap items-center gap-4">
            {data.chosenLogo ? <Thumb src={data.chosenLogo} className="h-16 w-16 rounded-[16px] border border-[rgba(1,20,8,0.12)]" /> : null}
            <p className="min-w-0 break-words text-[24px] font-semibold text-[#011408]" style={hubSerif}>
              {data.name || "Название ещё не выбрано"}
            </p>
            {data.colors.length ? (
              <span className="flex gap-1.5" aria-label="Палитра бренда">
                {data.colors.map((c, i) => (
                  <span key={`${c}-${i}`} title={c} className="h-7 w-7 rounded-full border border-black/10" style={{ backgroundColor: c }} />
                ))}
              </span>
            ) : null}
          </div>
          <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {facts.map((f) => (
              <div key={f.label} className="min-w-0 rounded-[16px] border border-[rgba(1,20,8,0.1)] bg-white px-3 py-2.5">
                <dt className="text-[11.5px] text-[#8B988F]">{f.label}</dt>
                <dd className={`mt-0.5 break-words text-[13.5px] font-semibold ${f.value ? "text-[#011408]" : "text-[#B4BDB6]"}`}>{f.value || "не выбрано"}</dd>
              </div>
            ))}
          </dl>
          {data.description ? <p className={`text-[13.5px] leading-relaxed text-[#45564C] ${full ? "whitespace-pre-wrap break-words" : "line-clamp-2 break-words"}`}>{data.description}</p> : null}
          {data.logos.length ? (
            <ul className={full ? "grid grid-cols-3 gap-3 sm:grid-cols-5" : "flex gap-2 overflow-x-auto pb-1"} aria-label="Логотипы">
              {data.logos.map((url) => (
                <li key={url} className="shrink-0">
                  <Link href="/brand" className={`block overflow-hidden rounded-[14px] border bg-white transition-colors hover:border-[#579400] ${url === data.chosenLogo ? "border-[#7DBB1E]" : "border-[rgba(1,20,8,0.12)]"} ${full ? "aspect-square" : "h-16 w-16"}`}>
                    <Thumb src={url} className="h-full w-full" />
                  </Link>
                </li>
              ))}
            </ul>
          ) : null}
        </>
      ) : null}
      {names.length ? (
        <div>
          <p className="mb-2 text-[12px] font-semibold text-[#8B988F]">Подобранные названия</p>
          <ul className="flex flex-wrap gap-1.5">
            {(full ? names : names.slice(0, 8)).map((n) => (
              <li key={n.name} className="rounded-full border border-[rgba(1,20,8,0.14)] bg-white px-3 py-1 text-[12.5px] font-semibold text-[#011408]">
                {n.name}
              </li>
            ))}
          </ul>
        </div>
      ) : null}
    </div>
  );
}

type DialogId = { kind: "flows" | "seo" | "brand" } | { kind: "about"; tool: ToolId };

export function WorkshopPage() {
  const router = useRouter();
  const demo = useSellerHubDemo();
  const Shell = demo ? Fragment : AgentShell;
  const { flows, seo, names, brand, reload } = useWorkshopData(demo);
  const [dialog, setDialog] = useState<DialogId | null>(null);
  const close = useCallback(() => setDialog(null), []);
  const about = useCallback((tool: ToolId) => setDialog({ kind: "about", tool }), []);

  const openFlow = (p: Project) => {
    try {
      localStorage.setItem("karto_session_id", p.id);
    } catch {
      /* не критично */
    }
    router.push(p.isCompleted ? "/studio/results" : STAGE_ROUTE[p.progress?.nextStage || "understanding"] || "/studio/understanding");
  };

  const aboutTool = dialog?.kind === "about" ? TOOL_ABOUT[dialog.tool] : null;

  return (
    <Shell>
      <PreviewMotion />
      <div className="relative w-full px-4 pb-16 sm:px-8">
        <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[200px] [background-image:radial-gradient(rgba(1,20,8,0.13)_1px,transparent_1px)] [background-size:22px_22px] [mask-image:linear-gradient(to_bottom,black,transparent)]" />

        <header className="relative pb-5 pt-2 lg:pt-3">
          <h1 className="text-[clamp(2.25rem,4vw,3.25rem)] font-semibold leading-none tracking-tight text-[#011408]" style={hubSerif}>
            Мастерская
          </h1>
          <p className="mt-2 text-[15.5px] leading-relaxed text-[#45564C]">{demo ? "В демо можно посмотреть примеры и описания. Чтобы запустить инструмент, откройте свой кабинет." : "Дополнительные инструменты: создают контент и считают, когда это нужно вашему магазину."}</p>
        </header>

        <div className="relative grid grid-cols-1 gap-5 xl:grid-cols-12">
          <Tool id="flow" className="xl:col-span-8" href="/studio?intro=true" action="Начать поток" primary onAbout={about} tint="linear-gradient(160deg,#EAFBD3 0%,#F6F8F2 70%)" preview={<FlowPreview />} previewHeight="min-h-[320px]">
            <HistoryHead title="История потоков" total={flows.data.length} onAll={flows.data.length > 6 ? () => setDialog({ kind: "flows" }) : undefined} />
            {flows.state === "loading" ? (
              <Skeleton />
            ) : flows.state === "guest" ? (
              <Empty>
                Потоки видны после входа.{" "}
                <Link href="/login?redirect=/studio/workshop" className="font-semibold underline">
                  Войти
                </Link>
              </Empty>
            ) : flows.state === "error" ? (
              <Empty>
                Не получилось загрузить потоки.{" "}
                <button type="button" onClick={() => void reload()} className="font-semibold underline">
                  Повторить
                </button>
              </Empty>
            ) : !flows.data.length ? (
              <Empty>Потоков пока нет. Первый появится здесь, как только вы его начнёте.</Empty>
            ) : (
              <FlowList items={flows.data.slice(0, 6)} onOpen={openFlow} className="sm:grid-cols-2 2xl:grid-cols-3" />
            )}
          </Tool>

          <Tool id="creative" className="xl:col-span-4" href="/studio/free" action="Открыть" onAbout={about} tint="linear-gradient(160deg,#EDE7FD 0%,#F8F6FD 70%)" preview={<CreativePreview />} previewHeight="min-h-[400px]" />

          <Tool id="seo" className="xl:col-span-6" href="/studio/descriptions" action="Открыть" onAbout={about} tint="linear-gradient(160deg,#DFF6EC 0%,#F6FBF8 70%)" preview={<SeoPreview />}>
            <HistoryHead title="Ваши описания" total={seo.length} onAll={seo.length ? () => setDialog({ kind: "seo" }) : undefined} />
            {seo.length ? <SeoList items={seo.slice(0, 3)} /> : <Empty>Каждое собранное описание сохранится здесь, и к нему можно будет вернуться.</Empty>}
          </Tool>

          <Tool id="brand" className="xl:col-span-6" href="/brand" action="Открыть" onAbout={about} tint="linear-gradient(160deg,#FFF0DC 0%,#FDF9F2 70%)" preview={<BrandPreview />}>
            <HistoryHead title="Ваш бренд" total={0} onAll={brand.data || names.length ? () => setDialog({ kind: "brand" }) : undefined} />
            {brand.state === "loading" ? (
              <Skeleton />
            ) : brand.state === "error" ? (
              <Empty>Не получилось загрузить бренд. Обновите страницу чуть позже.</Empty>
            ) : !brand.data && !names.length ? (
              <Empty>Название, палитра, стиль, тон и логотипы появятся здесь по мере работы.</Empty>
            ) : (
              <BrandFacts data={brand.data} names={names} />
            )}
          </Tool>

          <Tool id="reviews" className="xl:col-span-6" href="/studio/auto-replies" action="Открыть" onAbout={about} tint="linear-gradient(160deg,#E4EEFD 0%,#F6F9FE 70%)" preview={<ReviewsPreview />} previewHeight="min-h-[230px]" />

          <Tool id="unit" className="xl:col-span-6" href="/studio/unit-economics" action="Рассчитать" onAbout={about} tint="linear-gradient(160deg,#E2F5F8 0%,#F5FBFC 70%)" preview={<UnitPreview />} previewHeight="min-h-[230px]" />
        </div>
      </div>

      <AnimatePresence>
        {dialog?.kind === "flows" ? (
          <WorkshopDialog key="flows" wide title="История потоков" subtitle={`Всего ${flows.data.length}. Нажмите на поток, чтобы открыть его`} onClose={close}>
            <FlowList items={flows.data} onOpen={openFlow} className="sm:grid-cols-2 lg:grid-cols-3" />
          </WorkshopDialog>
        ) : null}
        {dialog?.kind === "seo" ? (
          <WorkshopDialog key="seo" wide title="Ваши описания" subtitle={`Всего ${seo.length}. Нажмите, чтобы открыть название, ключи и тексты`} onClose={close}>
            <SeoList items={seo} detailed />
          </WorkshopDialog>
        ) : null}
        {dialog?.kind === "brand" ? (
          <WorkshopDialog key="brand" wide title="Ваш бренд" subtitle={brand.data?.done ? "Бренд собран" : "Настройка в процессе"} onClose={close}>
            <BrandFacts data={brand.data} names={names} full />
            <Link href="/brand" className="mt-6 inline-flex h-12 items-center gap-2 rounded-full border border-[rgba(1,20,8,0.2)] px-6 text-[14.5px] font-bold hover:border-[#011408]">
              Открыть «Придумать бренд»
              <ArrowRight className="h-4 w-4" />
            </Link>
          </WorkshopDialog>
        ) : null}
        {aboutTool ? (
          <WorkshopDialog key="about" title={aboutTool.title} subtitle={aboutTool.short} onClose={close}>
            <dl className="space-y-4 text-[14.5px] leading-relaxed">
              <div>
                <dt className="font-bold">Что понадобится</dt>
                <dd className="mt-1 text-[#45564C]">{aboutTool.need}</dd>
              </div>
              <div>
                <dt className="font-bold">Что получите</dt>
                <dd className="mt-1 text-[#45564C]">{aboutTool.get}</dd>
              </div>
            </dl>
            <p className="mt-5 text-[14.5px] font-bold">Как это работает</p>
            <ol className="mt-3 space-y-3">
              {aboutTool.steps.map((step, i) => (
                <li key={step} className="flex gap-3 text-[14.5px] leading-relaxed text-[#45564C]">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[rgba(1,20,8,0.22)] text-[13px] font-semibold text-[#011408]">{i + 1}</span>
                  <span className="pt-0.5">{step}</span>
                </li>
              ))}
            </ol>
            {aboutTool.note ? <p className="mt-5 border-t border-[rgba(1,20,8,0.1)] pt-4 text-[13.5px] text-[#5B6B62]">{aboutTool.note}</p> : null}
          </WorkshopDialog>
        ) : null}
      </AnimatePresence>
    </Shell>
  );
}
