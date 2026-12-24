"use client";

import Image from "next/image";
import { ArrowRight, Check, ClipboardPaste, Eye, EyeOff, Loader2, Lock, TriangleAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { sellerHubApiGuide } from "@/lib/seller-hub/api-guide";
import { loadSellerHubWbConnectionStatus } from "@/lib/seller-hub/client-api";
import { connectError } from "@/lib/seller-hub/connect-errors";
import { sellerHubMarketplaceMeta } from "@/lib/seller-hub/nav";
import { tokenDaysLeft, tokenDaysText, tokenExpiryLevel } from "@/lib/seller-hub/token-expiry";
import { readWbTokenInfo, WB_CATEGORIES, WB_TOKEN_TYPE_NAME, wbConnectionError, type WbTokenInfo } from "@/lib/seller-hub/wb-token-info";
import { autoRepliesAuthorizedFetch } from "@/lib/auto-replies/auto-replies-fetch";
import type { UsageReport } from "@/lib/seller-hub/tariffs/usage";
import { formatInt, hubSans } from "./hub-ui";
import type { AccountProps } from "./hub-account";
import { ConnectGuide } from "./hub-account-connect-guide";
import { ConnectLoading } from "./hub-account-connect-loading";
import { BUTTON, ConnectManage, type ManageResult } from "./hub-account-connect-manage";
import { ConnectStatus, fmtDay } from "./hub-account-connect-status";
import { Help } from "./hub-account-usage-bits";
import { FRAMED, FRAMED_STYLE, plural } from "./hub-account-usage-hero";
import { PREVIEW_ON } from "./hub-account-usage-preview";
import { RING, SKIN } from "./hub-account-usage-skin";
import { useSellerHubDemo } from "./demo-context";

/**
 * Раздел «Подключения»: кабинет и плитки сверху, поле токена (светится, только когда пора что-то сделать) и инструкция рядом,
 * ниже управление и в самом конце другие площадки.
 */

/** Показ экрана на компьютере разработки: настоящие данные и токен не трогает. */
const DEMO: WbTokenInfo = { type: "base", categories: WB_CATEGORIES.slice(0, 7).map((c) => c.id), readOnly: false, expiresAt: null };
type Preview = "mine" | "off" | "ok" | "soon" | "load" | "error";
const PREVIEWS: Array<[Preview, string]> = [["mine", "Как сейчас"], ["off", "Не подключён"], ["ok", "Всё хорошо"], ["soon", "Пора менять"], ["load", "Загрузка"], ["error", "Ошибка"]];

export function HubAccountConnect({ connection, wbTokenDraft, onWbTokenDraftChange, onPatch, onVerify, onSync, onDisconnect, verifying, syncing, error, notice, phase, onOpenCatalog }: AccountProps) {
  const demoMode = useSellerHubDemo();
  const [showKey, setShowKey] = useState(false);
  const [pasteMsg, setPasteMsg] = useState<string | null>(null);
  const [saved, setSaved] = useState<WbTokenInfo | null | undefined>(undefined);
  const [preview, setPreview] = useState<Preview>(demoMode ? "ok" : "mine");
  /** Что нажали последним: по этому решаем, где показать ход и ошибку. */
  const [last, setLast] = useState<"token" | "sync" | "check" | "off">("token");
  const [openedAt] = useState(() => Date.now());
  const fieldRef = useRef<HTMLTextAreaElement | null>(null);

  const marketplaceId = connection.marketplaceId;
  const meta = sellerHubMarketplaceMeta(marketplaceId);
  const guide = sellerHubApiGuide(marketplaceId);
  const isWb = marketplaceId === "wildberries";
  const reallyConnected = connection.status === "active" && Boolean(connection.verifiedAt);
  const demo = demoMode || (PREVIEW_ON && preview !== "mine");
  const isConnected = demo ? preview === "ok" || preview === "soon" : reallyConnected;
  const draft = isWb ? wbTokenDraft : connection.apiKey;
  const draftKey = draft.trim();
  const busy = !demo && (verifying || syncing || phase === "checking" || phase === "loading");

  // Тип и права подключённого токена отдаёт сервер (сам токен в браузер не приходит). При сбое тихо повторяем.
  const [attempt, setAttempt] = useState(0);
  const settled = phase === "done" || phase === "verified";
  useEffect(() => {
    if (demoMode || !isWb || !reallyConnected) return;
    let off = false;
    let timer: number | undefined;
    const retry = () => {
      if (!off && attempt < 5) timer = window.setTimeout(() => setAttempt((n) => n + 1), 8000);
    };
    loadSellerHubWbConnectionStatus()
      .then((st) => {
        if (off) return;
        if (st.ok) setSaved(st.info ?? null);
        else retry();
      })
      .catch(retry);
    return () => {
      off = true;
      window.clearTimeout(timer);
    };
  }, [isWb, reallyConnected, settled, attempt, demoMode]);

  // Сколько товаров в кабинете и сколько входит в тариф: те же числа, по которым считается норма.
  const [room, setRoom] = useState<UsageReport["products"] | null>(null);
  useEffect(() => {
    if (demoMode || !reallyConnected) return;
    let off = false;
    autoRepliesAuthorizedFetch("/api/seller-hub/usage", { method: "GET", timeoutMs: 20_000 })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { report?: UsageReport } | null) => {
        if (!off && body?.report) setRoom(body.report.products);
      })
      .catch(() => undefined);
    return () => {
      off = true;
    };
  }, [reallyConnected, settled, demoMode]);

  const info = demo ? (!isConnected ? null : preview === "soon" ? { ...DEMO, type: "personal" as const } : { ...DEMO, categories: WB_CATEGORIES.map((c) => c.id) }) : isWb && reallyConnected ? saved : null;
  const expiresAt = demo ? (isConnected ? new Date(openedAt + (preview === "soon" ? 6 : 142) * 86_400_000).toISOString() : undefined) : (connection.tokenExpiresAt ?? info?.expiresAt ?? undefined);
  const days = tokenDaysLeft(expiresAt, openedAt);
  const products = demo ? { used: demoMode ? 4 : preview === "soon" ? 112 : 48, limit: 100 } : { used: room?.used ?? connection.catalogCount ?? null, limit: room && (room.used ?? connection.catalogCount) != null ? room.limit : null };
  const shownError = demo ? (preview === "error" ? "Токен не принят Wildberries." : null) : error;
  const shownPhase = demo ? (preview === "error" ? "error" : "idle") : phase;
  const toManage = !demo && isConnected && (last === "sync" || last === "check");
  // Свет вокруг поля — приглашение что-то сделать: подключить кабинет или заменить токен, у которого кончается срок.
  const glow = !isConnected || tokenExpiryLevel(days) !== "ok";
  /** Идёт подключение: вместо поля показываем ход загрузки. */
  const loadingStage = demo ? (preview === "load" ? "loading" : null) : last === "token" && (phase === "checking" || phase === "loading") ? phase : null;
  const draftError = isWb && draftKey ? wbConnectionError(draftKey) : null;
  const ready = Boolean(draftKey) && !demo && !draftError;

  const setDraft = (value: string) => {
    setPasteMsg(null);
    if (isWb) {
      onWbTokenDraftChange(value);
      // Сбрасываем только прошлую ошибку: состояние «подключён» приходит с сервера, набор текста его не отменяет.
      if (connection.status === "error") onPatch({ status: "idle", lastError: undefined });
      return;
    }
    onPatch({ apiKey: value, status: "idle", verifiedAt: undefined, lastError: undefined });
  };

  const focusField = useCallback(() => {
    fieldRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    fieldRef.current?.focus({ preventScroll: true });
  }, []);

  const paste = async () => {
    try {
      const text = (await navigator.clipboard.readText()).trim();
      if (!text) {
        setPasteMsg("В буфере пусто. Сначала скопируйте токен в кабинете Wildberries.");
        return;
      }
      setShowKey(false);
      setDraft(text);
    } catch {
      fieldRef.current?.focus();
      setPasteMsg("Браузер не дал прочитать буфер. Нажмите Ctrl+V в поле.");
    }
  };

  const submit = () => {
    if (!ready || busy) return;
    setLast("token");
    onVerify(isConnected ? "replace" : "connect");
  };

  const manage: ManageResult = toManage ? { kind: last as "sync" | "check", busy, error, notice, done: phase === "done" || phase === "verified" } : null;

  return (
    <div className="space-y-4" style={hubSans}>
      {PREVIEW_ON ? (
        <div className="flex flex-wrap items-center justify-end gap-1" aria-label="Показ состояний, виден только на этом компьютере">
          {PREVIEWS.map(([id, label]) => (
            <button key={id} type="button" onClick={() => setPreview(id)} aria-pressed={preview === id} className={`h-7 rounded-full px-2.5 text-[12px] font-medium ${RING}`} style={{ color: preview === id ? SKIN.ink : SKIN.faint, backgroundColor: preview === id ? SKIN.panel : "transparent" }}>
              {label}
            </button>
          ))}
        </div>
      ) : null}

      <ConnectStatus
        key={preview}
        logo={meta.logo}
        marketName={meta.name}
        sellerName={demo ? null : (connection.sellerName?.trim() ?? null)}
        connected={isConnected}
        failed={demo ? preview === "error" : connection.status === "error"}
        syncedAt={demo ? null : (connection.lastSyncAt ?? null)}
        info={info}
        isWb={isWb}
        days={days}
        expiresAt={expiresAt}
        products={products}
        onReplace={demoMode ? () => undefined : focusField}
      />

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,520px)] xl:items-start">
        <div className="min-w-0 space-y-4">
        {/* Поле токена: главное место раздела */}
        {demoMode ? <section aria-label="Токен" className={`${FRAMED} min-w-0 p-5 sm:p-6`} style={FRAMED_STYLE}><h2 className="text-[20px] font-bold">Демонстрационное подключение</h2><p className="mt-3 text-[14px]" style={{ color: SKIN.muted }}>Токен не используется. Для собственного магазина подключите Wildberries в рабочем кабинете.</p></section> : <section aria-label="Токен" className={`${FRAMED} min-w-0 p-5 sm:p-6`} style={FRAMED_STYLE}>
          <div className="flex items-center gap-2.5">
            <label htmlFor="wb-token" className="text-[22px] font-bold leading-7 tracking-[-0.025em] [text-wrap:balance]" style={{ color: SKIN.ink }}>
              {isConnected ? "Заменить токен" : `Вставьте токен ${meta.name}`}
            </label>
            <Help about="Токен" lines={[isConnected ? "Нужно, только когда вы создали новый." : "Ключ, по которому KARTO видит ваш кабинет.", isConnected && "Прежний работает, пока не принят новый.", "Хранится на сервере зашифрованным, в браузере не остаётся."]} />
          </div>

          {loadingStage ? (
            <ConnectLoading stage={loadingStage} lastCount={demo ? 150 : connection.catalogCount} />
          ) : (
            <>
          <div className={glow ? "hub-glow mt-4" : "mt-4"} data-quiet={Boolean(draft)}>
            <div className={`overflow-hidden rounded-[16px] bg-white ${glow ? "" : "border border-[#D3DAD5] transition-[border-color,box-shadow] duration-200 focus-within:border-[#7A2BC4] focus-within:shadow-[0_0_0_3px_rgba(122,43,196,0.13)]"}`}>
              <textarea
                id="wb-token"
                ref={fieldRef}
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    submit();
                  }
                }}
                rows={4}
                spellCheck={false}
                autoComplete="off"
                autoCapitalize="off"
                placeholder={guide.apiKeyPlaceholder}
                disabled={busy}
                className="block min-h-[124px] w-full resize-none border-0 bg-transparent px-4 py-4 font-mono text-[13.5px] leading-[1.7] outline-none placeholder:font-sans placeholder:text-[15px] placeholder:text-[#8B958E] disabled:opacity-60"
                style={{ color: SKIN.ink, wordBreak: "break-all", WebkitTextSecurity: showKey ? "none" : "disc" } as React.CSSProperties}
              />
              <div className="flex flex-wrap items-center gap-1.5 px-2.5 pb-2.5">
                <Tool onClick={() => void paste()} disabled={busy} icon={<ClipboardPaste />}>
                  Вставить
                </Tool>
                {draft ? (
                  <>
                    <Tool onClick={() => setShowKey((v) => !v)} icon={showKey ? <EyeOff /> : <Eye />}>
                      {showKey ? "Скрыть" : "Показать"}
                    </Tool>
                    <Tool onClick={() => { setShowKey(false); setDraft(""); fieldRef.current?.focus(); }} disabled={busy} icon={<X />}>
                      Очистить
                    </Tool>
                    <span className="ml-auto pr-1.5 text-[12px] tabular-nums" style={{ color: SKIN.faint }}>
                      {formatInt(draftKey.length)} {plural(draftKey.length, "символ", "символа", "символов")}
                    </span>
                  </>
                ) : null}
              </div>
            </div>
          </div>

          <Checks draftKey={draftKey} isWb={isWb} nowMs={openedAt} pasteMsg={pasteMsg} />

          <button type="button" onClick={submit} disabled={!ready || busy} className={`mt-4 inline-flex h-[50px] w-full items-center justify-center gap-2.5 rounded-[14px] text-[15px] font-semibold transition-[filter,transform,box-shadow] duration-150 hover:brightness-110 active:scale-[0.98] disabled:pointer-events-none ${RING}`} style={ready ? { color: "#fff", background: "linear-gradient(180deg, #8B3BD6, #6A1FB5)", boxShadow: "0 14px 24px -14px #6A1FB5" } : { color: SKIN.faint, backgroundColor: SKIN.panel }}>
            {verifying ? <Loader2 className="h-5 w-5 animate-spin motion-reduce:animate-none" aria-hidden /> : null}
            {verifying ? "Проверяем" : isConnected ? "Заменить токен" : "Подключить и загрузить товары"}
            {verifying ? null : <ArrowRight className="h-[18px] w-[18px]" strokeWidth={2.2} aria-hidden />}
          </button>
          <p className="mt-2.5 flex items-center justify-center gap-1.5 text-[12px]" style={{ color: SKIN.faint }}>
            <Lock className="h-3.5 w-3.5 shrink-0" aria-hidden />
            Токен шифруется и хранится на сервере
          </p>
            </>
          )}

          {toManage || loadingStage || (draftError && last === "token") ? null : (
            <Progress
              phase={shownPhase}
              count={connection.catalogCount}
              error={shownError}
              notice={demo ? null : notice}
              accepted={!demo && isConnected && last === "token" && !draftKey}
              onOpenCatalog={onOpenCatalog}
              onRetry={demo ? undefined : draftKey ? submit : isConnected ? () => { setLast("token"); onSync(); } : undefined}
            />
          )}
        </section>}

      {isConnected || (!demo && connection.verifiedAt) ? (
        <ConnectManage
          marketName={meta.name}
          cabinetUrl={guide.cabinetUrl}
          result={manage}
          busy={busy}
          connected={isConnected && !demo}
          canDisconnect={!demo}
          disconnectError={last === "off" && !demo ? error : null}
          onSync={() => {
            setLast("sync");
            onSync();
          }}
          onCheck={() => {
            setLast("check");
            onVerify("recheck");
          }}
          onDisconnect={() => {
            setLast("off");
            setSaved(undefined);
            onDisconnect();
          }}
        />
      ) : null}
        </div>

        <ConnectGuide guide={guide} isWb={isWb} onDone={focusField} />
      </div>

      {/* Другие площадки: в самом конце раздела */}
      <section aria-label="Другие площадки" className={`${FRAMED} min-w-0 p-5`} style={FRAMED_STYLE}>
        <h2 className="text-[17px] font-semibold tracking-[-0.015em]" style={{ color: SKIN.ink }}>
          Другие площадки
        </h2>
        <ul className="mt-3 grid gap-px overflow-hidden rounded-[16px] sm:grid-cols-2" style={{ backgroundColor: SKIN.line, boxShadow: `0 0 0 1px ${SKIN.line}` }}>
          {(["ozon", "yandex"] as const).map((id) => {
            const m = sellerHubMarketplaceMeta(id);
            return (
              <li key={id} className="flex min-w-0 items-center gap-3.5 bg-white px-4 py-3.5 sm:px-5">
                <span className="relative h-11 w-11 shrink-0 overflow-hidden rounded-[13px]" style={{ outline: "1px solid rgba(0,0,0,0.1)", outlineOffset: -1 }}>
                  <Image src={m.logo} alt="" fill className="object-cover" sizes="44px" unoptimized />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[15px] font-semibold leading-5" style={{ color: SKIN.ink }}>
                    {m.name}
                  </span>
                  <span className="block text-[12.5px] leading-[18px]" style={{ color: SKIN.muted }}>
                    Подключение появится позже
                  </span>
                </span>
                <span className="shrink-0 rounded-full px-3 py-1 text-[12.5px] font-medium" style={{ color: SKIN.muted, backgroundColor: SKIN.panel }}>
                  Скоро
                </span>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}

function Tool({ children, icon, onClick, disabled }: { children: ReactNode; icon: ReactNode; onClick: () => void; disabled?: boolean }) {
  return (
    <button type="button" onClick={onClick} disabled={disabled} className={`inline-flex h-9 items-center gap-1.5 rounded-[10px] px-3 text-[12.5px] font-semibold transition-[background-color,transform,opacity] duration-150 hover:bg-[#EDF1EE] active:scale-[0.96] disabled:cursor-not-allowed disabled:opacity-40 [&>svg]:h-3.5 [&>svg]:w-3.5 ${RING}`} style={{ color: SKIN.ink, backgroundColor: SKIN.panel }}>
      {icon}
      {children}
    </button>
  );
}

type Verdict = { tone: "ok" | "warn" | "bad"; title: string; text?: string };

/** Разбор вставленного токена прямо в браузере: до отправки видно, тот ли это ключ. */
function checksOf(draftKey: string, isWb: boolean, nowMs: number): Verdict[] {
  if (!isWb) return [];
  const info = draftKey.length > 80 ? readWbTokenInfo(draftKey) : null;
  if (!info) return [{ tone: "warn", title: "Вставлен не целиком", text: "Это длинная строка из трёх частей через точку." }];
  const list: Verdict[] = [];
  const typeText: Record<WbTokenInfo["type"], [Verdict["tone"], string | undefined]> = {
    base: ["ok", undefined],
    personal: ["bad", wbConnectionError(draftKey) ?? undefined],
    service: ["warn", "Работает только со своим сервисом. Для KARTO создайте базовый."],
    test: ["bad", "Это песочница, настоящих данных по нему нет."],
    unknown: ["warn", "Проверим при подключении."],
  };
  list.push({ tone: typeText[info.type][0], title: `${WB_TOKEN_TYPE_NAME[info.type]} токен`, text: typeText[info.type][1] });
  const days = tokenDaysLeft(info.expiresAt, nowMs);
  if (info.expiresAt && days != null) list.push(days <= 0 ? { tone: "bad", title: "Срок истёк", text: "Создайте новый токен в кабинете Wildberries." } : { tone: "ok", title: `Действует ${tokenDaysText(days)}, до ${fmtDay(info.expiresAt)}` });
  if (info.categories) {
    const missing = WB_CATEGORIES.filter((c) => !info.categories!.includes(c.id));
    list.push({
      tone: missing.length === 0 ? "ok" : missing.some((c) => c.required) ? "bad" : "warn",
      title: `Доступы ${info.categories.length} из ${WB_CATEGORIES.length}`,
      text: missing.length === 0 ? (info.readOnly ? "Только на чтение: менять в кабинете не сможем." : undefined) : `Не открыто: ${missing.map((c) => c.label).join(", ")}.`,
    });
  }
  return list;
}

function Checks({ draftKey, isWb, nowMs, pasteMsg }: { draftKey: string; isWb: boolean; nowMs: number; pasteMsg: string | null }) {
  const list = draftKey ? checksOf(draftKey, isWb, nowMs) : [];
  const look = { ok: { wash: SKIN.accentSoft, mark: "#3E8A0B" }, warn: { wash: SKIN.lowWash, mark: SKIN.low }, bad: { wash: SKIN.emptyWash, mark: SKIN.empty } } as const;
  const explain = list.filter((c) => c.text);
  return (
    <div aria-live="polite">
      {pasteMsg ? (
        <p className="mt-3 rounded-[12px] px-3.5 py-2.5 text-[13px] leading-5" style={{ backgroundColor: SKIN.lowWash, color: SKIN.low }}>
          {pasteMsg}
        </p>
      ) : null}
      {list.length ? (
        <ul className="mt-3.5 flex flex-wrap gap-2">
          {list.map((c) => (
            <li key={c.title} className="hub-rise inline-flex min-h-8 items-center gap-2 rounded-full py-1 pl-1.5 pr-3 text-[12.5px] font-semibold" style={{ backgroundColor: look[c.tone].wash, color: SKIN.ink }}>
              <span aria-hidden className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: look[c.tone].mark }}>
                {c.tone === "ok" ? <Check className="h-3 w-3" strokeWidth={3.2} /> : c.tone === "warn" ? <TriangleAlert className="h-3 w-3" strokeWidth={2.4} /> : <X className="h-3 w-3" strokeWidth={3} />}
              </span>
              {c.title}
            </li>
          ))}
        </ul>
      ) : null}
      {explain.length ? (
        <ul className="mt-2 space-y-1">
          {explain.map((c) => (
            <li key={c.title} className="text-[12.5px] leading-[18px]" style={{ color: look[c.tone].mark }}>
              {c.text}
            </li>
          ))}
        </ul>
      ) : null}
    </div>
  );
}

/** Итог подключения: получилось, ещё читается или почему нет и что нажать. */
function Progress({ phase, count, error, notice, accepted, onOpenCatalog, onRetry }: { phase: AccountProps["phase"]; count?: number; error: string | null; notice: string | null; /** Токен уже принят, не получилась только загрузка товаров. */ accepted: boolean; onOpenCatalog: () => void; onRetry?: () => void }) {
  if (error) {
    const e = connectError(error);
    return (
      <div role="alert" className="hub-rise mt-4 flex gap-3 rounded-[16px] p-4" style={{ backgroundColor: SKIN.emptyWash }}>
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-white" style={{ color: SKIN.empty }}>
          <TriangleAlert className="h-[18px] w-[18px]" strokeWidth={2} />
        </span>
        <div className="min-w-0">
          <p className="text-[14.5px] font-semibold leading-5" style={{ color: SKIN.empty }}>
            {accepted ? "Токен принят, но товары не загрузились" : e.title}
          </p>
          <p className="mt-0.5 text-[13px] leading-[19px] [text-wrap:pretty]" style={{ color: SKIN.ink }}>
            {e.text}
          </p>
          {e.fix === "retry" && onRetry ? (
            <button type="button" onClick={onRetry} className={`${BUTTON} mt-2.5 bg-white`} style={{ color: SKIN.ink }}>
              Повторить
            </button>
          ) : null}
        </div>
      </div>
    );
  }
  if (phase === "done") {
    return (
      <div role="status" className="hub-rise mt-4 flex flex-wrap items-center gap-3 rounded-[16px] p-4" style={{ backgroundColor: "#EAF7EF" }}>
        <span aria-hidden className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full text-white" style={{ backgroundColor: "#22A55B" }}>
          <Check className="h-[18px] w-[18px]" strokeWidth={3} />
        </span>
        <p className="min-w-0 flex-1 text-[14.5px] font-semibold leading-5" style={{ color: SKIN.ink }}>
          {count != null ? `Загружено товаров: ${formatInt(count)}` : (notice ?? "Готово")}
        </p>
        <button type="button" onClick={onOpenCatalog} className={`${BUTTON} bg-white`} style={{ color: SKIN.ink }}>
          Открыть товары
          <ArrowRight className="h-4 w-4" aria-hidden />
        </button>
      </div>
    );
  }
  return notice ? (
    <p role="status" className="hub-rise mt-4 rounded-[14px] px-4 py-3 text-[13.5px] leading-5" style={{ backgroundColor: SKIN.panel, color: SKIN.ink }}>
      {notice}
    </p>
  ) : null;
}
