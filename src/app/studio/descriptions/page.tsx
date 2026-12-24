"use client";

import { ToolQuota } from "@/components/tariffs/tool-quota";
import { quotaChanged } from "@/lib/brand/creation-id";
import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowRight, Bold, Check, Copy, ImagePlus, Info, Loader2, Pencil, SmilePlus, X } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { checkStopWords, formatForCopy, getStopWordMessage, lightSanitizeDescriptionStream } from "@/lib/utils/marketplace-formatter";
import { descriptionToEditableHtml, editableHtmlToDescription, stripDescriptionMarkup } from "@/lib/utils/description-markup";
import { countKeyInText } from "@/lib/utils/seo-keys";
import { seoDescriptionWishes, takeHubCardSeed } from "@/lib/seller-hub/card-seed";
import { StudioLoginCta } from "@/components/auth/studio-login-cta";
import { FlowProductDescription } from "@/components/studio/ProductDescriptionDisplay";
import { HubVoiceButton } from "@/components/seller-hub/hub-voice-button";
import { hubSerif } from "@/components/seller-hub/hub-ui";
import { useStudioAuth } from "@/hooks/use-studio-auth";
import { createBrowserClient } from "@/lib/supabase/client";
import { readSeoHistory, saveSeoHistory } from "@/lib/workshop/history";

type DescriptionTextLength = "shorter" | "medium" | "longer";

interface DescriptionVariant {
  id: number;
  style: string;
  description: string;
  preview: string;
}

const TEXT_LENGTH_OPTIONS: { id: DescriptionTextLength; label: string; note: string }[] = [
  { id: "shorter", label: "Короче", note: "700–1100 знаков" },
  { id: "medium", label: "Авто", note: "до 2000, подходит для WB" },
  { id: "longer", label: "Длиннее", note: "2800–4000, для Ozon" },
];

const STYLE_LABELS: Record<number, string> = { 1: "Официальный", 2: "Продающий", 3: "Структура", 4: "Баланс" };

const EDITOR_STICKERS = ["✓", "★", "✨", "🔥", "❤️", "🎁", "👍", "⚡", "🌿", "💎", "📦", "🛡️", "🚀", "💯", "🎯", "🌟", "💪", "🛒", "📌", "🍀"] as const;

const PREFERENCE_CHIPS = ["С юмором", "Строго", "Для мам", "Стикеры/эмодзи", "Более официально", "С акцентами и списками", "Кратко, но с характеристиками", "Сделай упор на подарок", "Для подарка", "Универсально"];

const WB_CHAR_LIMIT = 2000;
const OZON_CHAR_LIMIT = 5500;
const OZON_CHAR_SOFT = 5000;

const GEN_STEPS = ["Подбираю поисковые запросы покупателей", "Пишу четыре варианта текста", "Вплетаю ключи и проверяю длину", "Придумываю названия для карточки"];

const FRAME = "rounded-[26px] border border-[rgba(1,20,8,0.22)] bg-white";
const mono = { fontFamily: "var(--font-geist-mono), ui-monospace, monospace", fontVariantNumeric: "tabular-nums", letterSpacing: "-0.05em" } as const;

function computeQuality(text: string) {
  const plain = stripDescriptionMarkup(text);
  const issues = checkStopWords(lightSanitizeDescriptionStream(plain));
  const charCount = plain.length;
  const words = plain.split(/\s+/).filter(Boolean).length;
  const lengthPenalty = charCount > OZON_CHAR_LIMIT ? 35 : charCount > OZON_CHAR_SOFT ? 12 : charCount > WB_CHAR_LIMIT ? 18 : 0;
  const score = Math.max(0, 100 - lengthPenalty - Math.min(issues.length * 5, 30));
  return { issues, charCount, words, score };
}

const chipIsActive = (preferences: string, chip: string) => preferences.toLowerCase().includes(chip.toLowerCase());

/** Уменьшаем фото перед отправкой: ИИ читает его так же хорошо, а запрос уходит быстрее. */
async function compressPhoto(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("canvas");
  ctx.fillStyle = "#fff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL("image/jpeg", 0.86);
}

async function writeClipboard(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    try {
      const area = document.createElement("textarea");
      area.value = text;
      area.setAttribute("readonly", "");
      area.style.position = "fixed";
      area.style.left = "-9999px";
      document.body.appendChild(area);
      area.select();
      const ok = document.execCommand("copy");
      document.body.removeChild(area);
      return ok;
    } catch {
      return false;
    }
  }
}

function Panel({ title, hint, action, children, className = "" }: { title?: string; hint?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`${FRAME} min-w-0 p-5 sm:p-6 ${className}`}>
      {title ? (
        <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-[19px] font-semibold tracking-[-0.02em] text-[#011408]">{title}</h2>
            {hint ? <p className="mt-1 text-[13px] leading-snug text-[#5B6B62]">{hint}</p> : null}
          </div>
          {action}
        </div>
      ) : null}
      {children}
    </section>
  );
}

