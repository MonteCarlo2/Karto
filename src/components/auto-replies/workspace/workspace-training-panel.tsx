"use client";

import { HubVoiceButton } from "@/components/seller-hub/hub-voice-button";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { FileText, ImageIcon, Trash2 } from "lucide-react";
import { Card, chartColors, StatBlock, StatStrip } from "@/components/seller-hub/hub-analytics-ui";
import type {
  AutoRepliesShopSettings,
  TrainingDocument,
  TrainingReferenceImage,
} from "@/lib/auto-replies/settings-types";
import { TRAINING_LIMITS } from "@/lib/auto-replies/training-settings";
import {
  TRAINING_DOC_ACCEPT,
  TRAINING_DOC_FORMATS,
  TRAINING_IMAGE_ACCEPT,
  TRAINING_KNOWLEDGE_LIMITS,
  createTrainingAssetId,
  detectTrainingDocKind,
  formatFileSize,
} from "@/lib/auto-replies/training-knowledge";
import {
  compressTrainingImage,
  deleteTrainingImage,
  loadTrainingImage,
  saveTrainingImage,
} from "@/lib/auto-replies/training-image-store";
import { panel, wsSans } from "./settings-ui";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";

type WorkspaceTrainingPanelProps = {
  shopId: string;
  training: AutoRepliesShopSettings["training"];
  brandDescription?: string | null;
  onPatchTraining: (patch: Partial<AutoRepliesShopSettings["training"]>) => void;
};

/** Заготовки строк: вставляют только название темы, факты продавец дописывает сам. */
const SHOP_STARTERS = ["Что продаём: ", "Наши покупатели: ", "Чем отличаемся: "];
const RULE_STARTERS = ["Возврат: ", "Доставка: ", "Гарантия: ", "Брак: ", "Не обещать в ответах: "];

function TrainingField({
  id,
  label,
  hint,
  value,
  onChange,
  placeholder,
  action,
  limit,
  starters,
  tall = "min-h-[260px]",
}: {
  id: string;
  label: string;
  hint: string;
  value: string;
  onChange: (value: string) => void;
  placeholder: string;
  action?: ReactNode;
  limit: number;
  starters: string[];
  /** Высота поля. */
  tall?: string;
}) {
  const add = (line: string) => {
    const base = value.trimEnd();
    onChange(`${base}${base ? "\n" : ""}${line}`.slice(0, limit));
  };
  return (
    <div id={id} className="flex min-w-0 scroll-mt-6">
      <Card title={label} hint={hint} action={action} className="w-full">
        <div className="relative">
          <textarea
            value={value}
            onChange={(e) => onChange(e.target.value.slice(0, limit))}
            placeholder={placeholder}
            aria-label={label}
            maxLength={limit}
            className={`block w-full resize-y rounded-[18px] border border-[rgba(1,20,8,0.16)] bg-white px-5 pb-16 pt-4 text-[16px] leading-[1.75] text-[#011408] outline-none transition-shadow focus:ring-2 focus:ring-[#8FD02A] ${tall}`}
          />
          <HubVoiceButton value={value} onChange={onChange} maxLength={limit} size={44} className="absolute bottom-3 right-3" />
          <span className="pointer-events-none absolute bottom-4 left-5 text-[12.5px] tabular-nums text-[#8B988F]">
            {value.length.toLocaleString("ru-RU")} из {limit.toLocaleString("ru-RU")}
          </span>
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-2">
          <span className="mr-1 text-[12.5px] font-medium" style={{ color: panel.textSubtle }}>
            Добавить тему
          </span>
          {starters.map((line) => (
            <button
              key={line}
              type="button"
              disabled={value.includes(line.trim()) || value.length >= limit}
              onClick={() => add(line)}
              className="rounded-full border border-[rgba(1,20,8,0.16)] px-3 py-1.5 text-[12.5px] font-semibold text-[#011408] transition-colors hover:border-[#579400] hover:bg-[#F3FBE4] disabled:pointer-events-none disabled:opacity-35"
            >
              {line.replace(/:\s*$/, "")}
            </button>
          ))}
        </div>
      </Card>
    </div>
  );
}

