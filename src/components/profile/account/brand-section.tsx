"use client";

import { useEffect, useRef, useState } from "react";
import { Check, Download, Loader2, Palette, Pencil, RotateCcw } from "lucide-react";
import { useRouter } from "next/navigation";
import { GalleryProxiedImg } from "@/components/media/gallery-proxied-img";
import { ConfirmSheet } from "@/components/seller-hub/hub-account-pay-ui";
import { HubButton, hubSerif } from "@/components/seller-hub/hub-ui";
import { RING, SKIN } from "@/components/seller-hub/hub-account-usage-skin";
import { clearBrandLocalStorage } from "@/lib/brand/brand-local-storage";
import { resolveEffectiveBrandPaletteColors } from "@/lib/brand/brand-preset-palettes";
import { fetchUserBrandOnboarding, hasBrandOnboardingDraftProgress } from "@/lib/brand/user-brand-onboarding-db";
import { triggerDownloadFromRemoteUrl } from "@/lib/client/media-download";
import { createBrowserClient } from "@/lib/supabase/client";
import { Action, Row, Section, Tile } from "./parts";

/** Раздел «Бренд»: карточка бренда в его же цветах, даже пока он не доделан; шаги для правки и «пройти заново». */

const STEPS = ["Название", "Ниша", "Описание", "Цвета", "Стиль", "Тон", "Логотип"];

type BrandRow = Awaited<ReturnType<typeof fetchUserBrandOnboarding>>;
type Draft = Record<string, unknown>;

const text = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Что из семи шагов уже заполнено, по порядку STEPS. */
const filled = (d: Draft) => [
  text(d.name).length >= 2,
  Boolean(text(d.niche)),
  text(d.description).length >= 20,
  Boolean(text(d.paletteId)),
  Boolean(text(d.styleId)),
  Boolean(text(d.toneId)),
  Boolean(text(d.logoMode)),
];

/** Тёмный ли цвет: чтобы буква на нём читалась. */
const dark = (hex: string) => {
  const n = parseInt(hex.replace("#", "").slice(0, 6), 16);
  return Number.isNaN(n) ? false : ((n >> 16) * 299 + ((n >> 8) & 255) * 587 + (n & 255) * 114) / 1000 < 140;
};

const SUB = "Название, цвета и логотип для фото и текстов.";

