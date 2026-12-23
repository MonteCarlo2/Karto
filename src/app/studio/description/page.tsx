"use client";

import { ToolQuota } from "@/components/tariffs/tool-quota";
import { quotaChanged } from "@/lib/brand/creation-id";
import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { useState, useEffect, useRef, type ReactNode } from "react";
import { readHubCardSeed } from "@/lib/seller-hub/card-seed";
import { motion, AnimatePresence } from "framer-motion";
import { StageMenu } from "@/components/ui/stage-menu";
import { 
  FileText, 
  Check, 
  ChevronDown, 
  Loader2, 
  Sparkles, 
  Info,
  Star,
  List,
  Package,
  Users,
  Heart,
  Zap,
  X,
  Copy,
  Briefcase,
  Flame,
  FileText as FileTextIcon,
  Scale
} from "lucide-react";
import Image from "next/image";
import { GalleryProxiedImg } from "@/components/media/gallery-proxied-img";
import {
  GALLERY_REFERENCE_PROXY_MAX_WIDTH,
  GALLERY_THUMB_PROXY_MAX_WIDTH,
} from "@/lib/client/gallery-display-url";
import { useRouter } from "next/navigation";
import {
  checkStopWords,
  getStopWordMessage,
  formatForCopy,
  lightSanitizeDescriptionStream,
} from "@/lib/utils/marketplace-formatter";
import { StudioLoginCta } from "@/components/auth/studio-login-cta";
import { KartoLogoMark } from "@/components/ui/logo";
import { countKeyInText, markSeoKeys } from "@/lib/utils/seo-keys";
import { FlowProductDescription } from "@/components/studio/ProductDescriptionDisplay";
import { resolveFlowPhoto, resolveFlowProductName } from "@/lib/flow/flow-photo-cache";
import { DemoFlowBadge } from "@/components/studio/DemoFlowBadge";
import { useDemoFlowSession } from "@/lib/hooks/use-demo-flow-session";
import { useStudioAuth } from "@/hooks/use-studio-auth";
import { useToast } from "@/components/ui/toast";

// Статичный эффект рельефной бумаги (копируем из understanding)
function CanvasTexture({ patternAlpha = 12 }: { patternAlpha?: number }) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d", { alpha: true });
    if (!ctx) return;

    const canvasSize = 512;

    const resize = () => {
      if (!canvas) return;
      canvas.width = canvasSize;
      canvas.height = canvasSize;
      canvas.style.width = "100vw";
      canvas.style.height = "100vh";
    };

    const drawTexture = () => {
      const imageData = ctx.createImageData(canvasSize, canvasSize);
      const data = imageData.data;
      
      for (let y = 0; y < canvasSize; y++) {
        for (let x = 0; x < canvasSize; x++) {
          const index = (y * canvasSize + x) * 4;
          const noise = Math.random() * 0.4 + 0.6;
          const value = Math.floor(noise * 255);
          
          data[index] = value;
          data[index + 1] = value;
          data[index + 2] = value;
          data[index + 3] = patternAlpha;
        }
      }
      
      ctx.putImageData(imageData, 0, 0);
    };

    resize();
    drawTexture();

    const handleResize = () => {
      resize();
      drawTexture();
    };

    window.addEventListener("resize", handleResize);
    return () => window.removeEventListener("resize", handleResize);
  }, [patternAlpha]);

  return (
    <canvas
      ref={canvasRef}
      className="pointer-events-none fixed inset-0"
      style={{ 
        imageRendering: "crisp-edges",
        mixBlendMode: "multiply",
        opacity: 0.4,
        zIndex: 0,
      }}
    />
  );
}

interface DescriptionVariant {
  id: number;
  style: string;
  description: string;
  preview: string;
  /** SEO-ключи, с которыми собран текст */
  seo_keywords?: string[];
}

// Иконки и названия для стилей
const STYLE_CONFIG = {
  1: { icon: Briefcase, label: "Официальный", emoji: "👔" },
  2: { icon: Flame, label: "Продающий", emoji: "🔥" },
  3: { icon: FileTextIcon, label: "Структурированный", emoji: "📋" },
  4: { icon: Scale, label: "Сбалансированный", emoji: "⚖️" },
};

const AVAILABLE_BLOCKS = [
  { name: "Преимущества", icon: Star },
  { name: "Характеристики", icon: List },
  { name: "Комплектация", icon: Package },
  { name: "Для кого / сценарии использования", icon: Users },
  { name: "Уход / рекомендации", icon: Heart },
  { name: "Дополнительные акценты", icon: Zap },
];

// Подсказки-чипсы для поля ввода
const PREFERENCE_CHIPS = [
  "С юмором",
  "Строго",
  "Для мам",
  "Стикеры/эмодзи",
  "Более официально",
  "С акцентами и списками",
  "Кратко, но с характеристиками",
  "Сделай упор на подарок",
  "Для подарка",
  "Универсально",
];