function DropZone({
  title,
  hint,
  accept,
  busy,
  onFiles,
  color,
  icon,
}: {
  title: string;
  hint: string;
  accept: string;
  busy?: boolean;
  onFiles: (files: FileList | File[]) => void;
  color: string;
  icon: ReactNode;
}) {
  const inputRef = useRef<HTMLInputElement>(null);
  const [drag, setDrag] = useState(false);

  return (
    <div
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          inputRef.current?.click();
        }
      }}
      onClick={() => inputRef.current?.click()}
      onDragOver={(e) => {
        e.preventDefault();
        setDrag(true);
      }}
      onDragLeave={() => setDrag(false)}
      onDrop={(e) => {
        e.preventDefault();
        setDrag(false);
        if (e.dataTransfer.files?.length) onFiles(e.dataTransfer.files);
      }}
      className="group flex cursor-pointer items-center gap-4 rounded-[20px] border-[1.5px] border-dashed p-5 outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[#579400]"
      style={{ borderColor: drag ? color : `${color}66`, backgroundColor: drag ? `${color}1F` : `${color}0D` }}
    >
      <input
        ref={inputRef}
        type="file"
        className="hidden"
        accept={accept}
        multiple
        onChange={(e) => {
          if (e.target.files?.length) onFiles(e.target.files);
          e.target.value = "";
        }}
      />
      <span
        className="flex h-14 w-14 shrink-0 items-center justify-center rounded-[16px] text-white transition-transform group-hover:-translate-y-0.5"
        style={{ backgroundColor: color, boxShadow: `0 12px 22px -12px ${color}` }}
      >
        {icon}
      </span>
      <span className="min-w-0">
        <span className="block text-[15.5px] font-bold" style={{ color: panel.text }}>
          {busy ? "Обрабатываю…" : title}
        </span>
        <span className="mt-1 block text-[13px] leading-snug" style={{ color: panel.textMuted }}>
          {hint}
        </span>
      </span>
    </div>
  );
}

function DocRow({ doc, onRemove }: { doc: TrainingDocument; onRemove: () => void }) {
  return (
    <div
      className="flex items-start gap-3 rounded-[0.95rem] border px-4 py-3"
      style={{ borderColor: "rgba(1,20,8,0.14)", backgroundColor: "#fff" }}
    >
      <FileText className="mt-0.5 h-4 w-4 shrink-0" style={{ color: panel.green }} strokeWidth={2} />
      <div className="min-w-0 flex-1">
        <p className="truncate text-[14px] font-semibold sm:text-[15px]" style={{ ...wsSans, color: panel.text }}>
          {doc.name}
        </p>
        <p className="mt-0.5 text-[12px] sm:text-[13px]" style={{ ...wsSans, color: panel.textMuted }}>
          {doc.kind.toUpperCase()} · {formatFileSize(doc.sizeBytes)} · {doc.charCount.toLocaleString("ru-RU")} симв.
        </p>
        {doc.status === "error" && doc.errorMessage ? (
          <p className="mt-1 text-[12px]" style={{ ...wsSans, color: panel.warn }}>
            {doc.errorMessage}
          </p>
        ) : null}
      </div>
      <button type="button" aria-label="Удалить" onClick={onRemove} className="rounded-lg p-2 hover:bg-black/5">
        <Trash2 className="h-4 w-4" style={{ color: panel.textSubtle }} />
      </button>
    </div>
  );
}

async function readImageWithAi(blob: Blob, name: string): Promise<string> {
  const form = new FormData();
  form.append("file", new File([blob], name, { type: blob.type || "image/jpeg" }));
  const res = await autoRepliesAuthorizedFetch("/api/auto-replies/ingest-training-doc", { method: "POST", body: form, timeoutMs: 120_000 });
  const data = (await res.json()) as { description?: string; error?: string };
  if (!res.ok || !data.description) throw new Error(data.error ?? "Не удалось прочитать фото");
  return data.description;
}

