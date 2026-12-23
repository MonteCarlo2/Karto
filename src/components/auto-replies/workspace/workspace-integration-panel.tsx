"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import { AlertTriangle, BookOpen, Eye, EyeOff, ExternalLink, Loader2, ShieldCheck, Trash2 } from "lucide-react";
import type { AutoRepliesMarketplaceId, AutoRepliesUsageId } from "@/lib/auto-replies/types";
import type { AutoRepliesMarketplaceSettings } from "@/lib/auto-replies/settings-types";
import {
  deriveConnectionDisplay,
  getMarketplaceApiGuide,
  maskApiKey,
  resolveConnectionStatus,
} from "@/lib/auto-replies/marketplace-api-guide";
import { isStoredRef, storedRef } from "@/lib/auto-replies/stored-ref";
import { createBrowserClient } from "@/lib/supabase/client";
import { verifyMarketplaceConnection } from "@/lib/auto-replies/marketplace-live";
import { scheduleAutoRepliesSync } from "@/lib/auto-replies/auto-replies-sync";
import { ozonReviewApiBlocked, ozonReviewApiReady } from "@/lib/auto-replies/ozon-subscription";
import { AUTO_REPLIES_MARKETPLACE_UI } from "@/lib/auto-replies/workspace-prefs";
import { OzonSubscriptionVerifyResult } from "./ozon-subscription-callout";
import { WorkspaceApiGuideModal } from "./workspace-api-guide-modal";
import { WorkspaceConfirmDialog } from "./workspace-confirm-dialog";
import { wsSans } from "./settings-ui";

const MARKETPLACE_ICON: Record<AutoRepliesMarketplaceId, string> = {
  wildberries: "/logos/marketplace-wildberries-app.png",
  ozon: "/logos/marketplace-ozon-app.png",
  yandex: "/logos/marketplace-yandex-market-app.png",
};

/** Маркетплейсы отвечают по-английски: продавцу показываем понятную русскую фразу. */
function russianError(message: string): string {
  if (/[а-яё]/i.test(message)) return message;
  if (/expired/i.test(message)) return "Срок действия ключа закончился. Создайте новый ключ в кабинете продавца и вставьте его сюда.";
  if (/invalid|unauthorized|forbidden|401|403/i.test(message)) return "Маркетплейс не принял ключ. Проверьте, что он скопирован целиком и выбраны нужные доступы.";
  if (/rate|limit|429|too many/i.test(message)) return "Маркетплейс просит подождать: слишком много запросов. Попробуйте через несколько минут.";
  return "Маркетплейс не ответил как ожидалось. Попробуйте ещё раз через несколько минут.";
}

function connectionTypeLabel(usage: AutoRepliesUsageId, apiKeyLabel: string): string {
  if (usage === "manual") return "По тексту отзыва";
  if (apiKeyLabel.toLowerCase().includes("токен")) return "API-токен";
  return "API-ключ";
}

type WorkspaceIntegrationPanelProps = {
  shopId: string;
  marketplaceId: AutoRepliesMarketplaceId;
  shopName?: string | null;
  usage: AutoRepliesUsageId;
  mpSettings: AutoRepliesMarketplaceSettings;
  onPatchMp: (
    patch: Parameters<
      typeof import("@/lib/auto-replies/settings-store").patchMarketplaceSettings
    >[2]
  ) => void;
  onRemoveIntegration?: () => void | Promise<void>;
  removingIntegration?: boolean;
};

