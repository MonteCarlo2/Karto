"use client";

import { BackToWorkshop } from "@/components/workshop/back-to-workshop";
import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { motion, AnimatePresence, LayoutGroup } from "framer-motion";
import {
  BarChart3,
  ChevronDown,
  MessageSquareText,
  PanelLeftClose,
  PanelLeftOpen,
  Plug,
  Plus,
  Settings2,
  Trash2,
} from "lucide-react";
import type { ComponentType } from "react";
import { KartoLogoMark, Logo } from "@/components/ui/logo";
import { ContactQuestionModal } from "@/components/ui/contact-question-modal";
import type { AutoRepliesMarketplaceId } from "@/lib/auto-replies/types";
import { AUTO_REPLIES_MARKETPLACE_UI } from "@/lib/auto-replies/workspace-prefs";
import type { WorkspaceArea } from "./workspace-shell";
import { WorkspaceConfirmDialog } from "./workspace-confirm-dialog";

const sans = {
  fontFamily: "var(--font-geist-sans), system-ui, sans-serif",
} as const;

const serif = {
  fontFamily: "var(--font-auto-replies-serif), var(--font-playfair), Georgia, serif",
} as const;

/** Развёрнутая панель — компактная, как в макете настроек. */
export const SIDEBAR_W_EXPANDED = 328;
/** Свёрнутая панель (Ответы) — чуть шире, крупные иконки. */
export const SIDEBAR_W_COLLAPSED = 108;

const MARKETPLACE_COMPACT_ICON_SRC: Record<AutoRepliesMarketplaceId, string> = {
  wildberries: "/logos/marketplace-wildberries-app.png",
  ozon: "/logos/marketplace-ozon-app.png",
  yandex: "/logos/marketplace-yandex-market-app.png",
};

const easeOut = [0.32, 0.72, 0, 1] as const;