function ImageTile({
  image,
  previewUrl,
  onRemove,
  reading,
  failed,
  onRetry,
}: {
  reading: boolean;
  failed: boolean;
  onRetry: () => void;
  image: TrainingReferenceImage;
  previewUrl: string | null;
  onRemove: () => void;
}) {
  return (
    <div
      className="group relative overflow-hidden rounded-[0.95rem] border"
      style={{ borderColor: "rgba(1,20,8,0.14)", backgroundColor: "#fff" }}
    >
      <div className="aspect-[5/4] w-full bg-[#FFFFFF]">
        {previewUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={previewUrl} alt={image.name} className="h-full w-full object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <ImageIcon className="h-8 w-8" style={{ color: panel.textSubtle }} />
          </div>
        )}
      </div>
      <div className="px-3 py-2">
        <p className="truncate text-[13px] font-medium" style={{ ...wsSans, color: panel.text }}>
          {image.name}
        </p>
        {reading ? (
          <p className="mt-1 animate-pulse text-[12px] font-semibold text-[#8A5A00]">ИИ читает фото…</p>
        ) : image.description ? (
          <details className="mt-1 text-[12px]">
            <summary className="cursor-pointer font-semibold text-[#1F7A4D]">Прочитано. Что увидел ИИ</summary>
            <p className="mt-1 max-h-40 overflow-y-auto whitespace-pre-wrap leading-snug text-[#45564C]">{image.description}</p>
          </details>
        ) : failed ? (
          <button type="button" onClick={onRetry} className="mt-1 text-[12px] font-semibold text-[#B3372D] underline">
            Не прочиталось. Повторить
          </button>
        ) : null}
      </div>
      <button
        type="button"
        aria-label="Удалить"
        onClick={onRemove}
        className="absolute right-2 top-2 rounded-lg bg-white/90 p-1.5 shadow transition focus-visible:opacity-100 sm:opacity-0 sm:group-hover:opacity-100"
      >
        <Trash2 className="h-3.5 w-3.5" style={{ color: panel.textSubtle }} />
      </button>
    </div>
  );
}