export function WorkspaceIntegrationPanel({
  shopId,
  marketplaceId,
  shopName,
  usage,
  mpSettings,
  onPatchMp,
  onRemoveIntegration,
  removingIntegration = false,
}: WorkspaceIntegrationPanelProps) {
  const [showKey, setShowKey] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);
  const [removeConfirmOpen, setRemoveConfirmOpen] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState<string | null>(null);
  const [wbTokenHint, setWbTokenHint] = useState<string | null>(null);
  const [cooldownUntil, setCooldownUntil] = useState<number | null>(null);
  const verifyLockRef = useRef(false);
  const autoVerifyKeyRef = useRef<string | null>(null);
  const conn = mpSettings.connection;
  const guide = getMarketplaceApiGuide(marketplaceId);
  const display = deriveConnectionDisplay(usage, conn, marketplaceId);
  const mpUi = AUTO_REPLIES_MARKETPLACE_UI.find((m) => m.id === marketplaceId);
  const shopTitle = shopName?.trim() || "Магазин";
  const isConnected = display.tone === "ok" && conn.status === "active" && Boolean(conn.verifiedAt);
  const connectionType = connectionTypeLabel(usage, guide.apiKeyLabel);
  const showApiField = usage !== "manual";
  const supportsVerify =
    marketplaceId === "wildberries" || marketplaceId === "ozon" || marketplaceId === "yandex";

  const ozonSubscriptionStatus: "unknown" | "confirmed" | "denied" =
    marketplaceId !== "ozon" || !conn.verifiedAt
      ? "unknown"
      : ozonReviewApiReady(conn.reviewApiAvailable, conn.premiumPlus)
        ? "confirmed"
        : ozonReviewApiBlocked(conn.reviewApiAvailable, conn.premiumPlus)
          ? "denied"
          : "unknown";

  const secondaryId =
    marketplaceId === "ozon"
      ? conn.clientId
      : marketplaceId === "yandex"
        ? conn.campaignId
        : undefined;

  const resetVerifyMeta = {
    verifiedAt: undefined as string | undefined,
    sellerName: undefined as string | undefined,
    unansweredCount: undefined as number | undefined,
    premiumPlus: undefined as boolean | undefined,
    reviewApiAvailable: undefined as boolean | undefined,
    businessId: undefined as string | undefined,
    lastError: undefined as string | undefined,
  };

  useEffect(() => {
    if (!cooldownUntil) return;
    const timer = window.setInterval(() => {
      if (Date.now() >= cooldownUntil) {
        setCooldownUntil(null);
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  const cooldownSec =
    cooldownUntil && cooldownUntil > Date.now()
      ? Math.ceil((cooldownUntil - Date.now()) / 1000)
      : 0;

  const patchKey = (apiKey: string) => {
    autoVerifyKeyRef.current = null;
    onPatchMp({
      connection: {
        apiKey,
        status: resolveConnectionStatus(apiKey, marketplaceId, secondaryId),
        ...resetVerifyMeta,
      },
    });
  };

  const patchClientId = (clientId: string) => {
    autoVerifyKeyRef.current = null;
    onPatchMp({
      connection: {
        clientId,
        status: resolveConnectionStatus(conn.apiKey, marketplaceId, clientId),
        ...resetVerifyMeta,
      },
    });
  };

  const patchCampaignId = (campaignId: string) => {
    onPatchMp({
      connection: {
        campaignId,
        status: resolveConnectionStatus(conn.apiKey, marketplaceId, campaignId),
        ...resetVerifyMeta,
      },
    });
  };

  const handleVerify = async () => {
    if (!supportsVerify) return;
    const key = conn.apiKey.trim();
    const clientId = conn.clientId?.trim() ?? "";
    const campaignId = conn.campaignId?.trim() ?? "";
    if (!key) {
      setVerifyError(
        marketplaceId === "ozon"
          ? "Вставьте API Key"
          : marketplaceId === "yandex"
            ? "Вставьте токен Яндекс Маркета"
            : "Вставьте API-токен"
      );
      return;
    }
    if (marketplaceId === "ozon" && !clientId) {
      setVerifyError("Укажите Client ID Ozon");
      return;
    }
    if (marketplaceId === "yandex" && !campaignId) {
      setVerifyError("Укажите Campaign ID магазина");
      return;
    }
    if (verifying || verifyLockRef.current || cooldownSec > 0) return;

    verifyLockRef.current = true;
    setVerifying(true);
    setVerifyError(null);
    try {
      const { data: { session } } = await createBrowserClient().auth.getSession();
      if (!session) throw new Error("Войдите в аккаунт повторно.");
      const result = await verifyMarketplaceConnection(marketplaceId, conn, shopTitle, shopId);
      if (marketplaceId === "wildberries") {
        const wb = result as {
          tokenTypeLabel?: string;
          tokenRateLimitHint?: string;
          tokenWarning?: string;
        };
        if (wb.tokenTypeLabel) {
          setWbTokenHint(
            `${wb.tokenTypeLabel}${wb.tokenRateLimitHint ? ` · ${wb.tokenRateLimitHint}` : ""}`
          );
        }
      }
      onPatchMp({
        connection: {
          apiKey: storedRef(session.user.id, shopId, marketplaceId),
          clientId: marketplaceId === "ozon" ? clientId : conn.clientId,
          campaignId: marketplaceId === "yandex" ? campaignId : conn.campaignId,
          businessId:
            marketplaceId === "yandex" && "businessId" in result && result.businessId
              ? String(result.businessId)
              : conn.businessId,
          status: "active",
          sellerName: result.sellerName,
          verifiedAt: result.verifiedAt,
          unansweredCount: result.unansweredCount,
          premiumPlus: "premiumPlus" in result ? result.premiumPlus : conn.premiumPlus,
          reviewApiAvailable:
            "reviewApiAvailable" in result ? result.reviewApiAvailable : conn.reviewApiAvailable,
          lastError: "warning" in result && result.warning ? result.warning : undefined,
        },
      });
      if (
        marketplaceId === "ozon" &&
        "reviewApiAvailable" in result &&
        result.reviewApiAvailable === false
      ) {
        setVerifyError(null);
      }
      scheduleAutoRepliesSync(200);
    } catch (e) {
      const err = e as Error & { retryAfterSec?: number; premiumPlusRequired?: boolean };
      let message = err.message || "Не удалось проверить подключение";
      if (message.includes("Failed to fetch") || message.includes("связаться с сервером")) {
        message = "Не удалось связаться с сервером. Убедитесь, что сайт запущен, и попробуйте снова.";
      }
      setVerifyError(message);
      if (err.retryAfterSec && err.retryAfterSec > 0) {
        setCooldownUntil(Date.now() + err.retryAfterSec * 1000);
      }
      onPatchMp({
        connection: {
          status: "error",
          premiumPlus: err.premiumPlusRequired ? false : conn.premiumPlus,
          lastError: message,
        },
      });
    } finally {
      verifyLockRef.current = false;
      setVerifying(false);
    }
  };

  useEffect(() => {
    if (marketplaceId !== "ozon" || usage === "manual" || !showApiField) return;
    const clientId = conn.clientId?.trim() ?? "";
    const apiKey = conn.apiKey.trim();
    if (!clientId || !apiKey) return;
    if (verifying || cooldownSec > 0) return;

    const fingerprint = `${clientId}:${apiKey.slice(0, 12)}:${apiKey.length}`;
    if (autoVerifyKeyRef.current === fingerprint && conn.verifiedAt) return;
    if (autoVerifyKeyRef.current === fingerprint) return;

    autoVerifyKeyRef.current = fingerprint;
    void handleVerify();
  }, [
    marketplaceId,
    usage,
    showApiField,
    conn.clientId,
    conn.apiKey,
    conn.verifiedAt,
    verifying,
    cooldownSec,
  ]);

  const statusTone = isConnected ? "ok" : display.tone === "warn" ? "warn" : "muted";
  const rawError = verifyError || (conn.status === "error" && conn.lastError) || null;
  const errorText = rawError ? russianError(rawError) : null;
  const verifyDisabled =
    verifying ||
    cooldownSec > 0 ||
    !conn.apiKey.trim() ||
    (marketplaceId === "ozon" && !conn.clientId?.trim()) ||
    (marketplaceId === "yandex" && !conn.campaignId?.trim());

  const field =
    "h-[52px] w-full rounded-[14px] border border-[rgba(1,20,8,0.14)] bg-white px-4 text-[15px] text-[#011408] outline-none transition-[border-color,box-shadow] placeholder:text-[#8B988F] hover:border-[rgba(1,20,8,0.28)] focus:border-[#2E5A43] focus:shadow-[0_0_0_3px_rgba(185,255,75,0.45)]";
  const labelClass = "mb-2 block text-[14px] font-semibold text-[#011408]";

  return (
    <>
      <div className="grid w-full max-w-[1080px] gap-x-12 gap-y-8 pb-4 xl:grid-cols-[minmax(0,1fr)_340px]" style={wsSans}>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-4 border-b border-[rgba(1,20,8,0.1)] pb-6">
            <Image src={MARKETPLACE_ICON[marketplaceId]} alt="" width={56} height={56} className="h-14 w-14 shrink-0 rounded-[14px] object-cover" />
            <div className="min-w-0 flex-1">
              <p className="truncate text-[20px] font-bold tracking-[-0.025em] text-[#011408]">{shopTitle}</p>
              <p className="text-[13.5px] text-[#5B6B62]">
                {mpUi?.title ?? "Маркетплейс"}, {connectionType.toLowerCase().startsWith("api") ? `подключение по ${connectionType.replace("ключ", "ключу").replace("токен", "токену")}` : connectionType.toLowerCase()}
              </p>
            </div>
            <span
              className={`inline-flex h-9 items-center gap-2 rounded-full px-4 text-[13.5px] font-semibold ${
                statusTone === "ok" ? "bg-[#E9F7EF] text-[#1F7A4D]" : statusTone === "warn" ? "bg-[#FFF5DF] text-[#8A5A00]" : "bg-[rgba(1,20,8,0.06)] text-[#5B6B62]"
              }`}
            >
              <span className={`h-2 w-2 rounded-full ${statusTone === "ok" ? "bg-[#2FA36B]" : statusTone === "warn" ? "bg-[#F2B134]" : "bg-[#A7B2AB]"}`} aria-hidden />
              {display.label}
            </span>
          </div>

          <p className="mt-5 text-[14.5px] leading-relaxed text-[#5B6B62]">{display.detail}</p>

          {showApiField ? (
            <div className="mt-6 space-y-5">
              {marketplaceId === "ozon" && guide.clientIdLabel ? (
                <div>
                  <label htmlFor="marketplace-client-id" className={labelClass}>
                    {guide.clientIdLabel}
                  </label>
                  <input
                    id="marketplace-client-id"
                    type="text"
                    inputMode="numeric"
                    value={conn.clientId ?? ""}
                    onChange={(e) => patchClientId(e.target.value)}
                    placeholder={guide.clientIdPlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    className={field}
                  />
                </div>
              ) : null}

              {marketplaceId === "yandex" && guide.campaignIdLabel ? (
                <div>
                  <label htmlFor="marketplace-campaign-id" className={labelClass}>
                    {guide.campaignIdLabel}
                  </label>
                  <input
                    id="marketplace-campaign-id"
                    type="text"
                    inputMode="numeric"
                    value={conn.campaignId ?? ""}
                    onChange={(e) => patchCampaignId(e.target.value)}
                    placeholder={guide.campaignIdPlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    className={field}
                  />
                  <p className="mt-2 text-[12.5px] leading-relaxed text-[#5B6B62]">
                    Campaign ID — номер вашего магазина в Partner API: в кабинете «Настройки → API и модули».
                  </p>
                </div>
              ) : null}

              <div>
                <label htmlFor="marketplace-api-key" className={labelClass}>
                  {guide.apiKeyLabel}
                </label>
                <div className="relative">
                  <input
                    id="marketplace-api-key"
                    type={showKey ? "text" : "password"}
                    value={isStoredRef(conn.apiKey) ? "" : conn.apiKey}
                    onChange={(e) => patchKey(e.target.value)}
                    placeholder={isStoredRef(conn.apiKey) ? "Ключ сохранён. Вставьте новый для замены" : guide.apiKeyPlaceholder}
                    autoComplete="off"
                    spellCheck={false}
                    className={`${field} pr-14`}
                  />
                  <button
                    type="button"
                    disabled={isStoredRef(conn.apiKey)}
                    aria-label={showKey ? "Скрыть ключ" : "Показать ключ"}
                    onClick={() => setShowKey((v) => !v)}
                    className="absolute right-2 top-1/2 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-[10px] text-[#5B6B62] transition-colors hover:bg-black/[0.05] hover:text-[#011408]"
                  >
                    {showKey ? <EyeOff className="h-[18px] w-[18px]" /> : <Eye className="h-[18px] w-[18px]" />}
                  </button>
                </div>
                <p className="mt-2 text-[12.5px] leading-relaxed text-[#5B6B62]">
                  {guide.scopesHint}

                </p>
              </div>

              {conn.sellerName || (conn.apiKey.trim() && !showKey) ? (
                <dl className="grid gap-px overflow-hidden rounded-[16px] border border-[rgba(1,20,8,0.1)] bg-[rgba(1,20,8,0.08)] sm:grid-cols-3">
                  {[
                    ["Сохранённый ключ", conn.apiKey.trim() ? isStoredRef(conn.apiKey) ? "••••••••" : maskApiKey(conn.apiKey) : "не задан"],
                    ["Продавец", conn.sellerName || "появится после проверки"],
                    ["Без ответа", typeof conn.unansweredCount === "number" ? String(conn.unansweredCount) : "—"],
                  ].map(([k, v]) => (
                    <div key={k} className="min-w-0 bg-white px-4 py-3">
                      <dt className="text-[12.5px] text-[#5B6B62]">{k}</dt>
                      <dd className="mt-0.5 truncate text-[14.5px] font-semibold tabular-nums text-[#011408]" title={v}>
                        {v}
                      </dd>
                    </div>
                  ))}
                </dl>
              ) : null}

              {marketplaceId === "wildberries" && wbTokenHint && isConnected ? (
                <p className="text-[13px] text-[#5B6B62]">Тип токена: {wbTokenHint}</p>
              ) : null}

              {errorText ? (
                <p role="alert" className="flex items-start gap-2.5 rounded-[14px] bg-[#FFF5DF] px-4 py-3 text-[13.5px] leading-relaxed text-[#6B4600]">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                  {errorText}
                </p>
              ) : null}

              {supportsVerify ? (
                <button
                  type="button"
                  disabled={verifyDisabled}
                  onClick={() => void handleVerify()}
                  className="inline-flex h-12 w-full items-center justify-center gap-2.5 rounded-full bg-[#B9FF4B] px-7 text-[15px] font-bold text-[#011408] outline-none transition-[background-color,opacity] hover:bg-[#A8F032] focus-visible:shadow-[0_0_0_2px_#fff,0_0_0_4px_#579400] disabled:cursor-not-allowed disabled:opacity-40 sm:w-auto"
                >
                  {verifying ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <ShieldCheck className="h-[18px] w-[18px] text-[#B9FF4B]" />}
                  {cooldownSec > 0 ? `Подождите ${Math.ceil(cooldownSec / 60)} мин` : verifying ? "Проверяем…" : "Проверить подключение"}
                </button>
              ) : null}

              {marketplaceId === "ozon" && conn.verifiedAt && ozonSubscriptionStatus === "denied" ? (
                <OzonSubscriptionVerifyResult status="denied" />
              ) : null}
            </div>
          ) : (
            <p className="mt-6 rounded-[14px] bg-[rgba(1,20,8,0.04)] px-4 py-3.5 text-[14px] leading-relaxed text-[#5B6B62]">
              Сейчас выбран режим без API. Чтобы подключить кабинет, переключите источник на «Кабинет» в разделе «Режим ответов».
            </p>
          )}

          {onRemoveIntegration ? (
            <div className="mt-10 flex flex-wrap items-center justify-between gap-4 border-t border-[rgba(1,20,8,0.1)] pt-6">
              <p className="min-w-0 max-w-[460px] text-[13px] leading-relaxed text-[#5B6B62]">
                <span className="block text-[14px] font-semibold text-[#011408]">Отключить площадку</span>
                Сотрутся ключ, настройки, отзывы и история ответов этой площадки. Подключить заново можно в любой момент.
              </p>
              <button
                type="button"
                disabled={removingIntegration}
                onClick={() => setRemoveConfirmOpen(true)}
                className="inline-flex h-10 items-center gap-2 rounded-full border border-[rgba(179,55,45,0.35)] px-5 text-[13.5px] font-semibold text-[#B3372D] transition-colors hover:bg-[#FDEDEB] disabled:opacity-50"
              >
                {removingIntegration ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
                {removingIntegration ? "Удаляем…" : "Удалить интеграцию"}
              </button>
            </div>
          ) : null}
        </div>

        <aside className="h-fit min-w-0 rounded-[24px] bg-[#F4F8F3] p-6">
          <h3 className="text-[17px] font-bold tracking-[-0.02em] text-[#011408]">Где взять ключ</h3>
          <ol className="mt-5">
            {guide.steps.map((step, i) => (
              <li key={step.title} className="relative flex gap-3.5 pb-4 last:pb-0">
                {i < guide.steps.length - 1 ? <span className="absolute left-[13px] top-7 h-[calc(100%-28px)] w-px bg-[rgba(1,20,8,0.14)]" aria-hidden /> : null}
                <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white text-[13px] font-bold tabular-nums text-[#011408] shadow-[inset_0_0_0_1px_rgba(1,20,8,0.14)]">
                  {i + 1}
                </span>
                <span className="min-w-0 pt-1 text-[13.5px] leading-snug text-[#011408]">{step.title}</span>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => setGuideOpen(true)}
            className="mt-6 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full bg-[#B9FF4B] px-5 text-[14px] font-semibold text-[#011408] transition-colors hover:bg-[#A9F032]"
          >
            <BookOpen className="h-[18px] w-[18px]" />
            Инструкция со скриншотами
          </button>
          <a
            href={guide.cabinetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="mt-2.5 inline-flex h-11 w-full items-center justify-center gap-2 rounded-full border border-[rgba(1,20,8,0.16)] bg-white px-5 text-[14px] font-semibold text-[#011408] transition-colors hover:border-[#011408]"
          >
            Открыть кабинет продавца
            <ExternalLink className="h-4 w-4" />
          </a>
        </aside>
      </div>

      <WorkspaceApiGuideModal
        open={guideOpen}
        onClose={() => setGuideOpen(false)}
        marketplaceLabel={mpUi?.title ?? "Маркетплейс"}
        guide={guide}
      />

      <WorkspaceConfirmDialog
        open={removeConfirmOpen}
        title={`Удалить интеграцию ${mpUi?.title ?? "площадки"}?`}
        description="Будут сброшены подключение, настройки площадки, кэш отзывов и история ответов по этой площадке. Площадка исчезнет из списка — её можно добавить заново через мастер."
        confirmLabel="Удалить интеграцию"
        confirming={removingIntegration}
        onClose={() => {
          if (!removingIntegration) setRemoveConfirmOpen(false);
        }}
        onConfirm={async () => {
          if (!onRemoveIntegration) return;
          await onRemoveIntegration();
          setRemoveConfirmOpen(false);
        }}
      />
    </>
  );
}