export function BrandSection({ userId, notify }: { userId: string; notify: (message: string, kind: "success" | "error") => void }) {
  const router = useRouter();
  const [row, setRow] = useState<BrandRow>(null);
  const [ready, setReady] = useState(false);
  const [asking, setAsking] = useState(false);
  const [downloading, setDownloading] = useState(false);
  const formatted = useRef(false);

  useEffect(() => {
    let off = false;
    fetchUserBrandOnboarding(createBrowserClient(), userId)
      .then((data) => {
        if (!off) setRow(data ?? null);
      })
      .catch(() => {})
      .finally(() => {
        if (!off) setReady(true);
      });
    return () => {
      off = true;
    };
  }, [userId]);

  const draft = (row?.draft_json ?? {}) as Draft;
  const done = Boolean(row?.wizard_completed_at);

  // Описание после мастера один раз приводим в порядок и сохраняем.
  useEffect(() => {
    if (!done || formatted.current) return;
    const source = (row?.draft_json ?? {}) as Draft;
    const raw = source.description;
    if (text(raw).length < 10 || (source.formatted_description && source.formatted_description_original === raw)) return;
    formatted.current = true;
    void (async () => {
      try {
        const res = await fetch("/api/brand/format-description", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ name: source.name, niche: source.niche, description: raw }) });
        const data = await res.json();
        if (!data.success || !data.formattedDescription) return;
        const next = { ...source, formatted_description: data.formattedDescription, formatted_description_original: raw };
        await createBrowserClient().from("user_brand_onboarding").update({ draft_json: next }).eq("user_id", userId);
        setRow((current) => (current ? { ...current, draft_json: next as typeof current.draft_json } : current));
      } catch {
        /* останется описание, как его написали */
      }
    })();
  }, [done, row, userId]);

  if (!ready) {
    return (
      <Section id="brand" title="Бренд" sub={SUB}>
        <p role="status" className="animate-pulse py-3 text-[14px] motion-reduce:animate-none" style={{ color: SKIN.muted }}>
          Загружаем бренд
        </p>
      </Section>
    );
  }

  if (!row || (!done && !hasBrandOnboardingDraftProgress(row))) {
    return (
      <Section id="brand" title="Бренд" sub={SUB}>
        <Row tile={<Tile icon={Palette} />} title="Бренда пока нет" sub="KARTO будет делать всё в одном стиле">
          <HubButton className="!h-11 min-w-[128px]" onClick={() => router.push("/brand")}>
            Создать
          </HubButton>
        </Row>
      </Section>
    );
  }

  const logo = text(draft.logoApprovedUrl) || text(draft.logoChosenUrl);
  const name = text(draft.name) || "Без названия";
  const palette = text(draft.paletteId) ? resolveEffectiveBrandPaletteColors(draft.paletteId, draft.customPaletteColors).slice(0, 6) : [];
  const marks = filled(draft);
  const count = marks.filter(Boolean).length;
  const front = palette[0] ?? SKIN.accentSoft;

  const download = async () => {
    setDownloading(true);
    try {
      const slug = name.replace(/[^\wЀ-ӿ\s-]/g, "").trim().replace(/\s+/g, "-").slice(0, 40) || "brand";
      await triggerDownloadFromRemoteUrl({ url: logo, mediaType: "image", filenameBase: `karto-brand-logo-${slug}-${Date.now()}` });
    } catch {
      notify("Не удалось скачать логотип.", "error");
    } finally {
      setDownloading(false);
    }
  };

  const restart = async () => {
    const { error } = await createBrowserClient().from("user_brand_onboarding").delete().eq("user_id", userId);
    if (error) {
      notify("Не удалось сбросить бренд.", "error");
      return;
    }
    clearBrandLocalStorage(userId);
    router.push("/brand");
  };

  const edit = (step: number) => {
    window.sessionStorage.setItem("karto-brand-edit-step", String(step));
    router.push(`/brand?edit=true&step=${step}`);
  };

  return (
    <Section id="brand" title="Бренд" sub={SUB}>
      <article className="overflow-hidden rounded-[22px]" style={{ boxShadow: `inset 0 0 0 1px ${SKIN.lineStrong}` }}>
        {palette.length ? (
          <ul aria-label="Цвета бренда" className="flex h-14">
            {palette.map((color, i) => (
              <li key={`${color}-${i}`} title={color} className="flex-1" style={{ backgroundColor: color }} />
            ))}
          </ul>
        ) : null}
        <div className="p-5">
          <div className="flex flex-wrap items-center gap-4">
            {logo ? (
              <GalleryProxiedImg remoteUrl={logo} alt="Логотип бренда" className="h-20 w-20 shrink-0 rounded-[18px] bg-white object-contain shadow-[0_0_0_1px_rgba(0,0,0,0.1)]" previewMaxWidth={384} />
            ) : (
              <span aria-hidden className="flex h-20 w-20 shrink-0 items-center justify-center rounded-[18px] text-[38px]" style={{ ...hubSerif, backgroundColor: front, color: dark(front) ? "#fff" : SKIN.ink }}>
                {name.charAt(0).toUpperCase()}
              </span>
            )}
            <div className="min-w-0 flex-1 basis-[160px]">
              <p className="break-words text-[30px] leading-9 tracking-[-0.025em]" style={hubSerif}>
                {name}
              </p>
              <p className="text-[14px]" style={{ color: SKIN.muted }}>
                {text(draft.niche) || "Ниша не указана"}
              </p>
            </div>
            {!done ? (
              <HubButton className="!h-11 min-w-[128px]" onClick={() => router.push("/brand")}>
                Продолжить
              </HubButton>
            ) : logo ? (
              <Action onClick={() => void download()} disabled={downloading} icon={downloading ? undefined : Download}>
                {downloading ? <Loader2 className="h-4 w-4 animate-spin" aria-label="Скачиваем" /> : "Логотип"}
              </Action>
            ) : null}
          </div>

          {done ? (
            <p className="mt-4 max-w-[62ch] whitespace-pre-line text-[14px] leading-[22px]" style={{ color: SKIN.muted }}>
              {text(draft.formatted_description) || text(draft.description) || "Описание не задано."}
            </p>
          ) : (
            <p className="mt-4 text-[14px] font-semibold">
              Готово {count} из {STEPS.length}
            </p>
          )}

          <ul aria-label={done ? "Изменить бренд" : "Шаги бренда"} className={`flex flex-wrap gap-2 ${done ? "mt-5" : "mt-2.5"}`}>
            {STEPS.map((label, i) => (
              <li key={label}>
                {done ? (
                  <button type="button" onClick={() => edit(i)} className={`inline-flex h-10 items-center gap-1.5 rounded-full bg-white px-4 text-[13.5px] font-semibold shadow-[inset_0_0_0_1px_#D3DAD5] transition-[background-color,transform] duration-150 hover:bg-[#F5F7F6] active:scale-[0.96] ${RING}`}>
                    <Pencil aria-hidden className="h-3.5 w-3.5" style={{ color: SKIN.faint }} />
                    {label}
                  </button>
                ) : (
                  <span className="inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-medium" style={marks[i] ? { backgroundColor: SKIN.panel } : { color: SKIN.faint, boxShadow: `inset 0 0 0 1px ${SKIN.line}` }}>
                    {marks[i] ? <Check aria-hidden className="h-3.5 w-3.5" strokeWidth={3} style={{ color: SKIN.accent }} /> : null}
                    {label}
                    <span className="sr-only">{marks[i] ? ": заполнено" : ": не заполнено"}</span>
                  </span>
                )}
              </li>
            ))}
          </ul>
        </div>
      </article>
      <div className="mt-4">
        <Action danger icon={RotateCcw} onClick={() => setAsking(true)}>
          Начать заново
        </Action>
      </div>
      {asking ? <ConfirmSheet title="Сбросить бренд?" lines={["Название, описание, цвета и логотип удалятся.", "Настройку пройдёте с начала."]} keep="Оставить бренд" act="Сбросить" onAct={() => void restart()} onClose={() => setAsking(false)} /> : null}
    </Section>
  );
}