export function WorkspaceTrainingPanel({
  shopId,
  training,
  brandDescription,
  onPatchTraining,
}: WorkspaceTrainingPanelProps) {
  const canImportFromProfile = brandDescription && brandDescription.trim().length >= 20;
  const [docBusy, setDocBusy] = useState(false);
  const [imgBusy, setImgBusy] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [previews, setPreviews] = useState<Record<string, string>>({});
  const [reading, setReading] = useState<Record<string, "busy" | "failed">>({});
  // Свежий список фото для асинхронного чтения: пока ИИ отвечает, продавец может добавить или удалить файлы.
  const imagesRef = useRef(training.referenceImages);
  imagesRef.current = training.referenceImages;
  const queued = useRef(new Set<string>());

  const readImage = useCallback(
    async (image: TrainingReferenceImage) => {
      queued.current.add(image.id);
      setReading((p) => ({ ...p, [image.id]: "busy" }));
      try {
        const blob = await loadTrainingImage(shopId, image.id);
        if (!blob) throw new Error("Файл не найден на этом устройстве");
        const description = await readImageWithAi(blob, image.name);
        const next = imagesRef.current.map((i) => (i.id === image.id ? { ...i, description } : i));
        imagesRef.current = next;
        onPatchTraining({ referenceImages: next });
        setReading((p) => {
          const rest = { ...p };
          delete rest[image.id];
          return rest;
        });
      } catch {
        setReading((p) => ({ ...p, [image.id]: "failed" }));
      }
    },
    [onPatchTraining, shopId]
  );

  // Ранее загруженные фото, которые ИИ ещё не читал, читаем при открытии вкладки по очереди.
  useEffect(() => {
    const todo = training.referenceImages.filter((i) => !i.description && !queued.current.has(i.id));
    if (!todo.length) return;
    todo.forEach((i) => queued.current.add(i.id));
    void (async () => {
      for (const image of todo) await readImage(image);
    })();
  }, [training.referenceImages, readImage]);

  useEffect(() => {
    let cancelled = false;
    const urls: string[] = [];

    async function loadPreviews() {
      const next: Record<string, string> = {};
      for (const img of training.referenceImages) {
        try {
          const blob = await loadTrainingImage(shopId, img.id);
          if (blob) {
            const url = URL.createObjectURL(blob);
            urls.push(url);
            next[img.id] = url;
          }
        } catch {
          /* skip */
        }
      }
      if (!cancelled) setPreviews(next);
    }

    void loadPreviews();
    return () => {
      cancelled = true;
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, [shopId, training.referenceImages]);

  const ingestDocuments = useCallback(
    async (files: FileList | File[]) => {
      setUploadError(null);
      const list = Array.from(files);
      const room = TRAINING_KNOWLEDGE_LIMITS.maxDocuments - training.documents.length;
      if (room <= 0) {
        setUploadError(`Не больше ${TRAINING_KNOWLEDGE_LIMITS.maxDocuments} файлов`);
        return;
      }

      setDocBusy(true);
      const added: TrainingDocument[] = [];

      for (const file of list.slice(0, room)) {
        const kind = detectTrainingDocKind(file);
        if (!kind) {
          setUploadError("Поддерживаются PDF, TXT и MD");
          continue;
        }
        if (file.size > TRAINING_KNOWLEDGE_LIMITS.maxDocBytes) {
          setUploadError(`«${file.name}» больше 5 МБ`);
          continue;
        }

        try {
          const form = new FormData();
          form.append("file", file);
          const res = await autoRepliesAuthorizedFetch("/api/auto-replies/ingest-training-doc", {
            method: "POST",
            body: form,
            timeoutMs: 150_000,
          });
          const data = (await res.json()) as {
            extractedText?: string;
            charCount?: number;
            error?: string;
            kind?: TrainingDocument["kind"];
          };

          if (!res.ok) {
            added.push({
              id: createTrainingAssetId(),
              name: file.name,
              kind,
              sizeBytes: file.size,
              uploadedAt: new Date().toISOString(),
              extractedText: "",
              charCount: 0,
              status: "error",
              errorMessage: data.error ?? "Ошибка обработки",
            });
            continue;
          }

          added.push({
            id: createTrainingAssetId(),
            name: file.name,
            kind: data.kind ?? kind,
            sizeBytes: file.size,
            uploadedAt: new Date().toISOString(),
            extractedText: data.extractedText ?? "",
            charCount: data.charCount ?? 0,
            status: "ready",
          });
        } catch {
          setUploadError("Не удалось загрузить файл");
        }
      }

      if (added.length) onPatchTraining({ documents: [...training.documents, ...added] });
      setDocBusy(false);
    },
    [onPatchTraining, training.documents]
  );

  const ingestImages = useCallback(
    async (files: FileList | File[]) => {
      setUploadError(null);
      const list = Array.from(files).filter((f) => f.type.startsWith("image/"));
      const room = TRAINING_KNOWLEDGE_LIMITS.maxImages - training.referenceImages.length;
      if (room <= 0) {
        setUploadError(`Не больше ${TRAINING_KNOWLEDGE_LIMITS.maxImages} фото`);
        return;
      }

      setImgBusy(true);
      const added: TrainingReferenceImage[] = [];

      for (const file of list.slice(0, room)) {
        if (file.size > TRAINING_KNOWLEDGE_LIMITS.maxImageBytes) {
          setUploadError(`«${file.name}» больше 4 МБ`);
          continue;
        }
        try {
          const blob = await compressTrainingImage(file, 1800);
          const id = createTrainingAssetId();
          await saveTrainingImage(shopId, id, blob);
          added.push({
            id,
            name: file.name,
            sizeBytes: blob.size,
            uploadedAt: new Date().toISOString(),
          });
        } catch {
          setUploadError("Не удалось обработать изображение");
        }
      }

      if (added.length) onPatchTraining({ referenceImages: [...training.referenceImages, ...added] });
      setImgBusy(false);
    },
    [onPatchTraining, shopId, training.referenceImages]
  );

  const removeDocument = (id: string) => {
    onPatchTraining({ documents: training.documents.filter((d) => d.id !== id) });
  };

  const removeImage = async (id: string) => {
    await deleteTrainingImage(shopId, id).catch(() => undefined);
    onPatchTraining({ referenceImages: training.referenceImages.filter((i) => i.id !== id) });
    setPreviews((prev) => {
      const next = { ...prev };
      if (next[id]) URL.revokeObjectURL(next[id]!);
      delete next[id];
      return next;
    });
  };

  const go = (id: string) => document.getElementById(id)?.scrollIntoView({ behavior: "smooth", block: "start" });
  const readyDocs = training.documents.filter((d) => d.status === "ready").length;
  const tiles = [
    { id: "ar-about", label: "О магазине", color: chartColors.blue, n: training.aboutShop.trim().length, max: TRAINING_LIMITS.aboutShop, unit: "знаков" },
    { id: "ar-rules", label: "Правила и FAQ", color: chartColors.violet, n: training.rulesAndFaq.trim().length, max: TRAINING_LIMITS.rulesAndFaq, unit: "знаков" },
    { id: "ar-docs", label: "Документы", color: chartColors.teal, n: readyDocs, max: TRAINING_KNOWLEDGE_LIMITS.maxDocuments, unit: "файлов" },
    { id: "ar-photos", label: "Фото товаров", color: chartColors.amber, n: training.referenceImages.length, max: TRAINING_KNOWLEDGE_LIMITS.maxImages, unit: "фото" },
  ];

  return (
    <div className="w-full max-w-[1320px] space-y-4 pb-6" style={wsSans}>
      <StatStrip cols={4}>
        {tiles.map((t) => (
          <StatBlock
            key={t.id}
            label={t.label}
            color={t.color}
            onClick={() => go(t.id)}
            value={t.n.toLocaleString("ru-RU")}
            sub={t.n > 0 ? `${t.unit} из ${t.max.toLocaleString("ru-RU")}` : "пока пусто"}
          >
            <div className="h-2 overflow-hidden rounded-full bg-[rgba(1,20,8,0.07)]" aria-hidden>
              <div
                className="h-full rounded-full transition-[width] duration-500"
                style={{ width: `${t.n ? Math.max(6, Math.min(100, (t.n / t.max) * 100)) : 0}%`, backgroundColor: t.color }}
              />
            </div>
          </StatBlock>
        ))}
      </StatStrip>

      <div className="grid gap-4">
        <TrainingField
          tall="min-h-[340px]"
          id="ar-about"
          label="О магазине"
          hint="Чем торгуете, для кого, чем отличаетесь. Можно надиктовать голосом."
          value={training.aboutShop}
          onChange={(aboutShop) => onPatchTraining({ aboutShop })}
          placeholder="Семейный магазин товаров для дома. Упор на натуральные материалы и отправку в день заказа."
          limit={TRAINING_LIMITS.aboutShop}
          starters={SHOP_STARTERS}
          action={
            canImportFromProfile ? (
              <button
                type="button"
                onClick={() => onPatchTraining({ aboutShop: brandDescription!.trim() })}
                className="shrink-0 rounded-full border border-[rgba(1,20,8,0.16)] px-3.5 py-2 text-[13px] font-semibold text-[#011408] transition-colors hover:border-[#579400] hover:bg-[#F3FBE4]"
              >
                Взять из профиля
              </button>
            ) : null
          }
        />
        <TrainingField
          id="ar-rules"
          label="Правила, возврат и FAQ"
          hint="Что можно обещать в публичном ответе. Эти правила для ИИ важнее всего остального."
          value={training.rulesAndFaq}
          onChange={(rulesAndFaq) => onPatchTraining({ rulesAndFaq })}
          placeholder={"Возврат в течение 14 дней через личный кабинет.\nДоставка — силами маркетплейса.\nПо браку — замена или возврат."}
          limit={TRAINING_LIMITS.rulesAndFaq}
          starters={RULE_STARTERS}
        />
      </div>

      <div className="grid items-start gap-4 xl:grid-cols-2">
        <div id="ar-docs" className="min-w-0 scroll-mt-6">
          <Card title="Документы" hint="ИИ читает текст, сканы и картинки внутри файлов и опирается на них в ответах.">
            <DropZone
              title="Перетащите или выберите файлы"
              hint={`${TRAINING_DOC_FORMATS.map((f) => f.label).join(", ")}. До ${TRAINING_KNOWLEDGE_LIMITS.maxDocuments} файлов, 5 МБ каждый`}
              accept={TRAINING_DOC_ACCEPT}
              busy={docBusy}
              onFiles={ingestDocuments}
              color={chartColors.teal}
              icon={<FileText className="h-6 w-6" />}
            />
            {training.documents.length ? (
              <div className="mt-3 space-y-2">
                {training.documents.map((doc) => (
                  <DocRow key={doc.id} doc={doc} onRemove={() => removeDocument(doc.id)} />
                ))}
              </div>
            ) : null}
          </Card>
        </div>

        <div id="ar-photos" className="min-w-0 scroll-mt-6">
          <Card title="Фото товаров и документов" hint="ИИ читает текст на фото и запоминает, что на них изображено.">
            <DropZone
              title="Добавить фото"
              hint={`JPG, PNG, WebP. До ${TRAINING_KNOWLEDGE_LIMITS.maxImages} шт., 4 МБ каждое`}
              accept={TRAINING_IMAGE_ACCEPT}
              busy={imgBusy}
              onFiles={ingestImages}
              color={chartColors.amber}
              icon={<ImageIcon className="h-6 w-6" />}
            />
            {training.referenceImages.length ? (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                {training.referenceImages.map((img) => (
                  <ImageTile
                    key={img.id}
                    image={img}
                    previewUrl={previews[img.id] ?? null}
                    onRemove={() => void removeImage(img.id)}
                    reading={reading[img.id] === "busy"}
                    failed={reading[img.id] === "failed"}
                    onRetry={() => void readImage(img)}
                  />
                ))}
              </div>
            ) : null}
          </Card>
        </div>
      </div>

      {uploadError ? (
        <p role="alert" className="rounded-xl px-4 py-3 text-[13.5px]" style={{ backgroundColor: panel.warnSoft, color: panel.warn }}>
          {uploadError}
        </p>
      ) : null}
    </div>
  );
}
