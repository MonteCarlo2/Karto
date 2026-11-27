"use client";

import Image from "next/image";
import { AnimatePresence, motion } from "framer-motion";
import { cn } from "@/lib/utils";

/** Фирменная палитра юнит-экономики */
export const UE = {
  pageBg: "#FFFFFF",
  panelForm: "#FFFFFF",
  panelResults: "#FFFFFF",
  text: "#011408",
  textMuted: "#5B6B62",
  sectionDivider: "rgba(1,20,8,0.1)",
  inputBg: "#FFFFFF",
  inputBorder: "rgba(1,20,8,0.16)",
  rowDivider: "#F5F5F5",
  lime: "#B9FF4B",
  green: "#1F4E3D",
  greenPayout: "#00B050",
  ozon: "#005BFF",
  wb: "#CB11AB",
  costBar: "#B8BEC6",
  loss: "#DC2626",
} as const;

const MARKETPLACE_LOGOS = {
  ozon: "/logos/marketplace-ozon-app.png",
  wildberries: "/logos/marketplace-wildberries-app.png",
} as const;

/** Монолитная панель */
export function MonolithPanel({
  children,
  className,
  variant = "form",
}: {
  children: React.ReactNode;
  className?: string;
  variant?: "form" | "results";
}) {
  if (variant === "results") {
    return (
      <div
        className={cn(
          "rounded-[26px] border border-[rgba(1,20,8,0.22)] bg-white p-6 sm:p-7",
          "shadow-[0_28px_60px_-36px_rgba(1,20,8,0.35)]",
          className
        )}
      >
        {children}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "rounded-[26px] border border-[rgba(1,20,8,0.22)] bg-white p-5 sm:p-8",
        className
      )}
      style={{ backgroundColor: UE.panelForm }}
    >
      {children}
    </div>
  );
}

/** Секция внутри монолита */
export function FormSection({
  title,
  icon,
  children,
  last = false,
}: {
  title: string;
  icon?: React.ReactNode;
  children: React.ReactNode;
  last?: boolean;
}) {
  return (
    <section
      className={cn("pb-6", !last && "mb-6 border-b")}
      style={!last ? { borderColor: UE.sectionDivider } : undefined}
    >
      <h2
        className="mb-4 flex items-center gap-3 text-lg font-bold tracking-tight"
        style={{ color: UE.text }}
      >
        {icon}
        {title}
      </h2>
      {children}
    </section>
  );
}

export function FieldLabel({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <label
      className={cn("mb-1.5 block text-xs font-medium", className)}
      style={{ color: UE.textMuted }}
    >
      {children}
    </label>
  );
}

const inputClass = cn(
  "w-full rounded-[14px] border px-3.5 py-2.5 text-lg font-semibold tabular-nums outline-none transition",
  "bg-white border-[rgba(1,20,8,0.16)] text-[#011408] hover:border-[rgba(1,20,8,0.32)]",
  "focus:border-[#579400] focus:shadow-[0_0_0_3px_rgba(185,255,75,0.45)]"
);

export function NumberField({
  value,
  onChange,
  suffix,
  prefix,
  suffixBadge = false,
  min = 0,
  step = 1,
  className,
}: {
  value: number;
  onChange: (v: number) => void;
  suffix?: string;
  prefix?: string;
  suffixBadge?: boolean;
  min?: number;
  step?: number;
  className?: string;
}) {
  const padLeft = prefix ? "pl-10" : "";
  const padRight = suffix ? (suffixBadge ? "pr-14" : "pr-10") : "";

  return (
    <div className={cn("relative", className)}>
      {prefix ? (
        <span
          className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-lg font-bold"
          style={{ color: UE.text }}
        >
          {prefix}
        </span>
      ) : null}
      <input
        type="number"
        min={min}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(e) => onChange(Number.parseFloat(e.target.value) || 0)}
        className={cn(inputClass, padLeft, padRight)}
      />
      {suffix ? (
        suffixBadge ? (
          <span
            className="pointer-events-none absolute right-2 top-1/2 -translate-y-1/2 rounded-md px-2 py-0.5 text-xs font-bold"
            style={{ backgroundColor: "#E5FBD0", color: "#1D3425" }}
          >
            {suffix}
          </span>
        ) : (
          <span
            className="pointer-events-none absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold"
            style={{ color: UE.text }}
          >
            {suffix}
          </span>
        )
      ) : null}
    </div>
  );
}

export function SelectField({
  value,
  onChange,
  children,
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={cn(inputClass, "appearance-none", className)}
      style={{
        backgroundImage:
          "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%236B6B63' stroke-width='2'%3E%3Cpath d='M6 9l6 6 6-6'/%3E%3C/svg%3E\")",
        backgroundRepeat: "no-repeat",
        backgroundPosition: "right 0.875rem center",
        backgroundSize: "0.65rem",
      }}
    >
      {children}
    </select>
  );
}

export function HandoffSwitch<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      className="inline-flex w-full max-w-md rounded-full border border-[rgba(1,20,8,0.12)] bg-[#F5F7F2] p-1"
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            className={cn(
              "flex-1 rounded-full px-4 py-3 text-sm font-semibold transition-[background-color,color,box-shadow] duration-200",
              active
                ? "bg-white text-[#011408] shadow-[0_0_0_1.5px_#A5E83A,0_8px_18px_-12px_rgba(87,148,0,0.7)]"
                : "bg-transparent hover:text-[#070907]"
            )}
            style={!active ? { color: UE.textMuted } : undefined}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}