export default function DescriptionPage() {
  const router = useRouter();
  const { isLoggedIn, authReady, loginHref } = useStudioAuth("/studio/description");

  // Данные из предыдущего этапа
  const [productName, setProductName] = useState("");
  const [photoUrl, setPhotoUrl] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  
  // Состояние страницы
  const [isRestoring, setIsRestoring] = useState(true); // чтобы не мигал первый экран при восстановлении
  const [isStarted, setIsStarted] = useState(false);
  const [userPreferences, setUserPreferences] = useState("");
  const [selectedBlocks, setSelectedBlocks] = useState<string[]>([]);
  const [showHowItWorks, setShowHowItWorks] = useState(false);
  
  // Генерация описаний
  const [isGenerating, setIsGenerating] = useState(false);
  const [variants, setVariants] = useState<DescriptionVariant[]>([]);
  const [selectedVariantId, setSelectedVariantId] = useState<number | null>(null);
  const [expandedVariantId, setExpandedVariantId] = useState<number | null>(null);
  
  // Редактирование
  const [isEditing, setIsEditing] = useState(false);
  const [editInstructions, setEditInstructions] = useState("");
  const [isRegenerating, setIsRegenerating] = useState(false);
  const [finalDescription, setFinalDescription] = useState<string | null>(null);
  const [copiedVariantId, setCopiedVariantId] = useState<number | null>(null);
  const [stopWordIssues, setStopWordIssues] = useState<Array<{ word: string; category: string; index: number }>>([]);
  const [isNavigatingToVisual, setIsNavigatingToVisual] = useState(false);
  const [highlightSeo, setHighlightSeo] = useState(true);
  const [seoExpanded, setSeoExpanded] = useState(false);
  const { showToast } = useToast();
  const demoSession = useDemoFlowSession(sessionId);
  
  // Скрываем navbar и footer на этой странице
  useEffect(() => {
    const navbar = document.querySelector('header');
    const footer = document.querySelector('footer');
    if (navbar) {
      navbar.style.display = 'none';
    }
    if (footer) {
      footer.style.display = 'none';
    }
    return () => {
      if (navbar) {
        navbar.style.display = '';
      }
      if (footer) {
        footer.style.display = '';
      }
    };
  }, []);

  // Загрузка данных из Supabase при монтировании
  useEffect(() => {
    const loadData = async () => {
      const savedSessionId = localStorage.getItem("karto_session_id");
      if (!savedSessionId) {
        const seed = readHubCardSeed();
        if (seed) {
          setProductName(seed.title);
          setUserPreferences(seed.description);
          setIsRestoring(false);
          setIsStarted(true);
          return;
        }
        router.push("/studio/understanding");
        setIsRestoring(false);
        return;
      }

      setSessionId(savedSessionId);

      let understandingRow: { product_name?: string; photo_url?: string | null } | null = null;

      try {
        const understandingResponse = await fetch("/api/supabase/get-understanding", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: savedSessionId }),
        });

        if (understandingResponse.ok) {
          const understandingData = await understandingResponse.json();
          if (understandingData.success && understandingData.data) {
            understandingRow = understandingData.data;
          }
        }
      } catch (error) {
        console.warn("get-understanding failed, using local cache:", error);
      }

      const productNameResolved = resolveFlowProductName(understandingRow?.product_name);
      const photoResolved = resolveFlowPhoto(savedSessionId, understandingRow?.photo_url);

      if (!productNameResolved) {
        router.push("/studio/understanding");
        setIsRestoring(false);
        return;
      }

      setProductName(productNameResolved);
      setPhotoUrl(photoResolved);

      try {
        const descriptionResponse = await fetch("/api/supabase/get-description", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ session_id: savedSessionId }),
        });

        if (descriptionResponse.ok) {
          const descriptionData = await descriptionResponse.json();

          if (descriptionData.success && descriptionData.data) {
            const desc = descriptionData.data;

            if (desc.user_preferences) {
              setUserPreferences(
                typeof desc.user_preferences === "string" ? desc.user_preferences : ""
              );
            }

            if (Array.isArray(desc.selected_blocks)) {
              setSelectedBlocks(desc.selected_blocks);
            }

            if (Array.isArray(desc.generated_descriptions) && desc.generated_descriptions.length > 0) {
              setVariants(desc.generated_descriptions);
              setIsStarted(true);
              const firstId = desc.generated_descriptions[0]?.id;
              if (typeof firstId === "number") {
                setSelectedVariantId(firstId);
                setExpandedVariantId(firstId);
              }
            }

            if (desc.final_description) {
              setFinalDescription(desc.final_description);
            }

            if (
              Array.isArray(desc.generated_descriptions) &&
              desc.generated_descriptions.length > 0
            ) {
              const finalText = (desc.final_description || "").trim();
              if (finalText) {
                const matched = desc.generated_descriptions.find(
                  (v: DescriptionVariant) => v?.description?.trim() === finalText
                );
                if (matched?.id != null) setSelectedVariantId(matched.id);
              }
            }
          } else {
            setVariants([]);
            setIsStarted(false);
            setFinalDescription(null);
          }
        }
      } catch (error) {
        console.warn("get-description failed:", error);
      }

      setIsRestoring(false);
    };

    loadData();
  }, [router]);

  useEffect(() => {
    if (!sessionId || isRestoring) return;
    const hasContent =
      userPreferences.trim().length > 0 ||
      selectedBlocks.length > 0 ||
      variants.length > 0 ||
      Boolean(finalDescription);
    if (!hasContent) return;

    const timer = setTimeout(() => {
      void fetch("/api/supabase/save-description", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          session_id: sessionId,
          user_preferences: userPreferences.trim(),
          selected_blocks: selectedBlocks,
          generated_descriptions: variants.length > 0 ? variants : undefined,
          final_description: finalDescription || undefined,
        }),
      }).catch((e) => console.warn("autosave description:", e));
    }, 600);

    return () => clearTimeout(timer);
  }, [sessionId, isRestoring, userPreferences, selectedBlocks, variants, finalDescription]);
  
  // Выбранный стиль и открытая вкладка переживают обновление страницы (ничего не перегенерируется)
  const viewRestoredRef = useRef(false);
  useEffect(() => {
    if (!sessionId || variants.length === 0 || viewRestoredRef.current) return;
    viewRestoredRef.current = true;
    try {
      const raw = localStorage.getItem(`karto_desc_view:${sessionId}`);
      if (!raw) return;
      const v = JSON.parse(raw) as { selected?: number | null; expanded?: number | null };
      const has = (id: unknown) => typeof id === "number" && variants.some((x) => x.id === id);
      if (has(v.selected)) setSelectedVariantId(v.selected as number);
      if (has(v.expanded)) setExpandedVariantId(v.expanded as number);
      else if (has(v.selected)) setExpandedVariantId(v.selected as number);
    } catch {
      /* без сохранённого вида остаётся первый стиль */
    }
  }, [sessionId, variants]);
  useEffect(() => {
    if (!sessionId || !viewRestoredRef.current) return;
    try {
      localStorage.setItem(`karto_desc_view:${sessionId}`, JSON.stringify({ selected: selectedVariantId, expanded: expandedVariantId }));
    } catch {
      /* не критично */
    }
  }, [sessionId, selectedVariantId, expandedVariantId]);

  // Переключение блока
  const toggleBlock = (blockName: string) => {
    setSelectedBlocks((prev) =>
      prev.includes(blockName)
        ? prev.filter((b) => b !== blockName)
        : [...prev, blockName]
    );
  };

  // Добавление подсказки в поле ввода
  const addPreferenceChip = (chip: string) => {
    const current = userPreferences.trim();
    if (current && !current.endsWith(".") && !current.endsWith(",")) {
      setUserPreferences(current + ", " + chip.toLowerCase());
    } else {
      setUserPreferences(current + (current ? " " : "") + chip.toLowerCase());
    }
  };
  
  // Генерация описаний
  const handleGenerate = async () => {
    if (!authReady || !isLoggedIn) {
      router.push(loginHref);
      return;
    }
    if (!productName.trim()) {
      showToast({ type: "info", message: "Впишите название товара: по нему мы собираем описание." });
      return;
    }
    
    setIsGenerating(true);
    setVariants([]);
    setSelectedVariantId(null);
    setExpandedVariantId(null);
    setFinalDescription(null);
    setIsEditing(false);
    
    try {
      // Проверяем, выбрал ли пользователь чип "Стикеры/эмодзи"
      const wantsStickers = userPreferences.toLowerCase().includes('стикеры/эмодзи') || 
                            userPreferences.toLowerCase().includes('стикеры') ||
                            userPreferences.toLowerCase().includes('эмодзи');
      
      const response = await fetch("/api/generate-description", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_name: productName.trim(),
          photo_url: photoUrl,
          user_preferences: userPreferences.trim(),
          selected_blocks: selectedBlocks,
          wants_stickers: wantsStickers,
          session_id: sessionId,
        }),
      });
      
      if (!response.ok) {
        const errorData = await response.json().catch(() => ({ error: "Неизвестная ошибка" }));
        console.error("❌ Ошибка API:", errorData);
        showToast({
          type: "error",
          title: "Не получилось собрать описание",
          message: typeof errorData.error === "string" && errorData.error.length < 160 ? errorData.error : "Что-то пошло не так на нашей стороне. Попробуйте ещё раз.",
        });
        setIsGenerating(false);
        return;
      }
      
      const data = await response.json();
      
      if (data.success && data.variants && Array.isArray(data.variants) && data.variants.length > 0) {
        setVariants(data.variants);
        setIsStarted(true);
        const firstId = data.variants[0]?.id;
        if (typeof firstId === "number") {
          setSelectedVariantId(firstId);
          setExpandedVariantId(firstId);
        }
        void demoSession.refresh();
        
        // Сохраняем в Supabase
        if (sessionId) {
          await fetch("/api/supabase/save-description", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              session_id: sessionId,
              user_preferences: userPreferences.trim(),
              selected_blocks: selectedBlocks,
              generated_descriptions: data.variants,
            }),
          }).catch((err) => {
            console.warn("Не удалось сохранить описания в Supabase:", err);
          });
        }
      } else {
        console.error("❌ Неверный формат ответа или пустые варианты:", data);
        showToast({ type: "error", title: "Описания не получились", message: "Сервис вернул пустой ответ. Нажмите «Собрать описание» ещё раз." });
      }
    } catch (error: unknown) {
      if (error instanceof Error && error.name === "AbortError") return;
      console.error("❌ Ошибка генерации:", error);
      showToast({ type: "error", title: "Нет связи с сервером", message: "Проверьте интернет и повторите. Ваши настройки сохранены." });
    } finally {
      quotaChanged();
      setIsGenerating(false);
    }
  };
  
  // Выбор варианта
  const handleSelectVariant = (variantId: number) => {
    // Если кликаем на уже выбранный вариант - снимаем выбор
    if (selectedVariantId === variantId) {
      setSelectedVariantId(null);
      setExpandedVariantId(null);
      setIsEditing(false);
      setEditInstructions("");
    } else {
      // Иначе выбираем новый вариант
      setSelectedVariantId(variantId);
      setExpandedVariantId(variantId);
      setIsEditing(false);
      setEditInstructions("");
    }
  };
  
  // Перегенерация с правками
  const handleRegenerate = async () => {
    if (!editInstructions.trim() || !selectedVariantId) {
      showToast({ type: "info", message: "Напишите, что нужно изменить в тексте." });
      return;
    }
    
    const selectedVariant = variants.find((v) => v.id === selectedVariantId);
    if (!selectedVariant) return;
    
    setIsRegenerating(true);
    
    try {
      // Проверяем, выбрал ли пользователь чип "Стикеры/эмодзи" (сохраняем настройку)
      const wantsStickers = userPreferences.toLowerCase().includes('стикеры/эмодзи') || 
                            userPreferences.toLowerCase().includes('стикеры') ||
                            userPreferences.toLowerCase().includes('эмодзи');
      
      const response = await fetch("/api/generate-description", {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          product_name: productName.trim(),
          photo_url: photoUrl,
          user_preferences: userPreferences.trim(),
          selected_blocks: selectedBlocks,
          current_description: selectedVariant.description,
          edit_instructions: editInstructions.trim(),
          wants_stickers: wantsStickers,
          selected_style: selectedVariant.id, // Передаем стиль выбранного варианта
          seo_keywords: (variants.find((v) => Array.isArray(v.seo_keywords))?.seo_keywords ?? []),
          session_id: sessionId,
        }),
      });
      
      const data = await response.json();
      
      if (data.success && data.description) {
        setFinalDescription(data.description);
        setIsEditing(false);
        setEditInstructions("");
        
        // Сохраняем финальное описание в Supabase
        if (sessionId) {
          await fetch("/api/supabase/save-description", {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              session_id: sessionId,
              user_preferences: userPreferences.trim(),
              selected_blocks: selectedBlocks,
              generated_descriptions: variants,
              final_description: data.description,
            }),
          });
        }
      } else {
        showToast({ type: "error", title: "Правка не применилась", message: typeof data?.error === "string" && data.error.length < 160 ? data.error : "Попробуйте сформулировать правку иначе или повторите." });
      }
    } catch (error) {
      console.error("Ошибка перегенерации:", error);
      showToast({ type: "error", title: "Нет связи с сервером", message: "Проверьте интернет и повторите." });
    } finally {
      setIsRegenerating(false);
    }
  };
  
  // Подтверждение и переход
  const handleConfirm = async () => {
    const descriptionToSave =
      finalDescription ||
      (selectedVariantId ? variants.find((v) => v.id === selectedVariantId)?.description : null);

    if (!descriptionToSave) {
      showToast({ type: "info", message: "Сначала выберите один из вариантов описания." });
      return;
    }

    if (isNavigatingToVisual) return;
    setIsNavigatingToVisual(true);

    if (sessionId) {
      const controller = new AbortController();
      const saveTimeout = setTimeout(() => controller.abort(), 8000);
      try {
        await fetch("/api/supabase/save-description", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            session_id: sessionId,
            user_preferences: userPreferences.trim(),
            selected_blocks: selectedBlocks,
            generated_descriptions: variants,
            final_description: descriptionToSave,
          }),
          signal: controller.signal,
        });
      } catch (error) {
        console.warn("save-description before visual:", error);
      } finally {
        clearTimeout(saveTimeout);
      }
    }

    router.push("/studio/visual");
    setIsNavigatingToVisual(false);
  };

  // Извлечение ключевых слов из названия товара
  const extractKeywords = (name: string): string[] => {
    if (!name) return [];
    
    // Пытаемся найти ключевые слова после запятых, тире, скобок
    const parts = name.split(/[,\-–—()]/).map(p => p.trim()).filter(p => p && p.length > 2);
    
    if (parts.length > 1) {
      // Возвращаем части после первого элемента (обычно это название)
      const keywords = parts.slice(1).slice(0, 3); // Максимум 3 ключевых слова
      return keywords.map(k => k.length > 20 ? k.substring(0, 20) + "..." : k);
    }
    
    // Если нет разделителей, но название длинное - берем последние слова
    if (name.length > 40) {
      const words = name.split(/\s+/);
      if (words.length > 4) {
        // Берем последние 2-3 слова как ключевые
        return words.slice(-3).filter(w => w.length > 2).slice(0, 3);
      }
    }
    
    return [];
  };

  const keywords = extractKeywords(productName);

  // Стиль «Понимания»: крупные слова, круглые кнопки, чёрный и кислотный лайм.
  const primaryBtn =
    "inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[var(--hub-lime)] px-8 text-[17px] font-semibold tracking-[-0.01em] text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";
  const ghostBtn =
    "inline-flex h-11 items-center justify-center gap-2 rounded-full border border-[#070907]/40 px-5 text-[15px] font-semibold tracking-[-0.01em] text-[var(--hub-text)] outline-none transition-colors hover:bg-black/[0.05] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";
  const innerTitle =
    "text-[clamp(1.9rem,min(4.4vw,7vh),3.4rem)] font-semibold leading-[1.02] tracking-[-0.065em] text-[var(--hub-text)]";
  const lead = "mt-[clamp(0.4rem,1.2vh,0.9rem)] text-[17px] leading-[1.45] text-[var(--hub-text-muted)] sm:text-[18px]";

  const fallbackVariantId = variants[0]?.id;
  const activeVariant =
    variants.find(
      (v) =>
        expandedVariantId === v.id ||
        (expandedVariantId == null && (selectedVariantId === v.id || (selectedVariantId == null && v.id === fallbackVariantId)))
    ) ?? null;
  const textToCheck = finalDescription ?? activeVariant?.description ?? "";
  const checkIssues = textToCheck ? checkStopWords(lightSanitizeDescriptionStream(textToCheck)) : [];
  const checkChars = textToCheck.length;
  const checkWords = textToCheck.split(/\s+/).filter(Boolean).length;
  const lengthIssue = checkChars > 6000;
  const lengthWarn = checkChars > 5000 && checkChars <= 6000;
  const qualityScore = Math.max(0, 100 - (lengthIssue ? 30 : lengthWarn ? 10 : 0) - Math.min(checkIssues.length * 5, 30));

  const copyText = async (text: string, id: number) => {
    const textToCopy = formatForCopy(text);
    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = textToCopy;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopiedVariantId(id);
    setTimeout(() => setCopiedVariantId(null), 2000);
  };

  const copyButton = (text: string, id: number) => (
    <button
      type="button"
      onClick={() => void copyText(text, id)}
      className="inline-flex h-11 shrink-0 items-center gap-2 rounded-full border border-[#070907]/30 px-4 text-[14px] font-semibold outline-none transition-colors hover:bg-black/[0.05] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]"
    >
      {copiedVariantId === id ? <Check className="h-4 w-4" strokeWidth={2.25} /> : <Copy className="h-4 w-4" strokeWidth={1.75} />}
      {copiedVariantId === id ? "Скопировано" : "Копировать"}
    </button>
  );

  const generateButton = (label: string, ghost: boolean) =>
    !authReady ? (
      <button type="button" disabled className={`${ghost ? ghostBtn : primaryBtn} ${ghost ? "" : "w-full"}`}>
        Проверяем вход…
      </button>
    ) : !isLoggedIn ? (
      <StudioLoginCta href={loginHref} variant="dark-full" />
    ) : (
      <button
        type="button"
        onClick={handleGenerate}
        disabled={isGenerating || !productName.trim()}
        className={`${ghost ? ghostBtn : primaryBtn} ${ghost ? "" : "w-full"}`}
      >
        {isGenerating ? <Loader2 className="h-5 w-5 animate-spin" /> : null}
        {label}
      </button>
    );

  // SEO-ключи варианта и сколько раз каждый встретился в показанном тексте (с учётом падежей: сравниваем основы слов)
  const seoKeys = (variants.find((v) => Array.isArray(v.seo_keywords) && v.seo_keywords.length > 0)?.seo_keywords ?? []) as string[];
  const showKeys = (t: string) => (highlightSeo && seoKeys.length > 0 ? markSeoKeys(t, seoKeys) : t);
  const seoUsage = seoKeys
    .map((key, idx) => ({ key, idx, count: countKeyInText(textToCheck, key) }))
    .sort((a, b) => (a.idx === 0 ? -1 : b.idx === 0 ? 1 : Number(b.count > 0) - Number(a.count > 0) || b.count - a.count || a.idx - b.idx));

  // Живой предпросмотр: из чего соберётся описание
  const previewSections = selectedBlocks.length > 0 ? selectedBlocks : ["ИИ выберет блоки сам"];

  const statusChips = [
    { ok: qualityScore >= 90, text: `Качество ${qualityScore}%` },
    { ok: !lengthIssue && !lengthWarn, text: `${checkChars.toLocaleString("ru-RU")} знаков · ${lengthIssue ? "лимит превышен" : lengthWarn ? "близко к лимиту" : "в норме"}` },
    { ok: checkIssues.length === 0, text: checkIssues.length === 0 ? "Запрещённых слов нет" : `Запрещённых слов: ${checkIssues.length}` },
    { ok: true, text: "Обычный текст для Ozon и WB" },
  ];

  const statusRow = textToCheck ? (
    <div className="flex shrink-0 flex-wrap items-center gap-x-1 border-b border-[var(--hub-border)] px-4 py-1.5">
      {statusChips.map((chip) => (
        <span
          key={chip.text}
          className={`inline-flex items-center gap-2 rounded-full px-2.5 py-0.5 text-[13.5px] font-medium ${
            chip.ok ? "text-[var(--hub-text-muted)]" : "bg-amber-100 text-amber-900"
          }`}
        >
          <span className={`flex h-4 w-4 items-center justify-center rounded-full text-[10px] ${chip.ok ? "bg-[#070907] text-[var(--hub-lime)]" : "bg-amber-500 text-white"}`}>
            {chip.ok ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : "!"}
          </span>
          {chip.text}
        </span>
      ))}
      <span className="ml-auto hidden text-[13px] text-[var(--hub-text-subtle)] lg:inline">~{checkWords} слов</span>
    </div>
  ) : null;

  const issuesBox =
    checkIssues.length > 0 ? (
      <div className="mb-5 rounded-[14px] border border-amber-200 bg-amber-50 p-3.5 text-[14px] text-amber-900">
        <p className="mb-1 font-semibold">Обратите внимание</p>
        {checkIssues.slice(0, 3).map((issue, idx) => (
          <p key={idx}>
            <strong>«{issue.word}»</strong>: {getStopWordMessage(issue.category)}
          </p>
        ))}
        {checkIssues.length > 3 ? <p>…и ещё {checkIssues.length - 3}</p> : null}
      </div>
    ) : null;

  return (
    <div
      className="flex min-h-[100dvh] flex-col md:h-[100dvh] md:overflow-hidden"
      style={{ backgroundColor: "var(--hub-canvas)", color: "var(--hub-text)", fontFamily: "var(--font-sans), Inter, sans-serif" }}
    >
      <StageMenu currentStage="description" isDemo={demoSession.isDemo} />

      {/* Шапка этапа */}
      <header className="relative z-30 flex shrink-0 items-center gap-4 px-6 pb-1 pt-4 sm:px-10">
        <button
          type="button"
          onClick={() => router.push("/")}
          aria-label="На главную KARTO"
          title="На главную KARTO"
          className="shrink-0 outline-none transition-opacity hover:opacity-80"
        >
          <KartoLogoMark size={44} />
        </button>
        <div className="min-w-0">
          <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.04em] sm:text-[26px] sm:leading-8">Описание</h1>
          <p className={`text-[14px] text-[var(--hub-text-muted)] ${isStarted ? "hidden" : ""}`}>Соберём текст, который подойдёт маркетплейсу и будет продавать.</p>
        </div>
        <BackToWorkshop className="ml-3" />
        {productName ? <ProductChip name={productName} photoUrl={photoUrl} /> : null}
      </header>

      <main className="mx-auto flex min-h-0 w-full max-w-[1400px] flex-1 flex-col px-6 pb-5 pt-[clamp(0.4rem,2vh,1.5rem)] sm:px-8 md:overflow-hidden">
        {demoSession.isDemo ? (
          <div className="mb-3 flex flex-wrap items-center gap-x-2 gap-y-1">
            <DemoFlowBadge />
            <span className="text-[13px] text-[var(--hub-text-muted)]">2 стиля · 1 перегенерация. В полном Потоке: 4 стиля и безлимитные правки.</span>
          </div>
        ) : null}

        {isGenerating && !isStarted ? (
          /* Ожидание после «Собрать описание» */
          <div className="flex min-h-0 flex-1 items-center justify-center">
            <GeneratingView productName={productName} />
          </div>
        ) : !isStarted && !isRestoring ? (
          /* Стартовый экран: форма и живой предпросмотр */
          <motion.section
            className="mx-auto grid w-full max-w-[1120px] items-start gap-10 md:grid-cols-[minmax(0,1fr)_360px]"
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.3 }}
          >
            <div className="min-w-0">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h2 className={innerTitle}>Что важно учесть?</h2>
                  <p className={lead}>Опишите пожелания и выберите блоки. ИИ предложит четыре стиля текста.</p>
                </div>
                <button
                  type="button"
                  onClick={() => setShowHowItWorks(!showHowItWorks)}
                  className="mt-1 hidden h-10 shrink-0 items-center gap-2 rounded-full border border-[var(--hub-border-card)] px-4 text-[14px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907]/50 hover:text-[var(--hub-text)] lg:inline-flex"
                >
                  <Info className="h-4 w-4" strokeWidth={1.75} />
                  Как это работает
                </button>
              </div>

              <AnimatePresence>
                {showHowItWorks ? (
                  <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.2 }} className="overflow-hidden">
                    <div className="mt-4 rounded-[20px] border border-[var(--hub-border-card)] p-5">
                      <div className="mb-2 flex items-center justify-between">
                        <p className="text-[17px] font-semibold tracking-[-0.02em]">Как это работает</p>
                        <button type="button" onClick={() => setShowHowItWorks(false)} aria-label="Закрыть" className="rounded-full p-1 text-[var(--hub-text-muted)] hover:bg-black/[0.06]">
                          <X className="h-4 w-4" />
                        </button>
                      </div>
                      <ol className="space-y-1.5 text-[15px] text-[var(--hub-text-muted)]">
                        <li>1. Укажите пожелания: стиль, акценты, особенности.</li>
                        <li>2. Выберите блоки, которые нужны в описании.</li>
                        <li>3. ИИ сделает четыре варианта в разных стилях.</li>
                        <li>4. Выберите лучший и при желании уточните детали.</li>
                      </ol>
                    </div>
                  </motion.div>
                ) : null}
              </AnimatePresence>

              <div className="mt-[clamp(0.75rem,2.5vh,1.5rem)]">
                <textarea
                  value={userPreferences}
                  onChange={(e) => setUserPreferences(e.target.value)}
                  placeholder="Например: строго, с акцентом на материал, для подарка…"
                  rows={3}
                  aria-label="Что важно учесть в описании"
                  className="w-full resize-none rounded-[20px] border border-[var(--hub-border-strong)] bg-white px-5 py-4 text-[17px] leading-[1.5] outline-none transition-colors placeholder:text-[var(--hub-text-subtle)] focus:border-[#070907]"
                />
                <div className="mt-3 flex flex-wrap gap-2">
                  {PREFERENCE_CHIPS.map((chip) => (
                    <button
                      key={chip}
                      type="button"
                      onClick={() => addPreferenceChip(chip)}
                      className="rounded-full border border-[var(--hub-border-card)] px-3.5 py-1.5 text-[14px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:border-[#070907] hover:text-[var(--hub-text)] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/50"
                    >
                      + {chip}
                    </button>
                  ))}
                </div>
              </div>

              <div className="mt-[clamp(0.9rem,3vh,1.75rem)]">
                <p className="mb-2.5 text-[17px] font-semibold tracking-[-0.03em]">Что включить в описание</p>
                <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-3">
                  {AVAILABLE_BLOCKS.map((block) => {
                    const Icon = block.icon;
                    const on = selectedBlocks.includes(block.name);
                    return (
                      <button
                        key={block.name}
                        type="button"
                        onClick={() => toggleBlock(block.name)}
                        aria-pressed={on}
                        className={`flex items-center gap-3 rounded-[16px] border px-4 py-3 text-left text-[15px] font-medium leading-snug outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/50 ${
                          on ? "border-[#070907] bg-black/[0.04]" : "border-[var(--hub-border-card)] hover:border-[#070907]/60"
                        }`}
                      >
                        <span
                          className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${
                            on ? "bg-[#070907] text-[var(--hub-lime)]" : "bg-black/[0.06] text-[var(--hub-text)]"
                          }`}
                        >
                          {on ? <Check className="h-4 w-4" strokeWidth={3} /> : <Icon className="h-4 w-4" strokeWidth={1.6} />}
                        </span>
                        <span className="min-w-0 flex-1">{block.name}</span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="mt-[clamp(0.9rem,3vh,1.75rem)] flex flex-col gap-2">
                {generateButton("Собрать описание", false)}
                <ToolQuota tool="seo" />
                <p className="text-center text-[13.5px] text-[var(--hub-text-subtle)]">Займёт около полуминуты. Четыре стиля сразу.</p>
              </div>
            </div>

            {/* Живой предпросмотр */}
            <aside className="hidden rounded-[28px] border border-[var(--hub-border-card)] p-6 md:block" aria-label="Предпросмотр описания">
              <p className="text-[12px] font-semibold uppercase tracking-[0.08em] text-[var(--hub-text-subtle)]">Предпросмотр</p>
              <div className="mt-4 flex items-center gap-4">
                <HoverPhoto url={photoUrl} name={productName} size={72} />
                <div className="min-w-0">
                  <p className="line-clamp-2 text-[18px] font-semibold leading-snug tracking-[-0.03em]">{productName || "Ваш товар"}</p>
                  <p className="mt-1 text-[13.5px] text-[var(--hub-text-muted)]">Ozon · Wildberries</p>
                </div>
              </div>

              <div className="mt-5 border-t border-[var(--hub-border)] pt-4">
                <p className="mb-3 text-[14px] font-semibold tracking-[-0.02em]">Структура текста</p>
                <ul className="space-y-3">
                  <li className="flex items-start gap-3">
                    <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#070907] text-[12px] font-semibold text-[var(--hub-lime)]">1</span>
                    <div className="min-w-0 flex-1">
                      <p className="text-[14.5px] font-medium">Вступление</p>
                      <div className="mt-1.5 space-y-1.5">
                        <div className="h-1.5 w-full rounded-full bg-black/[0.07]" />
                        <div className="h-1.5 w-2/3 rounded-full bg-black/[0.07]" />
                      </div>
                    </div>
                  </li>
                  {previewSections.map((section, i) => (
                    <motion.li key={section} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--hub-lime)] text-[12px] font-semibold text-[var(--hub-on-lime)]">{i + 2}</span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[14.5px] font-medium leading-snug">{section}</p>
                        <div className="mt-1.5 space-y-1.5">
                          <div className="h-1.5 w-full rounded-full bg-black/[0.07]" />
                          <div className="h-1.5 w-1/2 rounded-full bg-black/[0.07]" />
                        </div>
                      </div>
                    </motion.li>
                  ))}
                </ul>
              </div>

              <div className="mt-5 border-t border-[var(--hub-border)] pt-4 text-[13.5px] leading-snug text-[var(--hub-text-muted)]">
                {userPreferences.trim() ? (
                  <p>
                    <span className="font-semibold text-[var(--hub-text)]">Пожелания:</span> {userPreferences.trim().length > 120 ? userPreferences.trim().slice(0, 117) + "…" : userPreferences.trim()}
                  </p>
                ) : (
                  <p>Без особых пожеланий: ИИ выберет подачу сам.</p>
                )}
              </div>
            </aside>
          </motion.section>
        ) : (
          /* Результат: слева текст, справа проверка и SEO */
          <div className="mx-auto grid min-h-0 w-full max-w-[1240px] flex-1 gap-5 lg:grid-cols-[minmax(0,1fr)_330px]">
            <section className="flex min-h-0 flex-col overflow-hidden rounded-[22px] border border-[var(--hub-border-card)]">
              {isGenerating ? (
                <div className="flex flex-1 items-center justify-center p-6">
                  <GeneratingView productName={productName} />
                </div>
              ) : finalDescription ? (
                <>
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--hub-border)] px-5 py-3">
                    <p className="flex items-center gap-2.5 text-[19px] font-semibold tracking-[-0.03em]">
                      <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#070907] text-[var(--hub-lime)]">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                      Финальное описание
                    </p>
                    {copyButton(finalDescription, -1)}
                  </div>
                  <div className="lg:hidden">{statusRow}</div>
                  <div className="flex min-h-0 flex-1 flex-col px-5 py-3 sm:px-7">
                    {issuesBox}
                    <FitColumns refreshKey={`final-${finalDescription.length}`} className="min-h-0 flex-1">
                      <FlowProductDescription text={showKeys(finalDescription)} highlightTriggers={highlightSeo && seoKeys.length > 0} />
                    </FitColumns>
                  </div>
                  <div className="shrink-0 border-t border-[var(--hub-border)] p-3">
                    <button type="button" onClick={handleConfirm} disabled={isNavigatingToVisual} className={`${primaryBtn} h-12 w-full text-[16px]`}>
                      {isNavigatingToVisual ? "Переход…" : "Принять и продолжить →"}
                    </button>
                  </div>
                </>
              ) : variants.length > 0 ? (
                <>
                  {/* Стили, перегенерация, копирование */}
                  <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-b border-[var(--hub-border)] px-4 py-2.5">
                    <div role="tablist" aria-label="Стиль описания" className="flex min-w-0 flex-1 gap-0.5">
                      {variants.map((variant) => {
                        const config = STYLE_CONFIG[variant.id as keyof typeof STYLE_CONFIG];
                        const isSelected = selectedVariantId === variant.id;
                        const isActive = activeVariant?.id === variant.id;
                        return (
                          <button
                            key={variant.id}
                            type="button"
                            role="tab"
                            aria-selected={isActive}
                            onClick={() => {
                              if (isSelected && isActive) {
                                setExpandedVariantId(null);
                                setSelectedVariantId(null);
                                setIsEditing(false);
                                setEditInstructions("");
                              } else {
                                setExpandedVariantId(variant.id);
                                handleSelectVariant(variant.id);
                              }
                            }}
                            className={`inline-flex h-10 shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/60 ${
                              isActive ? "border-[#070907] bg-black/[0.04]" : "border-transparent text-[var(--hub-text-muted)] hover:bg-black/[0.05] hover:text-[var(--hub-text)]"
                            }`}
                          >
                            {config?.label || variant.style}
                            {isSelected ? (
                              <span className="flex items-center justify-center rounded-full bg-[#070907] text-[var(--hub-lime)]" style={{ width: 18, height: 18 }}>
                                <Check className="h-3 w-3" strokeWidth={3.5} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                    <div className="flex shrink-0 items-center gap-2 [&>button]:h-10 [&>button]:px-4 [&>button]:text-[14px]">
                      {generateButton("Заново", true)}
                      {activeVariant ? copyButton(activeVariant.description, activeVariant.id) : null}
                    </div>
                  </div>

                  <div className="lg:hidden">{statusRow}</div>

                  {/* Текст описания: обычный размер, во всю ширину панели */}
                  <div className="flex min-h-0 flex-1 flex-col px-5 py-3 sm:px-7">
                    {issuesBox}
                    <FitColumns refreshKey={`v-${activeVariant?.id ?? 0}-${activeVariant?.description.length ?? 0}`} className="min-h-0 flex-1">
                      {activeVariant ? <FlowProductDescription text={showKeys(activeVariant.description)} highlightTriggers={highlightSeo && seoKeys.length > 0} /> : null}
                    </FitColumns>
                  </div>

                  {/* Нижняя панель: уточнить */}
                  <div className="shrink-0 border-t border-[var(--hub-border)] p-2.5">
                    {selectedVariantId && !finalDescription ? (
                      <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
                        <div className="min-w-0 flex-1">
                          <input
                            id="edit-instructions"
                            type="text"
                            aria-label="Что изменить в описании"
                            value={editInstructions}
                            onChange={(e) => setEditInstructions(e.target.value)}
                            onKeyDown={(e) => {
                              if (e.key === "Enter" && editInstructions.trim() && !isRegenerating) void handleRegenerate();
                            }}
                            placeholder="Что изменить в описании? Например: сделай официальнее, убери воду, добавь характеристик"
                            className="h-11 w-full rounded-full border border-[var(--hub-border-strong)] bg-white px-5 text-[15px] outline-none transition-colors placeholder:text-[var(--hub-text-subtle)] focus:border-[#070907]"
                          />
                        </div>
                        <div className="flex shrink-0 gap-2.5">
                          <button type="button" onClick={handleRegenerate} disabled={!editInstructions.trim() || isRegenerating} className={`${ghostBtn} h-11`}>
                            {isRegenerating ? <Loader2 className="h-4 w-4 animate-spin" /> : null}
                            {isRegenerating ? "Переделываем…" : "Переделать"}
                          </button>
                          <button type="button" onClick={handleConfirm} disabled={isNavigatingToVisual} className={`${primaryBtn} h-11 px-7 text-[16px]`}>
                            {isNavigatingToVisual ? "Переход…" : "Продолжить →"}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <p className="py-1.5 text-center text-[14px] text-[var(--hub-text-muted)]">Выберите стиль, который нравится, и продолжайте.</p>
                    )}
                  </div>
                </>
              ) : (
                <div className="flex flex-1 items-center justify-center p-10">
                  <p className="text-[17px] text-[var(--hub-text-muted)]">Нажмите «Собрать описание», чтобы начать.</p>
                </div>
              )}
            </section>

            {/* Правая панель: проверка, SEO-ключи, объём */}
            <aside className="hidden min-h-0 flex-col gap-4 overflow-y-auto lg:flex [scrollbar-width:thin]">
              {textToCheck ? (
                <>
                  <div className="rounded-[20px] border border-[var(--hub-border-card)] p-4">
                    <div className="flex items-center gap-4">
                      <div className="relative shrink-0">
                        <svg width="64" height="64" viewBox="0 0 80 80">
                          <circle cx="40" cy="40" r="34" stroke="rgba(0,0,0,0.08)" strokeWidth="8" fill="none" />
                          <circle
                            cx="40"
                            cy="40"
                            r="34"
                            stroke={qualityScore >= 90 ? "#070907" : qualityScore >= 70 ? "#f59e0b" : "#dc2626"}
                            strokeWidth="8"
                            fill="none"
                            strokeDasharray={`${qualityScore * 2.14} 999`}
                            strokeLinecap="round"
                            transform="rotate(-90 40 40)"
                          />
                        </svg>
                        <span className="absolute inset-0 flex items-center justify-center text-[16px] font-semibold tracking-[-0.03em]">{qualityScore}%</span>
                      </div>
                      <div className="min-w-0">
                        <p className="text-[12px] font-semibold uppercase tracking-wide text-[var(--hub-text-subtle)]">Проверка текста</p>
                        <p className="mt-0.5 text-[15px] font-semibold leading-snug tracking-[-0.02em]">{qualityScore >= 90 ? "Готово для Ozon и WB" : "Есть что поправить"}</p>
                      </div>
                    </div>
                    <ul className="mt-3 space-y-1.5 text-[13.5px]">
                      {statusChips.slice(1).map((chip) => (
                        <li key={chip.text} className="flex items-center gap-2 text-[var(--hub-text-muted)]">
                          <span className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full text-[10px] ${chip.ok ? "bg-[#070907] text-[var(--hub-lime)]" : "bg-amber-500 text-white"}`}>
                            {chip.ok ? <Check className="h-2.5 w-2.5" strokeWidth={3.5} /> : "!"}
                          </span>
                          {chip.text}
                        </li>
                      ))}
                    </ul>
                  </div>

                  <div className="rounded-[20px] border border-[var(--hub-border-card)] p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[15px] font-semibold tracking-[-0.02em]">SEO-ключи</p>
                      {seoKeys.length > 0 ? (
                        <span className="text-[12.5px] text-[var(--hub-text-subtle)]">
                          {seoUsage.filter((k) => k.count > 0).length} из {seoKeys.length} в тексте
                        </span>
                      ) : null}
                    </div>
                    {seoKeys.length > 0 ? (
                      <>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={highlightSeo}
                          onClick={() => setHighlightSeo((v) => !v)}
                          className="mt-2.5 flex w-full items-center justify-between gap-3 rounded-full border border-[var(--hub-border-card)] px-3 py-1.5 text-[13px] font-medium outline-none transition-colors hover:border-[#070907]/50"
                        >
                          <span>Подсвечивать в тексте</span>
                          <span className={`relative h-5 w-9 rounded-full transition-colors ${highlightSeo ? "bg-[#070907]" : "bg-black/20"}`}>
                            <span className={`absolute top-0.5 h-4 w-4 rounded-full transition-all ${highlightSeo ? "left-[18px] bg-[var(--hub-lime)]" : "left-0.5 bg-white"}`} />
                          </span>
                        </button>
                        <div className="mt-3 flex flex-wrap gap-1.5">
                          {(seoExpanded ? seoUsage : seoUsage.slice(0, 5)).map((k) => (
                            <span
                              key={k.key}
                              title={k.count > 0 ? `В тексте: ${k.count}` : "В этом варианте не встретился"}
                              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12.5px] font-medium ${
                                k.idx === 0 ? "border-[#070907] bg-[#070907] text-white" : k.count > 0 ? "border-[#070907]/40 text-[var(--hub-text)]" : "border-[var(--hub-border-card)] text-[var(--hub-text-subtle)]"
                              }`}
                            >
                              {k.key}
                              {k.count > 0 ? <span className={`text-[11px] ${k.idx === 0 ? "text-[var(--hub-lime)]" : "text-[var(--hub-text-subtle)]"}`}>×{k.count}</span> : null}
                            </span>
                          ))}
                          {seoUsage.length > 5 ? (
                            <button
                              type="button"
                              onClick={() => setSeoExpanded((v) => !v)}
                              className="inline-flex items-center rounded-full px-2.5 py-1 text-[12.5px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:text-[var(--hub-text)]"
                            >
                              {seoExpanded ? "Свернуть" : `и другие (${seoUsage.length - 5})`}
                            </button>
                          ) : null}
                        </div>
                      </>
                    ) : (
                      <p className="mt-2 text-[13px] leading-snug text-[var(--hub-text-muted)]">
                        В этом описании нет SEO-ключей. Нажмите «Перегенерировать»: тексты будут собраны с поисковыми запросами по товару.
                      </p>
                    )}
                  </div>

                  <div className="rounded-[20px] border border-[var(--hub-border-card)] p-4">
                    <div className="flex items-baseline justify-between gap-2">
                      <p className="text-[15px] font-semibold tracking-[-0.02em]">Объём</p>
                      <span className="text-[12.5px] text-[var(--hub-text-subtle)]">{checkChars.toLocaleString("ru-RU")} знаков · ~{checkWords} слов</span>
                    </div>
                    <div className="relative mt-3 h-2 rounded-full bg-black/[0.07]">
                      <div className="absolute inset-y-0 rounded-full bg-[var(--hub-lime-soft)]" style={{ left: `${(1000 / 6000) * 100}%`, width: `${(2000 / 6000) * 100}%` }} />
                      <div className="absolute -top-0.5 h-3 w-1 rounded-full bg-[#070907]" style={{ left: `${Math.min(99, (checkChars / 6000) * 100)}%` }} />
                    </div>
                    <p className="mt-2 text-[12.5px] leading-snug text-[var(--hub-text-subtle)]">
                      Оптимально 1 000–3 000 знаков. Лимиты: Wildberries 5 000, Ozon 6 000.
                    </p>
                  </div>
                </>
              ) : null}

              {userPreferences.trim() || selectedBlocks.length > 0 ? (
                <div className="rounded-[20px] border border-[var(--hub-border-card)] p-4">
                  <p className="text-[15px] font-semibold tracking-[-0.02em]">Что учтено</p>
                  {userPreferences.trim() ? <p className="mt-1.5 text-[13px] leading-snug text-[var(--hub-text-muted)]">{userPreferences.trim()}</p> : null}
                  {selectedBlocks.length > 0 ? (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {selectedBlocks.map((block) => (
                        <span key={block} className="rounded-full border border-[#070907]/30 px-2.5 py-1 text-[12px] font-medium">
                          {block}
                        </span>
                      ))}
                    </div>
                  ) : null}
                </div>
              ) : null}
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}

/** Товар в шапке: маленькое фото, по наведению раскрывается крупно. */
function HoverPhoto({ url, name, size = 32 }: { url: string | null; name: string; size?: number }) {
  return (
    <span className="group/photo relative inline-flex shrink-0">
      {url ? (
        <GalleryProxiedImg
          remoteUrl={url}
          alt={name}
          previewMaxWidth={GALLERY_THUMB_PROXY_MAX_WIDTH}
          className="rounded-[14px] object-cover"
          style={{ width: size, height: size, objectFit: "cover", cursor: "zoom-in" }}
        />
      ) : (
        <span className="flex items-center justify-center rounded-[14px] bg-black/[0.06]" style={{ width: size, height: size }}>
          <Package className="h-1/2 w-1/2 text-[var(--hub-text-muted)]" strokeWidth={1.5} />
        </span>
      )}
      {url ? (
        <span className="pointer-events-none invisible absolute left-0 top-full z-50 mt-3 w-[min(420px,80vw)] origin-top-left scale-95 rounded-[26px] border border-[var(--hub-border-card)] bg-white p-2 opacity-0 shadow-[0_30px_80px_-20px_rgba(0,0,0,0.35)] transition-all duration-200 group-hover/photo:visible group-hover/photo:scale-100 group-hover/photo:opacity-100">
          <GalleryProxiedImg
            remoteUrl={url}
            alt={name}
            previewMaxWidth={GALLERY_REFERENCE_PROXY_MAX_WIDTH}
            className="rounded-[20px]"
            style={{ width: "100%", maxHeight: 420, objectFit: "contain", background: "#f6f6f3" }}
          />
        </span>
      ) : null}
    </span>
  );
}

/** Название товара и фото в шапке этапа. */
function ProductChip({ name, photoUrl }: { name: string; photoUrl: string | null }) {
  return (
    <div className="ml-4 hidden min-w-0 items-center gap-2.5 rounded-full border border-[var(--hub-border-card)] py-1 pl-1 pr-4 md:flex">
      <HoverPhoto url={photoUrl} name={name} size={36} />
      <span className="max-w-[300px] truncate text-[14px] font-medium">{name}</span>
    </div>
  );
}

const GENERATION_STEPS = [
  "Изучаем товар",
  "Подбираем слова, которые ищут покупатели",
  "Пишем четыре стиля",
  "Проверяем запрещённые слова",
];
const GENERATION_STYLES = ["Официальный", "Продающий", "Структурированный", "Сбалансированный"];

/** Спокойная анимация ожидания: четыре стиля «оживают» по очереди, строки текста собираются, статус меняется. */
function GeneratingView({ productName }: { productName: string }) {
  const [step, setStep] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setStep((s) => s + 1), 2300);
    return () => clearInterval(id);
  }, []);
  const lineWidths = ["100%", "92%", "97%", "64%", "100%", "88%", "76%", "40%"];

  return (
    <div className="w-full max-w-[720px]">
      <div className="mb-6 text-center">
        <p className="text-[clamp(1.6rem,3.4vw,2.4rem)] font-semibold leading-tight tracking-[-0.055em]">Собираем описание</p>
        <div className="mt-2 h-7 overflow-hidden text-[17px] text-[var(--hub-text-muted)]">
          <AnimatePresence mode="wait">
            <motion.p key={step % GENERATION_STEPS.length} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -10 }} transition={{ duration: 0.3 }}>
              {GENERATION_STEPS[step % GENERATION_STEPS.length]}…
            </motion.p>
          </AnimatePresence>
        </div>
      </div>

      <div className="rounded-[26px] border border-[var(--hub-border-card)] p-6">
        <div className="mb-5 flex flex-wrap items-center justify-center gap-2">
          {GENERATION_STYLES.map((label, i) => {
            const on = step % GENERATION_STYLES.length === i;
            return (
              <span
                key={label}
                className={`rounded-full border px-3.5 py-1.5 text-[14px] font-medium transition-all duration-500 ${
                  on ? "border-[#070907] bg-[var(--hub-lime)] text-[var(--hub-on-lime)]" : "border-[var(--hub-border-card)] text-[var(--hub-text-subtle)]"
                }`}
              >
                {label}
              </span>
            );
          })}
        </div>

        <div className="space-y-3">
          {lineWidths.map((w, i) => (
            <div key={i} className="relative h-3 overflow-hidden rounded-full bg-black/[0.06]" style={{ width: w }}>
              <motion.div
                className="absolute inset-y-0 w-1/3 rounded-full"
                style={{ background: "linear-gradient(90deg, transparent, var(--hub-lime), transparent)" }}
                initial={{ left: "-35%" }}
                animate={{ left: "110%" }}
                transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut", delay: i * 0.18 }}
              />
            </div>
          ))}
        </div>

        <div className="mt-6 h-1.5 overflow-hidden rounded-full bg-black/[0.06]">
          <motion.div
            className="h-full w-1/4 rounded-full bg-[#070907]"
            initial={{ x: "-100%" }}
            animate={{ x: "420%" }}
            transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }}
          />
        </div>
      </div>
      <p className="mt-4 text-center text-[14px] text-[var(--hub-text-subtle)]">
        {productName ? `Для «${productName.length > 50 ? productName.slice(0, 47) + "…" : productName}». ` : ""}Обычно это занимает около полуминуты.
      </p>
    </div>
  );
}

/**
 * Описание одним листом: одна колонка, крупный читаемый шрифт, внутри панели при необходимости небольшая прокрутка.
 */
function FitColumns({ className = "", children }: { refreshKey?: string; className?: string; children: ReactNode }) {
  return (
    <div className={`${className} overflow-y-auto [scrollbar-width:thin]`}>
      <article className="w-full py-2 text-[16.5px]">{children}</article>
    </div>
  );
}