function SidebarAreaButton({
  active,
  onClick,
  Icon,
  title,
  badge,
  collapsed = false,
  note,
}: {
  note?: string;
  active: boolean;
  onClick: () => void;
  Icon: ComponentType<{ className?: string; strokeWidth?: number }>;
  title: string;
  badge?: number;
  collapsed?: boolean;
}) {
  if (collapsed) {
    // Тот же значок в той же плитке, что и в развёрнутом меню: меняется только ширина.
    return (
      <button
        type="button"
        title={title}
        aria-label={title}
        aria-current={active ? "page" : undefined}
        onClick={onClick}
        className="group relative mx-auto flex h-[60px] w-[60px] items-center justify-center rounded-[18px] outline-none transition-colors hover:bg-[#011408]/[0.035] focus-visible:ring-2 focus-visible:ring-[#579400]"
        style={sans}
      >
        {active ? (
          <span className="absolute inset-0 rounded-[18px] border border-[#A5E83A] bg-gradient-to-r from-[#E5FBD0] to-white shadow-[0_12px_24px_-18px_rgba(87,148,0,0.7)]" aria-hidden />
        ) : null}
        <span
          className={`relative flex h-11 w-11 items-center justify-center rounded-[14px] transition-colors ${
            active ? "bg-[#B9FF4B] text-[#011408]" : "border border-[rgba(1,20,8,0.12)] bg-white text-[#33433A] group-hover:border-[rgba(1,20,8,0.28)]"
          }`}
        >
          <Icon className="h-[1.3rem] w-[1.3rem]" strokeWidth={2.1} />
        </span>
        {badge != null && badge > 0 ? (
          <span
            aria-label={`${badge} неотвеченных отзывов`}
            className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#2E5A43] px-1 text-[10px] font-bold leading-none text-[#F4FFE0] shadow-[0_0_0_2px_#FFFFFF]"
          >
            {badge > 99 ? "99+" : badge}
          </span>
        ) : null}
      </button>
    );
  }

  return (
    <button
      type="button"
      onClick={onClick}
      aria-current={active ? "page" : undefined}
      className="group relative flex w-full items-center gap-3 rounded-[18px] p-2 text-left outline-none transition-colors hover:bg-[#011408]/[0.035] focus-visible:ring-2 focus-visible:ring-[#579400]"
      style={sans}
    >
      {active ? (
        <motion.span
          layoutId="ws-sidebar-active"
          className="absolute inset-0 rounded-[18px] border border-[#A5E83A] bg-gradient-to-r from-[#E5FBD0] to-white shadow-[0_12px_24px_-18px_rgba(87,148,0,0.7)]"
          transition={{ type: "spring", stiffness: 420, damping: 36 }}
          aria-hidden
        />
      ) : null}
      <span
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-[14px] transition-colors ${
          active ? "bg-[#B9FF4B] text-[#011408]" : "border border-[rgba(1,20,8,0.12)] bg-white text-[#33433A] group-hover:border-[rgba(1,20,8,0.28)]"
        }`}
      >
        <Icon className="h-[1.3rem] w-[1.3rem]" strokeWidth={2.1} />
      </span>
      <span className="relative min-w-0 flex-1">
        <span className="block truncate text-[15.5px] font-bold tracking-[-0.02em] text-[#011408]">{title}</span>
        {note ? <span className="block truncate text-[12px] leading-snug text-[#6B776F]">{note}</span> : null}
      </span>
      {badge != null && badge > 0 ? (
        <span
          aria-label={`${badge} неотвеченных отзывов`}
          className="relative flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full bg-[#2E5A43] px-1.5 text-[11px] font-bold leading-none text-[#F4FFE0]"
        >
          {badge > 99 ? "99+" : badge}
        </span>
      ) : null}
    </button>
  );
}

function MarketplaceIconButton({
  mp,
  connected,
  active,
  collapsed,
  onSelect,
  onConnect,
}: {
  mp: (typeof AUTO_REPLIES_MARKETPLACE_UI)[number];
  connected: boolean;
  active: boolean;
  collapsed: boolean;
  onSelect: () => void;
  onConnect: () => void;
}) {
  const logoSrc = MARKETPLACE_COMPACT_ICON_SRC[mp.id];
  const sizePx = collapsed ? 48 : 56;
  const iconSize = collapsed ? "h-12 w-12" : "h-[52px] w-[52px]";

  return (
    <button
      type="button"
      aria-label={
        connected
          ? active
            ? `${mp.title} — активная площадка`
            : `Переключиться на ${mp.title}`
          : `Добавить ${mp.title}`
      }
      aria-current={active ? "true" : undefined}
      onClick={() => (connected ? onSelect() : onConnect())}
      className={`relative flex shrink-0 items-center justify-center outline-none transition duration-200 hover:opacity-95 focus-visible:ring-2 focus-visible:ring-[#011408]/25 ${
        collapsed ? "h-12 w-12" : "h-14 w-14"
      } ${connected && !active ? "opacity-[0.9] hover:opacity-100" : ""}`}
    >
      <span className="relative inline-flex items-center justify-center">
        {connected && active ? (
          <motion.span
            layoutId="marketplace-active-indicator"
            className="pointer-events-none absolute -inset-[3px] rounded-[24%] shadow-[0_0_0_1.5px_rgba(1,20,8,0.34),0_6px_18px_-12px_rgba(46,90,67,0.22)]"
            transition={{ type: "spring", stiffness: 380, damping: 32 }}
            aria-hidden
          />
        ) : null}
        <Image
          src={logoSrc}
          alt={mp.title}
          width={144}
          height={144}
          className={`relative z-[1] shrink-0 rounded-[22%] object-cover ${iconSize} ${
            connected
              ? active
                ? "opacity-100"
                : "shadow-[0_0_0_1px_rgba(46,90,67,0.14)]"
              : "opacity-50 saturate-[0.55] grayscale-[25%]"
          }`}
          sizes={`${sizePx}px`}
        />
        {!connected ? (
          <span className="pointer-events-none absolute -bottom-0.5 -right-0.5 z-[2] flex h-[1.125rem] w-[1.125rem] items-center justify-center rounded-full bg-white text-[#141414] shadow ring-1 ring-white/90">
            <Plus className="h-3 w-3" strokeWidth={2.8} />
          </span>
        ) : null}
      </span>
    </button>
  );
}

export type WorkspaceSidebarProps = {
  collapsed: boolean;
  onCollapsedChange: (collapsed: boolean) => void;
  workspaceArea: WorkspaceArea;
  onSelectArea: (area: WorkspaceArea) => void;
  inboxBadge: number;
  usage: string;
  repliesRemaining: number | null;
  welcomeRemaining?: number | null;
  paidRemaining?: number | null;
  repliesPeriodEnd?: string | null;
  user?: { id: string; email?: string; user_metadata?: { name?: string; full_name?: string } } | null;
  currentShopName: string;
  shops: { id: string; name: string }[];
  selectedShopId: string;
  onSelectShop: (id: string) => void;
  onAddShop: (name: string) => void;
  onDeleteShop: (id: string) => void | Promise<void>;
  deletingShopId?: string | null;
  connectedMarketplaces: AutoRepliesMarketplaceId[];
  activeMarketplace: AutoRepliesMarketplaceId;
  onSelectMarketplace: (id: AutoRepliesMarketplaceId) => void;
  onConnectMarketplace: (id: AutoRepliesMarketplaceId) => void;
};

export function WorkspaceSidebar({
  collapsed,
  onCollapsedChange,
  workspaceArea,
  onSelectArea,
  inboxBadge,
  usage,
  repliesRemaining,
  welcomeRemaining,
  paidRemaining,
  repliesPeriodEnd,
  user,
  currentShopName,
  shops,
  selectedShopId,
  onSelectShop,
  connectedMarketplaces,
  activeMarketplace,
  onSelectMarketplace,
  onConnectMarketplace,
  onAddShop,
  onDeleteShop,
  deletingShopId = null,
}: WorkspaceSidebarProps) {
  const width = collapsed ? SIDEBAR_W_COLLAPSED : SIDEBAR_W_EXPANDED;
  const [contactOpen, setContactOpen] = useState(false);
  const welcome = welcomeRemaining ?? 0;
  const paid = paidRemaining ?? 0;

  return (
    <motion.aside
      initial={false}
      animate={{ width }}
      transition={{ duration: 0.42, ease: easeOut }}
      className={`relative z-10 flex h-full min-h-0 shrink-0 flex-col overflow-hidden border-[#E1E7E2]/65 max-lg:border-b max-lg:border-[#CDD5CF]/55 lg:border-e ${
        workspaceArea === "inbox" ? "bg-[#FFFFFF]" : "bg-[#FFFFFF]"
      }`}
      style={sans}
    >
      <div
        className={`flex shrink-0 justify-center ${
          collapsed ? "px-3.5 pt-7 lg:pt-8" : "w-full px-4 pt-5 lg:px-5 lg:pt-6"
        }`}
      >
        <Link
          href="/"
          className={`outline-none ${collapsed ? "" : "block w-full"}`}
          aria-label="На главную KARTO"
        >
          <motion.div
            layout
            transition={{ layout: { duration: 0.42, ease: easeOut } }}
            className={collapsed ? undefined : "w-full"}
          >
            {collapsed ? (
              <KartoLogoMark size={64} />
            ) : (
              <Logo
                maxWidth={304}
                maxHeight={124}
                className="w-full justify-center"
              />
            )}
          </motion.div>
        </Link>
      </div>

      <div className={`flex shrink-0 justify-center ${collapsed ? "pt-2" : "pt-1"}`}>
        <BackToWorkshop compact={collapsed} />
      </div>

      <div className="relative z-30 shrink-0 overflow-visible">
        <AnimatePresence initial={false}>
          {!collapsed ? (
            <motion.div
              key="shops-expanded"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.2, ease: easeOut }}
              className="px-3.5 lg:px-5"
            >
              <div className="mt-5">
                <p className="text-center text-[13px] font-semibold text-[#5B6B62]">
                  Магазины
                </p>
                <ShopPicker
                  currentShopName={currentShopName}
                  shops={shops}
                  selectedShopId={selectedShopId}
                  onSelectShop={onSelectShop}
                  onAddShop={onAddShop}
                  onDeleteShop={onDeleteShop}
                  deletingShopId={deletingShopId}
                />
              </div>
            </motion.div>
          ) : null}
        </AnimatePresence>

        <motion.div
          layout
          role="group"
          aria-label="Площадки"
          transition={{ layout: { duration: 0.42, ease: easeOut } }}
          className={
            collapsed
              ? "mx-auto mt-6 flex w-fit flex-col items-center gap-3 rounded-[22px] border border-[rgba(1,20,8,0.1)] bg-[#F6F8F4] p-2.5"
              : "mx-auto mt-3.5 flex w-fit items-center justify-center gap-3 rounded-[22px] border border-[rgba(1,20,8,0.1)] bg-[#F6F8F4] p-2.5"
          }
        >
          <LayoutGroup id="marketplace-switcher">
            {AUTO_REPLIES_MARKETPLACE_UI.map((mp) => (
              <motion.div key={mp.id} layout transition={{ duration: 0.42, ease: easeOut }}>
                <MarketplaceIconButton
                  mp={mp}
                  collapsed={collapsed}
                  connected={connectedMarketplaces.includes(mp.id)}
                  active={activeMarketplace === mp.id}
                  onSelect={() => onSelectMarketplace(mp.id)}
                  onConnect={() => onConnectMarketplace(mp.id)}
                />
              </motion.div>
            ))}
          </LayoutGroup>
        </motion.div>
      </div>

      <nav className="relative z-10 mt-3 flex min-h-0 flex-1 flex-col border-t border-[#CDD5CF]/75 px-2.5 pt-5 lg:px-3.5 lg:pt-6">
        <div className={`flex flex-col ${collapsed ? "gap-2" : "gap-1.5"}`}>
          <SidebarAreaButton
            collapsed={collapsed}
            active={workspaceArea === "settings"}
            onClick={() => onSelectArea("settings")}
            Icon={Settings2}
            title="Основное"
            note="Режим, подписи, обучение"
          />
          <SidebarAreaButton
            collapsed={collapsed}
            active={workspaceArea === "inbox"}
            onClick={() => onSelectArea("inbox")}
            Icon={MessageSquareText}
            title="Ответы"
            note="Лента отзывов"
            badge={inboxBadge}
          />
          <SidebarAreaButton
            collapsed={collapsed}
            active={workspaceArea === "analytics"}
            onClick={() => onSelectArea("analytics")}
            Icon={BarChart3}
            title="Аналитика"
            note="Оценки и динамика"
          />
          <SidebarAreaButton
            collapsed={collapsed}
            active={workspaceArea === "integration"}
            onClick={() => onSelectArea("integration")}
            Icon={Plug}
            title="Кабинет и API"
            note="Ключ и подключение"
          />
        </div>

        <div className="mt-auto border-t border-[#CDD5CF]/55 py-3">
          {collapsed ? (
            <button
              type="button"
              title="Раскрыть меню"
              onClick={() => onCollapsedChange(false)}
              className="mx-auto flex w-[60px] flex-col items-center gap-1.5 rounded-[18px] border border-[rgba(1,20,8,0.12)] bg-white py-3 text-[#33433A] transition-colors hover:border-[rgba(1,20,8,0.28)]"
            >
              <PanelLeftOpen className="h-5 w-5" strokeWidth={2.1} />
              <span className="text-[10px] font-semibold">Меню</span>
            </button>
          ) : workspaceArea === "inbox" ? (
            <button
              type="button"
              title="Свернуть меню"
              onClick={() => onCollapsedChange(true)}
              className="mb-3 flex w-full items-center justify-center gap-2 rounded-xl border border-[#E1E7E2]/80 bg-[#FFFFFF]/80 px-3 py-2.5 text-[12px] font-semibold text-[#33433A] transition-colors hover:bg-white"
            >
              <PanelLeftClose className="h-4 w-4" strokeWidth={2.1} />
              Свернуть меню
            </button>
          ) : null}

          {!collapsed ? (
            <>
              {workspaceArea === "inbox" ? (
                <div className="mb-3 border-t border-[#CDD5CF]/40 pt-3" />
              ) : null}
              <div className="rounded-[20px] border border-[rgba(1,20,8,0.14)] bg-gradient-to-br from-[#F3FBE4] via-white to-white p-4">
                <p className="text-[13px] font-semibold text-[#3E4C3F]">Остаток по тарифу</p>
                <p className="mt-1.5 flex items-baseline gap-2">
                  <span
                    className="text-[40px] font-semibold leading-none tracking-[-0.05em] tabular-nums text-[#011408]"
                    style={{ fontFamily: "var(--font-geist-mono), ui-monospace, monospace" }}
                  >
                    {repliesRemaining == null ? "…" : repliesRemaining.toLocaleString("ru-RU")}
                  </span>
                  <span className="text-[13px] font-medium text-[#636C61]">ответов</span>
                </p>
                <p className="mt-2 text-[12.5px] leading-snug text-[#636C61]">
                  {welcome > 0 && paid > 0
                    ? `Из них ${welcome.toLocaleString("ru-RU")} бесплатных и ${paid.toLocaleString("ru-RU")} по пакету`
                    : welcome > 0
                      ? "Бесплатные ответы без срока"
                      : "Осталось по пакету"}
                  {paid > 0 && repliesPeriodEnd
                    ? `, до ${new Intl.DateTimeFormat("ru-RU", { day: "numeric", month: "long" }).format(new Date(repliesPeriodEnd))}`
                    : ""}
                </p>
                {repliesRemaining === 0 && usage !== "manual" ? (
                  <p className="mt-2 rounded-lg bg-[#fff4e6] px-2.5 py-2 text-[12px] leading-snug text-[#8a5a12]">
                    Автономный режим остановлен — пополните пакет, чтобы снова генерировать и отправлять ответы.
                  </p>
                ) : null}
                <Link
                  href="/#pricing"
                  className="mt-3 flex h-10 items-center justify-center rounded-full bg-[#B9FF4B] text-[13.5px] font-bold text-[#011408] transition-colors hover:bg-[#A8F032]"
                >
                  Пополнить пакет
                </Link>
              </div>
              <button
                type="button"
                onClick={() => setContactOpen(true)}
                className="mt-3 w-full text-center text-[12px] font-medium text-[#4C5A52] underline decoration-[#E1E7E2] underline-offset-2 transition hover:text-[#2E5A43]"
              >
                Остались вопросы? Напишите
              </button>
            </>
          ) : null}
        </div>
      </nav>
      <ContactQuestionModal isOpen={contactOpen} onClose={() => setContactOpen(false)} user={user} />
    </motion.aside>
  );
}

function ShopPicker({
  currentShopName,
  shops,
  selectedShopId,
  onSelectShop,
  onAddShop,
  onDeleteShop,
  deletingShopId = null,
}: {
  currentShopName: string;
  shops: { id: string; name: string }[];
  selectedShopId: string;
  onSelectShop: (id: string) => void;
  onAddShop: (name: string) => void;
  onDeleteShop: (id: string) => void | Promise<void>;
  deletingShopId?: string | null;
}) {
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [shopToDelete, setShopToDelete] = useState<{ id: string; name: string } | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const canDeleteShop = shops.length > 1;

  useEffect(() => {
    if (!open) return;
    const close = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) {
        setOpen(false);
        setAdding(false);
        setDraftName("");
      }
    };
    document.addEventListener("mousedown", close);
    return () => document.removeEventListener("mousedown", close);
  }, [open]);

  useEffect(() => {
    if (adding) inputRef.current?.focus();
  }, [adding]);

  const submitNewShop = () => {
    const name = draftName.trim();
    if (name.length < 2) return;
    onAddShop(name);
    setDraftName("");
    setAdding(false);
    setOpen(false);
  };

  return (
    <div ref={ref} className="relative mt-2 w-full">
      <button
        type="button"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        className="group flex w-full items-center justify-center gap-2 rounded-lg px-1 py-1 outline-none transition hover:opacity-90"
      >
        <span
          className="min-w-0 truncate text-[1.2rem] font-bold leading-tight tracking-[-0.03em] lg:text-[1.3rem]"
          style={serif}
        >
          {currentShopName}
        </span>
        <ChevronDown
          className={`h-4 w-4 shrink-0 text-[#4C5A52] transition ${open ? "rotate-180" : ""}`}
          strokeWidth={2.4}
        />
      </button>
      {open ? (
        <ul
          className="absolute left-0 right-0 top-[calc(100%+0.35rem)] z-[80] overflow-hidden rounded-xl border border-[#E1E7E2]/90 bg-[#FFFFFF] py-1 shadow-[0_12px_40px_-12px_rgba(1,20,8,0.28)] ring-1 ring-white/60"
          role="listbox"
        >
          {shops.map((s) => {
            const selected = s.id === selectedShopId;
            return (
              <li key={s.id} role="option" aria-selected={selected}>
                <div
                  className={`flex items-center gap-1 px-1.5 py-0.5 ${
                    selected ? "bg-[#B9FF4B]/20" : ""
                  }`}
                >
                  <button
                    type="button"
                    className="min-w-0 flex-1 rounded-lg px-2 py-2 text-center transition hover:bg-black/[0.04]"
                    onClick={() => {
                      onSelectShop(s.id);
                      setOpen(false);
                      setAdding(false);
                      setDraftName("");
                    }}
                  >
                    <span className="truncate text-[15px] font-semibold text-[#011408]" style={serif}>
                      {s.name}
                    </span>
                  </button>
                  {canDeleteShop ? (
                    <button
                      type="button"
                      aria-label={`Удалить магазин ${s.name}`}
                      disabled={Boolean(deletingShopId)}
                      onClick={() => setShopToDelete(s)}
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#8a5a5a] transition hover:bg-[#991B1B]/10 hover:text-[#991B1B] disabled:opacity-40"
                    >
                      <Trash2 className="h-3.5 w-3.5" strokeWidth={2.2} />
                    </button>
                  ) : null}
                </div>
              </li>
            );
          })}
          <li className="border-t border-[#E1E7E2]/55">
            {adding ? (
              <div className="px-3 py-2.5">
                <input
                  ref={inputRef}
                  type="text"
                  value={draftName}
                  maxLength={80}
                  placeholder="Название магазина"
                  onChange={(e) => setDraftName(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      e.preventDefault();
                      submitNewShop();
                    }
                    if (e.key === "Escape") {
                      setAdding(false);
                      setDraftName("");
                    }
                  }}
                  className="w-full rounded-lg border border-[#E1E7E2]/80 bg-white/70 px-3 py-2 text-[14px] text-[#011408] outline-none ring-0 placeholder:text-[#8a847c] focus:border-[#2E5A43]/35"
                  style={sans}
                />
                <div className="mt-2 flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setAdding(false);
                      setDraftName("");
                    }}
                    className="rounded-lg px-3 py-1.5 text-[13px] font-semibold text-[#4C5A52] transition hover:bg-black/[0.04]"
                    style={sans}
                  >
                    Отмена
                  </button>
                  <button
                    type="button"
                    disabled={draftName.trim().length < 2}
                    onClick={submitNewShop}
                    className="rounded-lg bg-[#B9FF4B] px-3 py-1.5 text-[13px] font-bold text-[#011408] transition enabled:hover:bg-[#A8F032] disabled:opacity-40"
                    style={sans}
                  >
                    Добавить
                  </button>
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => setAdding(true)}
                className="flex w-full items-center justify-center gap-2 px-3 py-2.5 text-[14px] font-semibold text-[#2E5A43] transition hover:bg-[#B9FF4B]/15"
                style={sans}
              >
                <Plus className="h-4 w-4" strokeWidth={2.4} />
                Добавить магазин
              </button>
            )}
          </li>
        </ul>
      ) : null}

      <WorkspaceConfirmDialog
        open={shopToDelete != null}
        title={`Удалить магазин «${shopToDelete?.name ?? ""}»?`}
        description="Будут удалены все настройки, подключённые площадки, кэш отзывов и история ответов по этому магазину. Действие нельзя отменить."
        confirmLabel="Удалить магазин"
        confirming={Boolean(deletingShopId && shopToDelete?.id === deletingShopId)}
        onClose={() => {
          if (!deletingShopId) setShopToDelete(null);
        }}
        onConfirm={async () => {
          if (!shopToDelete) return;
          await onDeleteShop(shopToDelete.id);
          setShopToDelete(null);
          setOpen(false);
          setAdding(false);
          setDraftName("");
        }}
      />
    </div>
  );
}