export function TabSwitch<T extends string>({
  value,
  options,
  onChange,
}: {
  value: T;
  options: { value: T; label: string }[];
  onChange: (v: T) => void;
}) {
  return (
    <div
      className="inline-flex rounded-full border border-[rgba(1,20,8,0.12)] bg-[#F5F7F2] p-0.5"
    >
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          onClick={() => onChange(opt.value)}
          className={cn(
            "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-[background-color,color,box-shadow] duration-150",
            value === opt.value
              ? "bg-white text-[#011408] shadow-[0_0_0_1.5px_#A5E83A]"
              : "bg-transparent hover:text-[#070907]"
          )}
          style={value !== opt.value ? { color: UE.textMuted } : undefined}
        >
          {opt.label}
        </button>
      ))}
    </div>
  );
}

const MARKETPLACE_TABS = [
  { id: "ozon", label: "Ozon", color: UE.ozon, note: "FBO и FBS" },
  { id: "wildberries", label: "Wildberries", color: UE.wb, note: "FBW и FBS" },
] as const;

/** Выбор площадки: крупные значки обеих площадок всегда на виду, выбранная залита её цветом. */
export function MarketplaceSwitch({
  value,
  onChange,
}: {
  value: "ozon" | "wildberries";
  onChange: (v: "ozon" | "wildberries") => void;
}) {
  return (
    <div role="radiogroup" aria-label="Площадка" className="grid w-full max-w-[460px] grid-cols-2 gap-2 rounded-[26px] border border-[rgba(1,20,8,0.14)] bg-[#F7F8F5] p-2">
      {MARKETPLACE_TABS.map((tab) => {
        const active = value === tab.id;
        return (
          <button
            key={tab.id}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(tab.id)}
            className="relative flex items-center gap-3 rounded-[20px] p-2.5 text-left outline-none transition-transform focus-visible:ring-2 focus-visible:ring-[#579400] active:scale-[0.98]"
          >
            {active ? (
              <motion.span
                layoutId="ue-marketplace"
                className="absolute inset-0 rounded-[20px]"
                style={{ backgroundColor: tab.color, boxShadow: `0 16px 30px -18px ${tab.color}` }}
                transition={{ type: "spring", stiffness: 420, damping: 36 }}
                aria-hidden
              />
            ) : null}
            <Image src={MARKETPLACE_LOGOS[tab.id]} alt="" width={48} height={48} className="relative h-12 w-12 shrink-0 rounded-[14px] object-contain" unoptimized />
            <span className="relative min-w-0">
              <span className={`block truncate text-[16px] font-bold tracking-tight ${active ? "text-white" : "text-[#011408]"}`}>{tab.label}</span>
              <span className={`block text-[12px] ${active ? "text-white/80" : "text-[#5B6B62]"}`}>{tab.note}</span>
            </span>
          </button>
        );
      })}
    </div>
  );
}

const actionBtnBase =
  "inline-flex h-16 shrink-0 items-center justify-center rounded-full text-[17px] font-semibold leading-none transition-[background-color,box-shadow,filter] duration-200 active:brightness-[0.98]";

export function CalculatePrimaryButton({
  onClick,
  children = "Рассчитать",
}: {
  onClick: () => void;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${actionBtnBase} w-full flex-1 px-11 text-[19px] font-bold sm:w-auto text-[#011408] shadow-[0_14px_28px_-16px_rgba(87,148,0,0.9)] hover:brightness-[0.95]`}
      style={{ backgroundColor: UE.lime }}
    >
      {children}
    </button>
  );
}

export function ResetSecondaryButton({
  onClick,
  children = "Сбросить",
}: {
  onClick: () => void;
  children?: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`${actionBtnBase} min-w-[156px] border border-[rgba(1,20,8,0.18)] bg-white px-9 text-[#011408] hover:border-[#011408]`}
    >
      {children}
    </button>
  );
}

export function ParamGrid({
  children,
  cols = 2,
}: {
  children: React.ReactNode;
  cols?: 1 | 2;
}) {
  return (
    <div className={cn("grid grid-cols-2 gap-4", cols === 1 && "grid-cols-1")}>
      {children}
    </div>
  );
}

export function ParamGridItem({
  label,
  children,
  span = 1,
}: {
  label: string;
  children: React.ReactNode;
  span?: 1 | 2;
}) {
  return (
    <div className={span === 2 ? "col-span-2" : undefined}>
      <FieldLabel>{label}</FieldLabel>
      {children}
    </div>
  );
}

export function FieldStack({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={cn("space-y-3", className)}>{children}</div>;
}

export function OptionalToggle({
  label,
  description,
  checked,
  onChange,
  children,
}: {
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  children?: React.ReactNode;
}) {
  return (
    <div className="rounded-[18px] border border-[rgba(1,20,8,0.12)] bg-white p-4 transition-colors hover:border-[rgba(1,20,8,0.28)]">
      <label className="flex cursor-pointer items-start gap-3">
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className="mt-0.5 h-4 w-4 shrink-0 rounded border-black/20 accent-[#579400]"
        />
        <span className="min-w-0 flex-1">
          <span className="block text-sm font-semibold" style={{ color: UE.text }}>
            {label}
          </span>
          {description ? (
            <span className="mt-1 block text-xs leading-relaxed" style={{ color: UE.textMuted }}>
              {description}
            </span>
          ) : null}
        </span>
      </label>
      <AnimatePresence initial={false}>
        {checked && children ? (
          <motion.div
            key="optional-content"
            initial={{ opacity: 0, y: -4, filter: "blur(4px)" }}
            animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
            exit={{ opacity: 0, y: -4, filter: "blur(4px)" }}
            transition={{ type: "spring", duration: 0.24, bounce: 0 }}
            className="overflow-visible"
          >
            <div className="mt-4 pl-7">{children}</div>
          </motion.div>
        ) : null}
      </AnimatePresence>
    </div>
  );
}

export type { LucideIcon } from "lucide-react";
