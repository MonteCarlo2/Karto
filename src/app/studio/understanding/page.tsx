"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { useState, useEffect, useRef } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { StageMenu } from "@/components/ui/stage-menu";
import { Upload, Type, Check, Circle, Edit, PenTool } from "lucide-react";
import Image from "next/image";
import { KartoLogoMark } from "@/components/ui/logo";
import { useRouter } from "next/navigation";
import { useNotification } from "@/components/ui/notification";
import { createBrowserClient } from "@/lib/supabase/client";
import { saveFlowSessionPhoto, resolveFlowPhoto } from "@/lib/flow/flow-photo-cache";
import { requestSubscriptionRefresh } from "@/lib/subscription-refresh";
import { DemoFlowBadge } from "@/components/studio/DemoFlowBadge";
import { useDemoFlowSession } from "@/lib/hooks/use-demo-flow-session";

// Статичный эффект рельефной бумаги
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

type FlowStartMethod = "photo" | "name" | null;

export default function UnderstandingPage() {
  const router = useRouter();
  const { showNotification, NotificationComponent } = useNotification();
  const [selectedMethod, setSelectedMethod] = useState<FlowStartMethod>(null);
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoDataUrl, setPhotoDataUrl] = useState<string | null>(null);
  const [productName, setProductName] = useState("");
  const [isExpanded, setIsExpanded] = useState(false);
  const [isAnalyzing, setIsAnalyzing] = useState(false);
  const [analysisResult, setAnalysisResult] = useState<{ names: string[]; _error?: string } | null>(null);
  const [selectedNameIndex, setSelectedNameIndex] = useState<number | null>(null);
  const [customName, setCustomName] = useState("");
  const [showCustomInput, setShowCustomInput] = useState(false);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [aiSuggestions, setAiSuggestions] = useState<string[]>([]);
  const [isLoadingSuggestions, setIsLoadingSuggestions] = useState(false);
  const [selectedSuggestion, setSelectedSuggestion] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const suggestAbortRef = useRef<AbortController | null>(null);
  const [pageHydrated, setPageHydrated] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const demoSession = useDemoFlowSession(sessionId);

  useEffect(() => {
    if (typeof window === "undefined") return;
    setSessionId(localStorage.getItem("karto_session_id"));
  }, [pageHydrated]);

  // Сохранение состояния в localStorage (только после первичной загрузки)
  useEffect(() => {
    if (!pageHydrated) return;
    const state = {
      selectedMethod,
      photoDataUrl,
      productName,
      isExpanded,
      analysisResult,
      selectedNameIndex,
      customName,
      showCustomInput,
      showSuggestions,
      aiSuggestions,
      selectedSuggestion,
    };
    localStorage.setItem("understandingPageState", JSON.stringify(state));
  }, [
    selectedMethod,
    photoDataUrl,
    productName,
    isExpanded,
    analysisResult,
    selectedNameIndex,
    customName,
    showCustomInput,
    showSuggestions,
    aiSuggestions,
    selectedSuggestion,
    pageHydrated,
  ]);

  const applyUnderstandingLocalState = (state: Record<string, unknown>) => {
    if (state.selectedMethod) {
      setSelectedMethod(state.selectedMethod as FlowStartMethod);
      setIsExpanded(true);
    } else if (state.isExpanded !== undefined) {
      setIsExpanded(Boolean(state.isExpanded));
    }
    if (state.photoDataUrl && typeof state.photoDataUrl === "string") {
      setPhotoDataUrl(state.photoDataUrl);
      fetch(state.photoDataUrl)
        .then((res) => res.blob())
        .then((blob) => {
          const file = new File([blob], "saved-photo.jpg", { type: blob.type });
          setPhotoFile(file);
        })
        .catch(console.error);
    }
    if (state.productName && typeof state.productName === "string") setProductName(state.productName);
    if (state.analysisResult) setAnalysisResult(state.analysisResult as { names: string[]; _error?: string });
    if (state.selectedNameIndex !== null && state.selectedNameIndex !== undefined) {
      setSelectedNameIndex(state.selectedNameIndex as number);
    }
    if (state.customName && typeof state.customName === "string") setCustomName(state.customName);
    if (state.showCustomInput !== undefined) setShowCustomInput(Boolean(state.showCustomInput));
    if (state.showSuggestions !== undefined) setShowSuggestions(Boolean(state.showSuggestions));
    if (Array.isArray(state.aiSuggestions)) setAiSuggestions(state.aiSuggestions as string[]);
    if (state.selectedSuggestion && typeof state.selectedSuggestion === "string") {
      setSelectedSuggestion(state.selectedSuggestion);
    }
  };

  // Восстановление состояния из Supabase или localStorage
  useEffect(() => {
    const loadState = async () => {
      const savedSessionId = localStorage.getItem("karto_session_id");
      let loadedFromDb = false;

      if (savedSessionId) {
        try {
          const response = await fetch("/api/supabase/get-understanding", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ session_id: savedSessionId }),
          });

          const result = await response.json();

          if (result.success && result.data) {
            loadedFromDb = true;
            const data = result.data;

            if (data.product_name) {
              setProductName(data.product_name);
            }

            const photo = resolveFlowPhoto(savedSessionId, data.photo_url);
            if (photo) {
              setPhotoDataUrl(photo);
              if (!photo.startsWith("data:")) {
                fetch(photo)
                  .then((res) => res.blob())
                  .then((blob) => {
                    const file = new File([blob], "saved-photo.jpg", { type: blob.type });
                    setPhotoFile(file);
                  })
                  .catch(console.error);
              }
            }

            if (data.selected_method) {
              setSelectedMethod(data.selected_method as FlowStartMethod);
              setIsExpanded(true);
            }
          }
        } catch (error) {
          console.error("Ошибка загрузки из Supabase:", error);
        }
      }

      const savedState = localStorage.getItem("understandingPageState");
      if (savedState) {
        try {
          const state = JSON.parse(savedState) as Record<string, unknown>;
          if (!loadedFromDb) {
            applyUnderstandingLocalState(state);
          } else {
            if (!dataHasPhoto(savedSessionId) && state.photoDataUrl) {
              applyUnderstandingLocalState({ photoDataUrl: state.photoDataUrl });
            }
            if (state.analysisResult) setAnalysisResult(state.analysisResult as { names: string[]; _error?: string });
            if (state.selectedNameIndex !== null && state.selectedNameIndex !== undefined) {
              setSelectedNameIndex(state.selectedNameIndex as number);
            }
            if (state.customName) setCustomName(String(state.customName));
            if (state.showCustomInput !== undefined) setShowCustomInput(Boolean(state.showCustomInput));
            if (state.showSuggestions !== undefined) setShowSuggestions(Boolean(state.showSuggestions));
            if (Array.isArray(state.aiSuggestions)) setAiSuggestions(state.aiSuggestions as string[]);
            if (state.selectedSuggestion) setSelectedSuggestion(String(state.selectedSuggestion));
          }
        } catch (error) {
          console.error("Ошибка восстановления состояния:", error);
        }
      }

      setPageHydrated(true);
    };

    function dataHasPhoto(sessionId: string | null): boolean {
      if (!sessionId) return false;
      return Boolean(resolveFlowPhoto(sessionId, null));
    }

    void loadState();
  }, []);
  
  // Функция для получения подсказок от ИИ
  const fetchAISuggestions = async (text: string) => {
    const words = text.trim().split(/\s+/).filter(w => w.length > 0);
    if (words.length < 1 || words.length > 7) {
      setAiSuggestions([]);
      setShowSuggestions(false);
      return;
    }

    suggestAbortRef.current?.abort();
    const controller = new AbortController();
    suggestAbortRef.current = controller;

    setIsLoadingSuggestions(true);
    try {
      const response = await fetch("/api/suggest-names", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text }),
        signal: controller.signal,
      });
      const data = await response.json();
      if (controller.signal.aborted) return;
      if (data.suggestions && data.suggestions.length > 0) {
        setAiSuggestions(data.suggestions);
        setShowSuggestions(true);
      } else if (!selectedSuggestion) {
        setAiSuggestions([]);
        setShowSuggestions(false);
      }
    } catch (error) {
      if ((error as Error)?.name === "AbortError") return;
      console.error("Ошибка получения подсказок:", error);
      setAiSuggestions([]);
      setShowSuggestions(false);
    } finally {
      if (!controller.signal.aborted) {
        setIsLoadingSuggestions(false);
      }
    }
  };

  // Дебаунс для запросов к ИИ
  useEffect(() => {
    // Не запрашиваем новые подсказки если уже выбран вариант, но показываем существующие
    if (selectedSuggestion) {
      return;
    }
    
    const words = productName.trim().split(/\s+/).filter(w => w.length > 0);
    if (words.length >= 1 && words.length <= 7 && productName.trim().length > 0) {
      const timeoutId = setTimeout(() => {
        fetchAISuggestions(productName);
      }, 700);
      return () => clearTimeout(timeoutId);
    } else if (words.length === 0) {
      // Очищаем только если поле полностью пустое
      setAiSuggestions([]);
      setShowSuggestions(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [productName]);

  const handleMethodSelect = (method: FlowStartMethod) => {
    if (selectedMethod && selectedMethod === method) return; // Предотвращаем повторный выбор того же метода
    setSelectedMethod(method);
    setIsExpanded(true); // Показываем функционал сразу
  };

  const handleBack = () => {
    setIsExpanded(false);
    setTimeout(() => {
      setSelectedMethod(null);
    }, 50);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      localStorage.removeItem("karto_session_id");
      localStorage.removeItem("karto_session_is_demo");
      setPhotoFile(file);
      // Сохраняем фото как data URL для восстановления
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setPhotoDataUrl(dataUrl);
        const sid = localStorage.getItem("karto_session_id");
        if (sid) saveFlowSessionPhoto(sid, dataUrl);
      };
      reader.readAsDataURL(file);
      setAnalysisResult(null); // Сбрасываем результат при новой загрузке
      setSelectedNameIndex(null);
      setCustomName("");
      setShowCustomInput(false);
    }
  };

  /** Сохранение этапа «Понимание» и переход к описанию (список ИИ или своё название). */
  const syncUnderstandingToServer = async (
    trimmed: string,
    sessionId: string | null,
    photoForDb: string | null
  ) => {
    try {
      const sessionResult = await Promise.race([
        createBrowserClient().auth.getSession(),
        new Promise<{ data: { session: null } }>((resolve) =>
          setTimeout(() => resolve({ data: { session: null } }), 3000)
        ),
      ]);
      const token = sessionResult.data?.session?.access_token;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (token) headers["Authorization"] = `Bearer ${token}`;
      const controller = new AbortController();
      const saveTimeout = setTimeout(() => controller.abort(), 12_000);
      const res = await fetch("/api/supabase/save-understanding", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          session_id: sessionId,
          product_name: trimmed,
          photo_url: photoForDb,
          selected_method: selectedMethod || "photo",
        }),
      });
      clearTimeout(saveTimeout);
      const data = await res.json().catch(() => ({} as { session_id?: string }));
      if (data.session_id) {
        localStorage.setItem("karto_session_id", data.session_id);
        setSessionId(data.session_id);
        if (typeof (data as { is_demo?: boolean }).is_demo === "boolean") {
          localStorage.setItem(
            "karto_session_is_demo",
            (data as { is_demo?: boolean }).is_demo ? "1" : "0"
          );
        }
        if ((data as { flow_charged?: boolean }).flow_charged) {
          requestSubscriptionRefresh();
        }
      }
    } catch {
      /* фоновая синхронизация — не блокируем UI */
    }
  };

  const saveUnderstandingAndContinue = async (finalProductName: string) => {
    const trimmed = finalProductName.trim();
    if (!trimmed || isSaving) return;

    setIsSaving(true);
    const currentSessionId = localStorage.getItem("karto_session_id");
    const photoForDb =
      photoDataUrl && !photoDataUrl.startsWith("data:") ? photoDataUrl : null;

    setProductName(trimmed);
    if (currentSessionId && photoDataUrl) {
      saveFlowSessionPhoto(currentSessionId, photoDataUrl);
    }

    // Сессия уже есть — переход сразу (как раньше), Supabase догоняет в фоне
    if (currentSessionId) {
      setIsSaving(false);
      router.push("/studio/description");
      void syncUnderstandingToServer(trimmed, currentSessionId, photoForDb);
      return;
    }

    try {
      const sessionResult = await Promise.race([
        createBrowserClient().auth.getSession(),
        new Promise<{ data: { session: null } }>((resolve) =>
          setTimeout(() => resolve({ data: { session: null } }), 3000)
        ),
      ]);
      const session = sessionResult.data?.session;
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (session?.access_token) headers["Authorization"] = `Bearer ${session.access_token}`;
      const controller = new AbortController();
      const saveTimeout = setTimeout(() => controller.abort(), 12_000);
      const response = await fetch("/api/supabase/save-understanding", {
        method: "POST",
        headers,
        signal: controller.signal,
        body: JSON.stringify({
          session_id: currentSessionId,
          product_name: trimmed,
          photo_url: photoForDb,
          selected_method: selectedMethod || "photo",
        }),
      });
      clearTimeout(saveTimeout);

      const data = await response.json().catch(() => ({} as { success?: boolean; session_id?: string; error?: string }));

      if (data.success && data.session_id) {
        localStorage.setItem("karto_session_id", data.session_id);
        setSessionId(data.session_id);
        if (typeof (data as { is_demo?: boolean }).is_demo === "boolean") {
          localStorage.setItem(
            "karto_session_is_demo",
            (data as { is_demo?: boolean }).is_demo ? "1" : "0"
          );
        }
        if ((data as { flow_charged?: boolean }).flow_charged) {
          requestSubscriptionRefresh();
        }
        if (photoDataUrl) saveFlowSessionPhoto(data.session_id, photoDataUrl);
        router.push("/studio/description");
        return;
      }

      if (!response.ok) {
        showNotification(data.error || `Ошибка сервера: ${response.status}`, "error");
        return;
      }

      showNotification(data.error || "Ошибка сохранения данных. Попробуйте еще раз.", "error");
    } catch (error: unknown) {
      const err = error as { message?: string; name?: string };
      let errorMessage = "Ошибка соединения. Проверьте подключение к интернету.";
      if (err?.name === "AbortError") {
        errorMessage = "Сохранение заняло слишком много времени. Попробуйте снова.";
      } else if (err?.message) errorMessage = err.message;
      showNotification(errorMessage, "error");
    } finally {
      setIsSaving(false);
    }
  };

  const handleAnalyzeProduct = async () => {
    let fileToUse = photoFile;
    
    // Если нет photoFile, но есть photoDataUrl, восстанавливаем файл
    if (!fileToUse && photoDataUrl) {
      try {
        const response = await fetch(photoDataUrl);
        const blob = await response.blob();
        fileToUse = new File([blob], "saved-photo.jpg", { type: blob.type });
        setPhotoFile(fileToUse);
      } catch (error) {
        console.error("Ошибка восстановления фото для анализа:", error);
        return;
      }
    }
    
    if (!fileToUse) return;
    
    setIsAnalyzing(true);
    setAnalysisResult(null);
    
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), 40_000);
    
    try {
      const formData = new FormData();
      formData.append("image", fileToUse);
      
      const response = await fetch("/api/recognize", {
        method: "POST",
        body: formData,
        signal: controller.signal,
      });
      
      clearTimeout(timeoutId);
      
      const data = await response.json();
      
      if (response.status === 503) {
        const message = data.message || "Сервис распознавания недоступен. Введите название вручную.";
        setAnalysisResult({ names: [], _error: message });
        setShowCustomInput(true);
        return;
      }
      
      if (!response.ok) {
        throw new Error(data.message || data.error || "Ошибка при определении товара");
      }
      
      if (data.names && Array.isArray(data.names)) {
        setAnalysisResult({ names: data.names });
        setSelectedNameIndex(null);
        setCustomName("");
        setShowCustomInput(false);
      } else {
        setAnalysisResult({ names: [data.result || data.description || "Товар"] });
        setSelectedNameIndex(null);
        setCustomName("");
        setShowCustomInput(false);
      }
    } catch (error: any) {
      clearTimeout(timeoutId);
      console.error("Ошибка определения товара:", error);
      if (error?.name === "AbortError") {
        setAnalysisResult({ names: [], _error: "Превышено время ожидания. Распознавание заняло слишком долго. Введите название вручную: это быстро." });
        setShowCustomInput(true);
      } else {
        setAnalysisResult({ names: [], _error: error?.message || "Ошибка. Введите название вручную." });
        setShowCustomInput(true);
      }
    } finally {
      setIsAnalyzing(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files?.[0];
    if (file && file.type.startsWith("image/")) {
      setPhotoFile(file);
      // Сохраняем фото как data URL для восстановления
      const reader = new FileReader();
      reader.onloadend = () => {
        const dataUrl = reader.result as string;
        setPhotoDataUrl(dataUrl);
      };
      reader.readAsDataURL(file);
      setAnalysisResult(null); // Сбрасываем результат при новой загрузке
      setSelectedNameIndex(null);
      setCustomName("");
      setShowCustomInput(false);
    }
  };

  useEffect(() => {
    // Скрываем navbar и footer на этой странице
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

  // Стиль «Создать бренд»: крупные слова, плотный интервал, круглые кнопки. Цвета Агента: чернильный текст, лайм только на главном действии.
  const primaryBtn =
    "inline-flex h-14 items-center justify-center gap-2 rounded-full bg-[var(--hub-lime)] px-9 text-[17px] font-semibold tracking-[-0.01em] text-[var(--hub-on-lime)] outline-none transition-colors hover:bg-[var(--hub-lime-edge)] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";
  const ghostBtn =
    "inline-flex h-14 items-center justify-center gap-2 rounded-full border border-[#070907]/40 px-9 text-[17px] font-semibold tracking-[-0.01em] text-[var(--hub-text)] outline-none transition-colors hover:bg-black/[0.05] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)] focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-40";
  const backBtn =
    "mb-[clamp(0.5rem,2vh,1.25rem)] inline-flex items-center gap-2 text-[16px] font-medium text-[var(--hub-text-muted)] outline-none transition-colors hover:text-[var(--hub-text)] focus-visible:underline";
  const bigTitle =
    "text-[clamp(2rem,min(5.2vw,8.2vh),4.25rem)] font-semibold leading-[1.02] tracking-[-0.065em] text-[var(--hub-text)]";
  const innerTitle =
    "text-[clamp(1.9rem,min(4.4vw,7vh),3.4rem)] font-semibold leading-[1.02] tracking-[-0.065em] text-[var(--hub-text)]";
  const bigLead = "mt-[clamp(0.4rem,1.2vh,0.9rem)] text-[17px] leading-[1.45] text-[var(--hub-text-muted)] sm:text-[19px]";
  const rowBase =
    "flex w-full items-center gap-4 rounded-[16px] border px-5 py-2.5 text-left outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/40";
  const rowOn = "border-[#070907] bg-black/[0.04]";
  const rowOff = "border-[var(--hub-border-card)] hover:border-[#070907]/60";

  const methods: Array<{
    id: FlowStartMethod;
    title: string;
    text: string;
    bullets: string[];
    Icon: typeof Upload;
    recommended?: boolean;
  }> = [
    {
      id: "photo",
      title: "С фото товара",
      text: "Быстрее и точнее: распознаем предмет по изображению.",
      bullets: ["Фото сохранится для будущего визуала", "Точнее определим категорию и свойства"],
      Icon: Upload,
      recommended: true,
    },
    {
      id: "name",
      title: "С названия товара",
      text: "Если фото нет под рукой, начнём с текста и уточним детали.",
      bullets: ["Можно начать без фото", "Фото добавите на этапе «Визуал»"],
      Icon: Type,
    },
  ];

  return (
    <>
      {NotificationComponent}
      <div
        className="flex min-h-[100dvh] flex-col md:h-[100dvh] md:overflow-hidden"
        style={{ backgroundColor: "var(--hub-canvas)", color: "var(--hub-text)", fontFamily: "var(--font-sans), Inter, sans-serif" }}
      >
        <StageMenu currentStage="understanding" isDemo={demoSession.isDemo} />

        {/* Шапка этапа */}
        <header className="flex shrink-0 items-center gap-4 px-6 pb-1 pt-4 sm:px-10">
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
            <h1 className="text-[22px] font-semibold leading-7 tracking-[-0.04em] sm:text-[26px] sm:leading-8">Понимание</h1>
            <p className="text-[14px] text-[var(--hub-text-muted)]">Соберём основу: что это и как лучше назвать.</p>
          </div>
          <BackToWorkshop className="ml-3" />
        </header>

        <main className="mx-auto flex min-h-0 w-full max-w-[1180px] flex-1 flex-col px-6 pb-6 pt-[clamp(0.5rem,3vh,2rem)] sm:px-10 md:overflow-y-auto md:[scrollbar-width:thin]">
          {demoSession.isDemo ? (
            <div className="mb-4 flex justify-center">
              <DemoFlowBadge />
            </div>
          ) : null}

          {/* Шаг 0: выбор способа */}
          {!selectedMethod ? (
            <motion.section className="w-full" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <div className="text-center">
                <h2 className={bigTitle}>Как начнём Поток?</h2>
                <p className={bigLead}>Выберите удобный способ. Результат будет одинаковый.</p>
              </div>
              <div className="mx-auto mt-[clamp(1rem,4vh,2.5rem)] grid w-full max-w-[1100px] gap-5 md:grid-cols-2">
                {methods.map(({ id, title, text, bullets, Icon, recommended }) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => handleMethodSelect(id)}
                    className="group relative flex min-h-[clamp(300px,50vh,460px)] flex-col rounded-[28px] border border-[var(--hub-border-card)] p-7 text-left outline-none transition-colors hover:border-[var(--hub-forest)]/60 focus-visible:border-[var(--hub-forest)] focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/40 sm:p-9"
                  >
                    {recommended ? (
                      <span
                        className="absolute right-7 top-7 rounded-full px-4 py-1.5 text-[14px] font-semibold"
                        style={{ backgroundColor: "var(--hub-lime-soft)", color: "var(--hub-forest)" }}
                      >
                        Рекомендуем
                      </span>
                    ) : null}
                    <span className="flex h-[clamp(48px,7vh,64px)] w-[clamp(48px,7vh,64px)] items-center justify-center rounded-[18px] border border-[var(--hub-border-card)] text-[#070907]">
                      <Icon className="h-[28px] w-[28px]" strokeWidth={1.4} />
                    </span>
                    <h3 className="mt-[clamp(0.75rem,2.5vh,1.75rem)] text-[clamp(1.7rem,2.8vw,2.4rem)] font-semibold leading-[1.05] tracking-[-0.05em] text-[var(--hub-text)]">{title}</h3>
                    <p className="mt-3 text-[18px] leading-[1.5] text-[var(--hub-text-muted)]">{text}</p>
                    <ul className="mt-[clamp(0.75rem,2.5vh,1.5rem)] space-y-2">
                      {bullets.map((b) => (
                        <li key={b} className="flex items-start gap-3 text-[17px] leading-[1.45] text-[var(--hub-text-muted)]">
                          <span className="mt-[9px] h-2 w-2 shrink-0 rounded-full bg-[#070907]" />
                          {b}
                        </li>
                      ))}
                    </ul>
                    <span className="mt-auto pt-6">
                      <span
                        className={`inline-flex h-[clamp(52px,7.5vh,64px)] w-full items-center justify-center rounded-full text-[18px] font-semibold tracking-[-0.01em] transition-colors ${
                          recommended
                            ? "bg-[var(--hub-lime)] text-[var(--hub-on-lime)] group-hover:bg-[var(--hub-lime-edge)]"
                            : "border border-[#070907]/40 text-[var(--hub-text)] group-hover:bg-black/[0.05]"
                        }`}
                      >
                        Выбрать
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </motion.section>
          ) : null}

          {/* С фото */}
          {selectedMethod === "photo" ? (
            <motion.section className="w-full" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <button type="button" onClick={handleBack} className={backBtn}>
                ← Назад к выбору
              </button>
              <h2 className={innerTitle}>Загрузите фото</h2>
              <p className={bigLead}>Мы распознаем товар и предложим точное название.</p>

              <div className="mt-[clamp(1rem,3.5vh,2rem)] grid items-start gap-8 md:grid-cols-[minmax(0,1fr)_auto]">
                {/* Названия */}
                <div className="min-w-0 md:order-1">
                  {isAnalyzing ? (
                    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-[28px] border border-[var(--hub-border-card)] px-6 py-12 text-center">
                      <div className="mb-5 h-11 w-11 animate-spin rounded-full border-[3px] border-[var(--hub-forest)] border-t-transparent" />
                      <p className="text-[18px] text-[var(--hub-text-muted)]">Определяем товар…</p>
                    </div>
                  ) : analysisResult ? (
                    <div>
                      {analysisResult._error ? (
                        <div className="mb-3 rounded-[16px] border border-amber-200 bg-amber-50 p-4 text-[15px] text-amber-900">{analysisResult._error}</div>
                      ) : (
                        <h3 className="mb-2.5 text-[20px] font-semibold tracking-[-0.04em]">Подборка названий</h3>
                      )}
                      <ul className="space-y-2">
                        {analysisResult.names.slice(0, 5).map((name, index) => {
                          const active = selectedNameIndex === index && !showCustomInput;
                          return (
                            <li key={index}>
                              <button
                                type="button"
                                onClick={() => {
                                  setSelectedNameIndex(index);
                                  // Выбранное название запоминаем и для «Свой вариант», но сам блок закрываем
                                  setCustomName(name);
                                  setShowCustomInput(false);
                                }}
                                className={`${rowBase} ${active ? rowOn : rowOff}`}
                              >
                                <span
                                  className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${
                                    active ? "bg-[#070907] text-[var(--hub-lime)]" : "border border-[var(--hub-border-card)] text-[var(--hub-text-muted)]"
                                  }`}
                                >
                                  {index + 1}
                                </span>
                                <span className={`min-w-0 flex-1 break-words text-[17px] leading-snug tracking-[-0.01em] ${active ? "font-semibold" : "font-medium"}`}>
                                  {name.length > 70 ? name.slice(0, 67) + "…" : name}
                                </span>
                                {active ? (
                                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#070907] text-[var(--hub-lime)]">
                                    <Check className="h-3.5 w-3.5" strokeWidth={3} />
                                  </span>
                                ) : (
                                  <Circle className="h-5 w-5 shrink-0 text-black/15" strokeWidth={1.5} />
                                )}
                              </button>
                            </li>
                          );
                        })}
                      </ul>

                      {/* «Свой вариант» раскрывается в поле прямо под списком */}
                      {showCustomInput ? (
                        <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} transition={{ duration: 0.2 }} className="mt-3">
                          <input
                            type="text"
                            value={customName}
                            onChange={(e) => setCustomName(e.target.value)}
                            placeholder="Введите своё название"
                            className="h-14 w-full rounded-[16px] border border-[var(--hub-forest)]/50 bg-white px-5 text-[17px] outline-none transition-colors focus:border-[var(--hub-forest)]"
                            autoFocus
                          />
                        </motion.div>
                      ) : null}

                      {/* Одна строка действий: «Свой вариант» и «Продолжить» */}
                      <div className="mt-3 flex flex-wrap gap-3">
                        <button
                          type="button"
                          onClick={() => {
                            setShowCustomInput(!showCustomInput);
                            if (!showCustomInput && selectedNameIndex !== null) {
                              setCustomName(analysisResult.names[selectedNameIndex]);
                            } else if (!showCustomInput && selectedNameIndex === null && analysisResult.names.length > 0) {
                              setCustomName(analysisResult.names[0]);
                            }
                          }}
                          className={`${ghostBtn} px-6`}
                        >
                          <Edit className="h-[18px] w-[18px]" strokeWidth={1.6} />
                          {showCustomInput ? "К подборке" : "Свой вариант"}
                        </button>
                        <button
                          type="button"
                          disabled={isSaving || (showCustomInput ? !customName.trim() : selectedNameIndex === null)}
                          onClick={async () => {
                            if (isSaving) return;
                            if (showCustomInput) {
                              const name = customName.trim();
                              if (!name) return;
                              setShowCustomInput(false);
                              setSelectedNameIndex(null);
                              await saveUnderstandingAndContinue(name);
                              return;
                            }
                            if (selectedNameIndex === null || !analysisResult) return;
                            const finalProductName = analysisResult.names[selectedNameIndex];
                            if (!finalProductName) return;
                            await saveUnderstandingAndContinue(finalProductName);
                          }}
                          className={`${primaryBtn} min-w-[220px] flex-1`}
                        >
                          {isSaving ? "Сохранение…" : showCustomInput ? "Использовать это название" : "Продолжить с этим названием"}
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex min-h-[240px] flex-col items-center justify-center rounded-[28px] border border-dashed border-[var(--hub-border-strong)] px-8 py-12 text-center">
                      <p className="text-[19px] font-medium tracking-[-0.02em]">Здесь появятся варианты названия</p>
                      <p className="mt-2 text-[16px] text-[var(--hub-text-muted)]">Загрузите фото и нажмите «Определить товар».</p>
                    </div>
                  )}
                </div>

                {/* Загрузка фото */}
                <div className="min-w-0 md:order-2">
                  <div
                    onDrop={handleDrop}
                    onDragOver={(e) => e.preventDefault()}
                    className="relative mx-auto overflow-hidden rounded-[28px] border border-dashed border-[var(--hub-border-strong)] transition-colors hover:border-[var(--hub-forest)]/60"
                    style={{ height: "min(40vh, 400px)", aspectRatio: "1 / 1" }}
                  >
                    <input type="file" accept="image/*" onChange={handlePhotoUpload} className="hidden" id="photo-upload" />
                    <label htmlFor="photo-upload" className="flex h-full w-full cursor-pointer items-center justify-center p-5">
                      {photoFile || photoDataUrl ? (
                        <div className="flex h-full w-full flex-col items-center justify-center">
                          <img
                            src={photoFile ? URL.createObjectURL(photoFile) : photoDataUrl || ""}
                            alt="Фото товара"
                            className="max-h-full max-w-full rounded-[14px] object-contain"
                          />
                          <p className="mt-3 text-[14px] text-[var(--hub-text-subtle)]">Нажмите для замены</p>
                        </div>
                      ) : (
                        <div className="flex flex-col items-center text-center">
                          <Upload className="mb-4 h-12 w-12 text-[#070907]" strokeWidth={1.2} />
                          <p className="text-[20px] font-medium tracking-[-0.02em]">Перетащите фото или нажмите</p>
                          <p className="mt-1.5 text-[15px] text-[var(--hub-text-subtle)]">JPG, PNG или WebP</p>
                        </div>
                      )}
                    </label>
                  </div>
                  <button
                    type="button"
                    onClick={handleAnalyzeProduct}
                    disabled={!photoFile || isAnalyzing}
                    className={`${analysisResult ? ghostBtn : primaryBtn} mt-4 w-full`}
                  >
                    {isAnalyzing ? (
                      <>
                        <span className="h-5 w-5 animate-spin rounded-full border-2 border-current border-t-transparent" />
                        Определяем…
                      </>
                    ) : analysisResult ? (
                      "Определить заново"
                    ) : (
                      "Определить товар"
                    )}
                  </button>
                </div>
              </div>
            </motion.section>
          ) : null}

          {/* С названия */}
          {selectedMethod === "name" ? (
            <motion.section className="mx-auto w-full max-w-[880px]" initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3 }}>
              <button type="button" onClick={handleBack} className={backBtn}>
                ← Назад к выбору
              </button>
              <h2 className={innerTitle}>Название товара</h2>
              <p className={bigLead}>Дадим товару точное имя, которое любят маркетплейсы и покупатели.</p>

              <div className="mt-[clamp(0.75rem,3vh,1.75rem)]">
                <label htmlFor="flow-product-name" className="mb-2 block text-[15px] font-medium text-[var(--hub-text-muted)]">
                  Как назвать товар?
                </label>
                <div className="relative">
                  <PenTool className="pointer-events-none absolute left-5 top-1/2 h-[20px] w-[20px] -translate-y-1/2 text-[var(--hub-forest)]" strokeWidth={1.5} />
                  <input
                    id="flow-product-name"
                    type="text"
                    value={productName}
                    onChange={(e) => {
                      const newValue = e.target.value;
                      setProductName(newValue);
                      // Сбрасываем выбранный вариант, если человек правит вручную
                      if (selectedSuggestion && newValue !== selectedSuggestion) {
                        setSelectedSuggestion(null);
                      }
                    }}
                    placeholder="Что это за товар?"
                    className="h-14 w-full rounded-[18px] border border-[var(--hub-border-strong)] bg-white pl-14 pr-5 text-[19px] tracking-[-0.02em] outline-none transition-colors placeholder:text-[var(--hub-text-subtle)] focus:border-[var(--hub-forest)]"
                  />
                </div>
                <p className="mt-2 text-[14px] text-[var(--hub-text-subtle)]">Под формат маркетплейса: выберите вариант или оставьте свой.</p>
              </div>

              {aiSuggestions.length > 0 ? (
                <motion.div initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.25 }} className="mt-[clamp(0.75rem,2.5vh,1.5rem)]">
                  <p className="mb-2 text-[18px] font-semibold tracking-[-0.03em]">Варианты</p>

                  <button
                    type="button"
                    onClick={() => {
                      setProductName(aiSuggestions[0]);
                      setSelectedSuggestion(aiSuggestions[0]);
                    }}
                    className={`${rowBase} mb-2.5 py-3 ${selectedSuggestion === aiSuggestions[0] ? rowOn : rowOff}`}
                  >
                    <span
                      className="shrink-0 rounded-full px-3 py-1 text-[13px] font-semibold"
                      style={{ backgroundColor: "var(--hub-lime)", color: "var(--hub-on-lime)" }}
                    >
                      Рекомендуем
                    </span>
                    <span className="min-w-0 flex-1 text-[18px] font-semibold leading-snug tracking-[-0.03em]">{aiSuggestions[0]}</span>
                    {selectedSuggestion === aiSuggestions[0] ? (
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#070907] text-[var(--hub-lime)]">
                        <Check className="h-3.5 w-3.5" strokeWidth={3} />
                      </span>
                    ) : null}
                  </button>

                  {aiSuggestions.length > 1 ? (
                    <div className="grid gap-2.5 sm:grid-cols-2">
                      {aiSuggestions.slice(1).map((suggestion, index) => {
                        const active = selectedSuggestion === suggestion;
                        return (
                          <button
                            key={index + 1}
                            type="button"
                            onClick={() => {
                              setProductName(suggestion);
                              setSelectedSuggestion(suggestion);
                            }}
                            className={`flex items-start gap-3 rounded-[16px] border p-3.5 text-left text-[16px] font-medium leading-snug tracking-[-0.015em] outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--hub-lime-ring)]/40 ${
                              active ? rowOn : rowOff
                            }`}
                          >
                            <span className="min-w-0 flex-1">{suggestion}</span>
                            {active ? (
                              <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#070907] text-[var(--hub-lime)]">
                                <Check className="h-3 w-3" strokeWidth={3} />
                              </span>
                            ) : null}
                          </button>
                        );
                      })}
                    </div>
                  ) : null}
                </motion.div>
              ) : null}

              <div className="mt-[clamp(0.75rem,2.5vh,1.5rem)] flex justify-end border-t border-[var(--hub-border)] pt-4">
                <button
                  type="button"
                  disabled={!productName.trim() || isSaving}
                  onClick={async () => {
                    if (!productName.trim() || isSaving) return;
                    await saveUnderstandingAndContinue(productName.trim());
                  }}
                  className={`${primaryBtn} px-12`}
                >
                  {isSaving ? "Сохранение…" : "Принять и продолжить →"}
                </button>
              </div>
            </motion.section>
          ) : null}
        </main>
      </div>
    </>
  );
}