function HowItWorks({ onClose }: { onClose: () => void }) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const steps = [
    ["Расскажите о товаре", "Название, по желанию фото и пожелания. С фото берём цвет, форму и надписи."],
    ["Получите ключи и тексты", "Подбираем запросы, по которым такой товар вероятнее всего ищут, и пишем четыре варианта с этими словами."],
    ["Выберите и поправьте", "Переключайте стили, правьте прямо в тексте или напишите, что изменить."],
    ["Скопируйте в карточку", "Название и описание копируются отдельно, служебная подсветка при этом убирается."],
  ];

  return (
    <motion.div className="fixed inset-0 z-[90] flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <button type="button" aria-label="Закрыть" className="absolute inset-0 bg-[#011408]/45" onClick={onClose} />
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="how-title"
        initial={{ y: 16, scale: 0.98 }}
        animate={{ y: 0, scale: 1 }}
        exit={{ y: 10, scale: 0.98 }}
        className="relative max-h-[90vh] w-full max-w-[640px] overflow-y-auto rounded-[28px] bg-white p-6 shadow-[0_40px_90px_-30px_rgba(1,20,8,0.55)] sm:p-8"
      >
        <div className="flex items-start justify-between gap-4">
          <h2 id="how-title" className="text-[26px] font-semibold tracking-tight text-[#011408]" style={hubSerif}>
            Как это работает
          </h2>
          <button type="button" onClick={onClose} aria-label="Закрыть" className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-[rgba(1,20,8,0.06)] hover:bg-[rgba(1,20,8,0.12)]">
            <X className="h-5 w-5" />
          </button>
        </div>
        <ol className="mt-6 space-y-5">
          {steps.map(([title, text], i) => (
            <li key={title} className="flex gap-4">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[rgba(1,20,8,0.22)] text-[14px] font-semibold text-[#011408]">{i + 1}</span>
              <div>
                <p className="text-[16px] font-bold text-[#011408]">{title}</p>
                <p className="mt-1 text-[14px] leading-relaxed text-[#45564C]">{text}</p>
              </div>
            </li>
          ))}
        </ol>
        <p className="mt-6 border-t border-[rgba(1,20,8,0.1)] pt-4 text-[13px] leading-relaxed text-[#5B6B62]">
          Ключи — предположительные запросы покупателей, а не статистика маркетплейса. Перед публикацией проверьте факты о товаре.
        </p>
        <button type="button" onClick={onClose} className="mt-5 h-12 w-full rounded-full border border-[rgba(1,20,8,0.22)] text-[15px] font-bold text-[#011408] transition-colors hover:border-[#011408]">
          Понятно
        </button>
      </motion.div>
    </motion.div>
  );
}

function Generating() {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = window.setInterval(() => setStep((s) => Math.min(GEN_STEPS.length - 1, s + 1)), 6000);
    return () => window.clearInterval(id);
  }, []);
  return (
    <Panel className="flex min-h-[560px] flex-col items-center justify-center">
      <div className="mx-auto w-full max-w-md py-6" role="status" aria-live="polite">
        <p className="text-center text-[22px] font-semibold text-[#011408]" style={hubSerif}>
          Собираю описание
        </p>
        <p className="mt-1 text-center text-[13.5px] text-[#5B6B62]">Обычно это занимает до минуты</p>
        <ul className="mt-7 space-y-3">
          {GEN_STEPS.map((label, i) => (
            <li key={label} className={`flex items-center gap-3 rounded-[16px] border px-4 py-3 text-[14.5px] ${i === step ? "border-[#A5E83A] bg-[#F3FBE4] font-semibold text-[#011408]" : "border-[rgba(1,20,8,0.1)] text-[#5B6B62]"}`}>
              <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full ${i < step ? "bg-[#B9FF4B]" : "bg-[rgba(1,20,8,0.06)]"}`}>
                {i < step ? <Check className="h-3.5 w-3.5" strokeWidth={3} /> : i === step ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : null}
              </span>
              {label}
            </li>
          ))}
        </ul>
      </div>
    </Panel>
  );
}

export default function SeoDescriptionsPage() {
  const router = useRouter();
  const { isLoggedIn, authReady, loginHref } = useStudioAuth("/studio/descriptions");
  const photoInputRef = useRef<HTMLInputElement | null>(null);
  const editorRef = useRef<HTMLDivElement | null>(null);

  const [productName, setProductName] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [userPreferences, setUserPreferences] = useState("");
  const [textLength, setTextLength] = useState<DescriptionTextLength>("medium");
  const [showHowItWorks, setShowHowItWorks] = useState(false);

  const [isGenerating, setIsGenerating] = useState(false);
  const [variants, setVariants] = useState<DescriptionVariant[]>([]);
  const [activeId, setActiveId] = useState<number | null>(null);
  const [seoKeywords, setSeoKeywords] = useState<string[]>([]);
  const [titles, setTitles] = useState<string[]>([]);
  const [allKeys, setAllKeys] = useState(false);
  const [userId, setUserId] = useState<string | null>(null);
  const [historyId, setHistoryId] = useState<string | null>(null);

  // Аккаунт нужен, чтобы история была своей у каждого; ?h=… открывает сохранённое описание из Мастерской.
  useEffect(() => {
    let mounted = true;
    createBrowserClient()
      .auth.getSession()
      .then(({ data: { session } }) => {
        const id = session?.user?.id;
        if (!mounted || !id) return;
        setUserId(id);
        const wanted = new URLSearchParams(window.location.search).get("h");
        const item = wanted ? readSeoHistory(id).find((x) => x.id === wanted) : null;
        if (!item) return;
        setHistoryId(item.id);
        setProductName(item.productName);
        setVariants(item.variants);
        setActiveId(item.variants.find((v) => v.id === 2)?.id ?? item.variants[0]?.id ?? null);
        setSeoKeywords(item.seoKeywords);
        setTitles(item.titles);
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, []);

  // Каждая сборка и каждая правка сохраняются в истории Мастерской.
  useEffect(() => {
    if (!userId || !historyId || !variants.length) return;
    const old = readSeoHistory(userId).find((x) => x.id === historyId);
    saveSeoHistory(userId, { id: historyId, at: old?.at ?? new Date().toISOString(), productName: old?.productName ?? productName.trim(), variants, seoKeywords, titles });
  }, [userId, historyId, variants, seoKeywords, titles, productName]);
  const [error, setError] = useState<string | null>(null);
  const [editInstructions, setEditInstructions] = useState("");
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [copied, setCopied] = useState<string | null>(null);
  const [isEditing, setIsEditing] = useState(false);
  const [showStickerPicker, setShowStickerPicker] = useState(false);
  const [editorHtmlSeed, setEditorHtmlSeed] = useState("");
  const [editorEpoch, setEditorEpoch] = useState(0);

  // Переход из Seller Hub («Собрать SEO-описание»): подставляем название, текущее описание и недостающие ключи.
  useEffect(() => {
    let cancelled = false;
    void Promise.resolve().then(() => {
      if (cancelled) return;
      const seed = takeHubCardSeed();
      if (!seed) return;
      setProductName((prev) => prev || seed.title);
      setUserPreferences((prev) => prev || seoDescriptionWishes(seed));
    });
    return () => {
      cancelled = true;
    };
  }, []);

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

  const active = variants.find((v) => v.id === activeId) ?? variants[0] ?? null;
  const activeText = active?.description ?? "";
  const quality = useMemo(() => (activeText ? computeQuality(activeText) : null), [activeText]);
  const keyStats = useMemo(() => seoKeywords.map((key) => ({ key, count: countKeyInText(stripDescriptionMarkup(activeText), key) })), [seoKeywords, activeText]);
  const usedKeys = keyStats.filter((k) => k.count > 0).length;

  const wantsStickers = () => /стикер|эмодзи/i.test(userPreferences);

  const handlePhotoChange = async (file: File | null) => {
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Это не картинка. Выберите фото в формате JPG, PNG или WebP.");
      return;
    }
    try {
      setPhotoUrl(await compressPhoto(file));
      setError(null);
    } catch {
      setError("Не получилось открыть это фото. Попробуйте другое.");
    }
  };

  const togglePreferenceChip = (chip: string) => {
    const lower = chip.toLowerCase();
    const current = userPreferences.trim();
    if (chipIsActive(current, chip)) {
      setUserPreferences(
        current
          .split(/,\s*/)
          .map((p) => p.trim())
          .filter((p) => p && p.toLowerCase() !== lower)
          .join(", ")
      );
      return;
    }
    if (current && !current.endsWith(".") && !current.endsWith(",")) setUserPreferences(`${current}, ${lower}`);
    else setUserPreferences(`${current}${current ? " " : ""}${lower}`);
  };

  const handleGenerate = async () => {
    if (!authReady || !isLoggedIn) {
      router.push(loginHref);
      return;
    }
    if (!productName.trim()) {
      setError("Напишите название товара.");
      return;
    }
    setIsGenerating(true);
    setError(null);
    setIsEditing(false);
    setShowStickerPicker(false);
    setEditInstructions("");
    try {
      const response = await fetch("/api/generate-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_name: productName.trim(),
          photo_url: photoUrl,
          user_preferences: userPreferences.trim(),
          selected_blocks: [],
          wants_stickers: wantsStickers(),
          text_length: textLength,
          mark_highlights: false,
        }),
      });
      if (response.status === 401) {
        router.push(loginHref);
        return;
      }
      const data = await response.json().catch(() => null);
      if (!response.ok || !data?.success || !data.variants?.length) {
        setError("Описание сейчас не собралось. Нажмите кнопку ещё раз через минуту.");
        return;
      }
      setVariants(data.variants);
      setActiveId(data.variants.find((v: DescriptionVariant) => v.id === 2)?.id ?? data.variants[0].id);
      setSeoKeywords(Array.isArray(data.seo_keywords) ? data.seo_keywords : []);
      setTitles(Array.isArray(data.titles) ? data.titles : []);
      setHistoryId(`seo-${Date.now()}`);
    } catch {
      setError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      quotaChanged();
      setIsGenerating(false);
    }
  };

  const replaceText = (id: number, next: string) =>
    setVariants((prev) => prev.map((v) => (v.id === id ? { ...v, description: next, preview: next.slice(0, 150) + (next.length > 150 ? "…" : "") } : v)));

  /** Сохраняет правки из редактора и возвращает актуальный текст. */
  const flushEditor = (): string => {
    if (!active) return "";
    if (!isEditing || !editorRef.current) return active.description;
    const next = editableHtmlToDescription(editorRef.current.innerHTML);
    setIsEditing(false);
    setShowStickerPicker(false);
    if (!next.trim()) return active.description;
    replaceText(active.id, next);
    return next;
  };

  const handleRegenerate = async () => {
    if (!authReady || !isLoggedIn) {
      router.push(loginHref);
      return;
    }
    if (!active || !editInstructions.trim()) return;
    const targetId = active.id;
    const currentText = flushEditor();
    setIsRegenerating(true);
    setError(null);
    try {
      const response = await fetch("/api/generate-description", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          product_name: productName.trim(),
          photo_url: null,
          user_preferences: userPreferences.trim(),
          selected_blocks: [],
          current_description: currentText,
          edit_instructions: editInstructions.trim(),
          wants_stickers: wantsStickers(),
          selected_style: targetId,
          text_length: textLength,
          mark_highlights: false,
          seo_keywords: seoKeywords,
        }),
      });
      const data = await response.json().catch(() => null);
      if (data?.success && data.description) {
        replaceText(targetId, String(data.description));
        setEditInstructions("");
      } else setError("Переделать не получилось. Попробуйте ещё раз через минуту.");
    } catch {
      setError("Нет связи с сервером. Проверьте интернет и попробуйте ещё раз.");
    } finally {
      setIsRegenerating(false);
    }
  };

  const copy = async (text: string, mark: string) => {
    if (!(await writeClipboard(text))) {
      setError("Браузер не дал скопировать. Выделите текст и скопируйте вручную.");
      return;
    }
    setCopied(mark);
    window.setTimeout(() => setCopied((c) => (c === mark ? null : c)), 2200);
  };

  const toggleEdit = () => {
    if (isEditing) {
      flushEditor();
      return;
    }
    setEditorHtmlSeed(descriptionToEditableHtml(activeText));
    setEditorEpoch((n) => n + 1);
    setIsEditing(true);
  };

  const execInEditor = (command: "bold" | "insertText", value?: string) => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus();
    if (!document.execCommand(command, false, value) && value) editor.append(document.createTextNode(value));
  };

  /**
   * Переход в Поток с этим же товаром: фото и название уже подставлены, там остаётся нажать «Продолжить».
   * Прошлую незаконченную карточку Потока отвязываем, иначе он восстановил бы её вместо новой.
   */
  const openFlow = () => {
    const name = productName.trim();
    try {
      localStorage.removeItem("karto_session_id");
      localStorage.removeItem("karto_session_is_demo");
      localStorage.setItem(
        "understandingPageState",
        JSON.stringify(
          photoUrl
            ? { selectedMethod: "photo", isExpanded: true, photoDataUrl: photoUrl, productName: name, analysisResult: { names: [name] }, selectedNameIndex: 0 }
            : { selectedMethod: "name", isExpanded: true, productName: name }
        )
      );
    } catch {
      /* хранилище переполнено или недоступно: Поток просто откроется пустым */
    }
    router.push("/studio/understanding");
  };

  const hasResults = variants.length > 0;
  const generateDisabled = isGenerating || !productName.trim();

  return (
    <div className="min-h-screen bg-white text-[#011408]" style={{ WebkitFontSmoothing: "antialiased" }}>
      <div className="w-full px-4 pb-16 pt-3 sm:px-6">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-3 border-b border-[rgba(1,20,8,0.1)] pb-3">
          <div className="flex min-w-0 items-center gap-4">
            <Link href="/" aria-label="На главную KARTO" className="shrink-0">
              <Image src="/karto-assets/karto-logo-primary.svg" alt="KARTO" width={190} height={52} className="h-9 w-auto sm:h-12" unoptimized />
            </Link>
            <span className="h-9 w-px shrink-0 bg-[rgba(1,20,8,0.14)]" aria-hidden />
            <h1 className="text-[clamp(1.35rem,2.4vw,2.25rem)] font-semibold leading-none tracking-tight" style={hubSerif}>
              SEO-описания
            </h1>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={() => setShowHowItWorks(true)} className="inline-flex items-center gap-1.5 rounded-full border border-[rgba(1,20,8,0.16)] px-4 py-2 text-sm font-semibold transition-colors hover:border-[#011408]">
              <Info className="h-4 w-4" />
              <span className="hidden sm:inline">Как это работает</span>
              <span className="sm:hidden">Помощь</span>
            </button>
            <BackToWorkshop />
          </div>
        </div>

        <div className="grid items-start gap-5 lg:grid-cols-[minmax(360px,440px)_minmax(0,1fr)]">
          {/* Ввод */}
          <Panel className="!p-4 sm:!p-5 lg:sticky lg:top-3">
            <label htmlFor="seo-name" className="mb-2 block text-[17px] font-bold">
              Название товара
            </label>
            <div className="relative">
              <textarea
                id="seo-name"
                value={productName}
                rows={2}
                maxLength={200}
                onChange={(e) => setProductName(e.target.value.replace(/\n/g, " "))}
                placeholder="Например: ведро строительное пластиковое 12 л, 5 шт"
                className="block w-full resize-none rounded-[16px] border border-[rgba(1,20,8,0.18)] px-4 py-3 text-[18px] font-semibold leading-snug outline-none transition-shadow placeholder:font-normal placeholder:text-[#8B988F] focus:border-[#579400] focus:shadow-[0_0_0_3px_rgba(185,255,75,0.45)]"
              />
            </div>

            <input ref={photoInputRef} type="file" accept="image/jpeg,image/png,image/webp" className="hidden" onChange={(e) => { void handlePhotoChange(e.target.files?.[0] ?? null); e.target.value = ""; }} />
            <div className="mt-2 flex items-center gap-3 rounded-[16px] border-[1.5px] border-dashed border-[#0EA5C666] bg-[#0EA5C60D] p-2">
              <button type="button" onClick={() => photoInputRef.current?.click()} className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-[14px] bg-[#0EA5C6] text-white" aria-label="Добавить фото товара">
                {photoUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={photoUrl} alt="Фото товара" className="h-full w-full object-cover" />
                ) : (
                  <ImagePlus className="h-6 w-6" />
                )}
              </button>
              <div className="min-w-0 flex-1">
                <button type="button" onClick={() => photoInputRef.current?.click()} className="text-[16px] font-bold">
                  {photoUrl ? "Заменить фото" : "Добавить фото"}
                </button>
                <p className="text-[13.5px] leading-snug text-[#5B6B62]">Необязательно. Возьмём с него цвет, форму и надписи.</p>
              </div>
              {photoUrl ? (
                <button type="button" onClick={() => setPhotoUrl(null)} aria-label="Убрать фото" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full hover:bg-black/[0.06]">
                  <X className="h-4 w-4" />
                </button>
              ) : null}
            </div>

            <label htmlFor="seo-wishes" className="mb-2 mt-4 block text-[17px] font-bold">
              Что важно сказать
            </label>
            <div className="relative">
              <textarea
                id="seo-wishes"
                value={userPreferences}
                rows={3}
                maxLength={2000}
                onChange={(e) => setUserPreferences(e.target.value)}
                placeholder="Факты о товаре, стиль, аудитория. Например: есть ручка, материал полипропилен, для стройки и дачи."
                className="block w-full resize-y rounded-[18px] border border-[rgba(1,20,8,0.18)] px-4 pb-14 pt-3 text-[16px] leading-relaxed outline-none transition-shadow placeholder:text-[#8B988F] focus:border-[#579400] focus:shadow-[0_0_0_3px_rgba(185,255,75,0.45)]"
              />
              <HubVoiceButton value={userPreferences} onChange={setUserPreferences} maxLength={2000} size={40} className="absolute bottom-2.5 right-2.5" />
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {PREFERENCE_CHIPS.map((chip) => {
                const on = chipIsActive(userPreferences, chip);
                return (
                  <button key={chip} type="button" aria-pressed={on} onClick={() => togglePreferenceChip(chip)} className={`rounded-full border px-3 py-1 text-[13px] font-medium transition-colors ${on ? "border-[#A5E83A] bg-[#E5FBD0]" : "border-[rgba(1,20,8,0.16)] hover:border-[rgba(1,20,8,0.4)]"}`}>
                    {chip}
                  </button>
                );
              })}
            </div>

            <p className="mb-2 mt-4 text-[17px] font-bold">Длина</p>
            <div role="radiogroup" aria-label="Длина текста" className="grid grid-cols-3 gap-2">
              {TEXT_LENGTH_OPTIONS.map((opt) => {
                const on = textLength === opt.id;
                return (
                  <button key={opt.id} type="button" role="radio" aria-checked={on} onClick={() => setTextLength(opt.id)} className={`rounded-[14px] border px-2 py-1.5 text-center transition-colors ${on ? "border-[#A5E83A] bg-[#E5FBD0]" : "border-[rgba(1,20,8,0.14)] hover:border-[rgba(1,20,8,0.36)]"}`}>
                    <span className="block text-[15.5px] font-bold">{opt.label}</span>
                    <span className="mt-0.5 block text-[12px] leading-tight text-[#5B6B62]">{opt.note}</span>
                  </button>
                );
              })}
            </div>

            {error ? (
              <p role="alert" className="mt-4 rounded-[14px] bg-[#FFF5DF] px-4 py-3 text-[13.5px] text-[#6B4600]">
                {error}
              </p>
            ) : null}

            <div className="mt-3">
              {!authReady ? (
                <button type="button" disabled className="h-14 w-full rounded-full bg-[#F0F3EC] text-[16px] font-semibold text-[#011408]/40">
                  Проверяем вход…
                </button>
              ) : !isLoggedIn ? (
                <StudioLoginCta href={loginHref} variant="lime" className="w-full" />
              ) : (
                <button type="button" onClick={() => void handleGenerate()} disabled={generateDisabled} className="inline-flex h-14 w-full items-center justify-center gap-2.5 rounded-full bg-[#B9FF4B] text-[18px] font-bold shadow-[0_16px_30px_-18px_rgba(87,148,0,0.9)] transition hover:brightness-[0.95] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none">
                  {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
                  {isGenerating ? "Собираю…" : hasResults ? "Собрать заново" : "Собрать описание"}
                </button>
              )}
              <ToolQuota tool="seo" className="mt-2.5" />
            </div>
          </Panel>

          {/* Результат */}
          <main className="min-w-0">
            {isGenerating ? (
              <Generating />
            ) : !hasResults || !active ? (
              <Panel className="flex min-h-[560px] flex-col justify-center">
                <div className="mx-auto w-full max-w-[860px] py-4 text-center">
                  <p className="text-[26px] font-semibold tracking-tight" style={hubSerif}>
                    Здесь соберётся ваша карточка
                  </p>
                  <p className="mt-2 text-[14.5px] text-[#5B6B62]">Заполните название слева и нажмите «Собрать описание».</p>
                  <div className="mt-8 grid gap-3 text-left sm:grid-cols-3">
                    {[
                      { title: "Название для карточки", text: "Три варианта до 60 знаков с главными запросами.", color: "#4F5BEA" },
                      { title: "Поисковые ключи", text: "До 12 запросов и видно, какие из них есть в тексте.", color: "#10B981" },
                      { title: "Четыре описания", text: "Официальное, продающее, по разделам и сбалансированное.", color: "#F97316" },
                    ].map((b) => (
                      <div key={b.title} className="rounded-[20px] border p-5" style={{ borderColor: `${b.color}55`, background: `linear-gradient(165deg, ${b.color}1A 0%, #fff 70%)` }}>
                        <span className="block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: b.color }} />
                        <p className="mt-3 text-[15.5px] font-bold">{b.title}</p>
                        <p className="mt-1.5 text-[13px] leading-relaxed text-[#5B6B62]">{b.text}</p>
                      </div>
                    ))}
                  </div>
                </div>
              </Panel>
            ) : (
              <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_340px]">
                <section className={`${FRAME} min-w-0 overflow-hidden`}>
                  <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[rgba(1,20,8,0.1)] px-4 py-3 sm:px-6">
                    <div role="tablist" aria-label="Стиль описания" className="flex max-w-full flex-wrap gap-1 rounded-[20px] bg-[#F3F5F0] p-1">
                      {variants.map((v) => {
                        const on = v.id === active.id;
                        return (
                          <button
                            key={v.id}
                            type="button"
                            role="tab"
                            aria-selected={on}
                            onClick={() => {
                              flushEditor();
                              setActiveId(v.id);
                            }}
                            className="relative rounded-full px-4 py-2 text-[14px] font-semibold"
                          >
                            {on ? <motion.span layoutId="seo-style" className="absolute inset-0 rounded-full bg-white shadow-[0_0_0_1.5px_#A5E83A]" aria-hidden /> : null}
                            <span className={`relative ${on ? "text-[#011408]" : "text-[#5B6B62]"}`}>{STYLE_LABELS[v.id] ?? v.style}</span>
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex items-center gap-2">
                      <button type="button" onClick={toggleEdit} className="inline-flex h-11 items-center gap-1.5 rounded-full border border-[rgba(1,20,8,0.18)] px-4 text-[13.5px] font-semibold hover:border-[#011408]">
                        {isEditing ? <Check className="h-4 w-4" /> : <Pencil className="h-4 w-4" />}
                        {isEditing ? "Сохранить" : "Редактировать"}
                      </button>
                      <button type="button" onClick={() => void copy(formatForCopy(flushEditor()), "text")} className="inline-flex h-11 items-center gap-1.5 rounded-full bg-[#B9FF4B] px-6 text-[14.5px] font-bold hover:bg-[#A8F032]">
                        {copied === "text" ? <Check className="h-4 w-4" strokeWidth={3} /> : <Copy className="h-4 w-4" />}
                        {copied === "text" ? "Скопировано" : "Копировать описание"}
                      </button>
                    </div>
                  </div>

                  <div className="px-5 py-6 sm:px-10 sm:py-9">
                    {copied === "text" ? (
                      <p role="status" className="mb-5 rounded-[14px] bg-[#F5F7F2] px-4 py-3 text-[13px] leading-snug text-[#3E4C3F]">
                        Описание в буфере обмена, с абзацами и списками. В Ozon оформление видно в превью после «Завершить создание», на Wildberries сразу.
                      </p>
                    ) : null}
                    {quality && quality.issues.length > 0 ? (
                      <div className="mb-5 rounded-[14px] bg-[#FFF5DF] px-4 py-3 text-[13px] text-[#6B4600]">
                        {quality.issues.slice(0, 3).map((issue, i) => (
                          <p key={i}>
                            <strong>«{issue.word}»</strong>: {getStopWordMessage(issue.category)}
                          </p>
                        ))}
                      </div>
                    ) : null}

                    {isEditing ? (
                      <>
                        <div className="mb-3 flex flex-wrap items-center gap-1.5">
                          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execInEditor("bold")} className="flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(1,20,8,0.16)]" aria-label="Жирный">
                            <Bold className="h-4 w-4" />
                          </button>
                          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => setShowStickerPicker((v) => !v)} aria-expanded={showStickerPicker} className="inline-flex h-9 items-center gap-1.5 rounded-full border border-[rgba(1,20,8,0.16)] px-3 text-[12.5px] font-semibold">
                            <SmilePlus className="h-4 w-4" />
                            Стикеры
                          </button>
                          {showStickerPicker
                            ? EDITOR_STICKERS.map((s) => (
                                <button key={s} type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => execInEditor("insertText", s)} className="flex h-9 w-9 items-center justify-center rounded-full border border-[rgba(1,20,8,0.12)] text-lg hover:bg-[#F3FBE4]" aria-label={`Вставить ${s}`}>
                                  {s}
                                </button>
                              ))
                            : null}
                        </div>
                        <div key={`seo-editor-${editorEpoch}`} ref={editorRef} contentEditable suppressContentEditableWarning dangerouslySetInnerHTML={{ __html: editorHtmlSeed }} className="seo-desc-editor min-h-[240px] rounded-[18px] border border-[#A5E83A] p-5 text-[18px] leading-[1.75] outline-none" />
                      </>
                    ) : (
                      <FlowProductDescription text={activeText} tone="reading" />
                    )}
                  </div>

                  {!isEditing ? (
                    <div className="border-t border-[rgba(1,20,8,0.1)] bg-[#FAFBF8] px-4 py-3 sm:px-6">
                      <div className="flex items-center gap-2">
                        <input
                          type="text"
                          value={editInstructions}
                          onChange={(e) => setEditInstructions(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === "Enter") {
                              e.preventDefault();
                              void handleRegenerate();
                            }
                          }}
                          placeholder="Что изменить? Например: убери раздел про дачу"
                          aria-label="Что изменить в описании"
                          className="h-12 min-w-0 flex-1 rounded-full border border-[rgba(1,20,8,0.16)] bg-white px-4 text-[14.5px] outline-none focus:border-[#579400] focus:shadow-[0_0_0_3px_rgba(185,255,75,0.45)]"
                        />
                        <HubVoiceButton value={editInstructions} onChange={setEditInstructions} size={44} />
                        <button type="button" onClick={() => void handleRegenerate()} disabled={!editInstructions.trim() || isRegenerating} className="inline-flex h-12 shrink-0 items-center gap-1.5 rounded-full border border-[rgba(1,20,8,0.2)] bg-white px-5 text-[14px] font-bold hover:border-[#579400] hover:bg-[#F3FBE4] disabled:opacity-40">
                          {isRegenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                          Переделать
                        </button>
                      </div>
                    </div>
                  ) : null}
                </section>

                <div className="min-w-0 space-y-4">
                  {titles.length ? (
                    <Panel title="Название" hint="Нажмите, чтобы скопировать">
                      <ul className="space-y-2">
                        {titles.map((title, i) => (
                          <li key={title}>
                            <button type="button" onClick={() => void copy(title, `title-${i}`)} className="group flex w-full items-start gap-2.5 rounded-[16px] border border-[rgba(1,20,8,0.14)] px-3.5 py-3 text-left transition-colors hover:border-[#A5E83A] hover:bg-[#F6FCEB]">
                              <span className="min-w-0 flex-1 break-words text-[14.5px] font-semibold leading-snug">{title}</span>
                              <span className="mt-0.5 shrink-0 text-[#5B6B62]">{copied === `title-${i}` ? <Check className="h-4 w-4 text-[#067A55]" strokeWidth={3} /> : <Copy className="h-4 w-4" />}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    </Panel>
                  ) : null}

                  {seoKeywords.length ? (
                    <Panel title="Ключи в тексте" hint="Предположительные запросы покупателей">
                      <p className="flex items-baseline gap-2">
                        <span className="text-[34px] font-semibold leading-none" style={mono}>
                          {usedKeys}
                        </span>
                        <span className="text-[13.5px] text-[#5B6B62]">из {seoKeywords.length} есть в этом варианте</span>
                      </p>
                      <div className="mt-2.5 h-2 overflow-hidden rounded-full bg-[rgba(1,20,8,0.07)]" aria-hidden>
                        <div className="h-full rounded-full bg-[#10B981] transition-[width] duration-500" style={{ width: `${(usedKeys / seoKeywords.length) * 100}%` }} />
                      </div>
                      <ul className="mt-3 divide-y divide-[rgba(1,20,8,0.08)]">
                        {(allKeys ? keyStats : keyStats.slice(0, 5)).map((k, i) => (
                          <li key={k.key}>
                            <button type="button" onClick={() => void copy(k.key, `key-${i}`)} title="Скопировать запрос" className="flex w-full items-center gap-2.5 py-2 text-left text-[13.5px] hover:underline">
                              <span className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full ${k.count ? "bg-[#E6F7F0] text-[#067A55]" : "bg-[rgba(1,20,8,0.06)] text-[#8B988F]"}`} aria-label={k.count ? "есть в тексте" : "нет в тексте"}>
                                {k.count ? <Check className="h-3 w-3" strokeWidth={3} /> : <X className="h-3 w-3" />}
                              </span>
                              <span className="min-w-0 flex-1 break-words">{copied === `key-${i}` ? "Скопировано" : k.key}</span>
                            </button>
                          </li>
                        ))}
                      </ul>
                      <div className="mt-2 flex flex-wrap justify-between gap-2 text-[13px] font-semibold">
                        {keyStats.length > 5 ? (
                          <button type="button" onClick={() => setAllKeys((v) => !v)} aria-expanded={allKeys} className="underline underline-offset-4">
                            {allKeys ? "Свернуть" : `Показать все ${keyStats.length}`}
                          </button>
                        ) : null}
                        <button type="button" onClick={() => void copy(seoKeywords.join(", "), "keys")} className="underline underline-offset-4">
                          {copied === "keys" ? "Скопировано" : "Скопировать все"}
                        </button>
                      </div>
                    </Panel>
                  ) : null}

                  {quality ? (
                    <Panel title="Проверка текста">
                      <div className="grid grid-cols-2 gap-2">
                        {[
                          { label: "Оценка", value: `${quality.score}%`, ok: quality.score >= 85 },
                          { label: "Стоп-слова", value: quality.issues.length ? String(quality.issues.length) : "Нет", ok: !quality.issues.length },
                          { label: `WB, до ${WB_CHAR_LIMIT}`, value: quality.charCount <= WB_CHAR_LIMIT ? "Влезает" : "Длиннее", ok: quality.charCount <= WB_CHAR_LIMIT },
                          { label: `Ozon, до ${OZON_CHAR_LIMIT}`, value: quality.charCount <= OZON_CHAR_LIMIT ? "Влезает" : "Длиннее", ok: quality.charCount <= OZON_CHAR_LIMIT },
                        ].map((cell) => (
                          <div key={cell.label} className={`rounded-[16px] border px-3.5 py-3 ${cell.ok ? "border-[#10B98140] bg-[#F1FAF6]" : "border-[#F2B13466] bg-[#FFF8E8]"}`}>
                            <p className="text-[12px] text-[#5B6B62]">{cell.label}</p>
                            <p className={`mt-1 text-[18px] font-bold leading-tight ${cell.ok ? "text-[#067A55]" : "text-[#8A5A00]"}`}>{cell.value}</p>
                          </div>
                        ))}
                      </div>
                      <p className="mt-3 text-[13px] text-[#5B6B62]">
                        {quality.charCount.toLocaleString("ru-RU")} знаков, {quality.words.toLocaleString("ru-RU")} слов
                      </p>
                    </Panel>
                  ) : null}

                  <button type="button" onClick={openFlow} className="flex h-14 w-full items-center justify-center gap-2 rounded-full border border-[rgba(1,20,8,0.22)] text-[14.5px] font-bold transition-colors hover:border-[#579400] hover:bg-[#F3FBE4]">
                    Сделать полную карточку в Потоке
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            )}
          </main>
        </div>
      </div>

      <AnimatePresence>{showHowItWorks ? <HowItWorks onClose={() => setShowHowItWorks(false)} /> : null}</AnimatePresence>
    </div>
  );
}
