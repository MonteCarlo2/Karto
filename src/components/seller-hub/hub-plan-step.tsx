"use client";

import { useEffect, useState } from "react";
import { ArrowRight, Check, Loader2, TriangleAlert, Undo2 } from "lucide-react";
import { cancelSellerHubPlanStep, confirmSellerHubPlanStep, prepareSellerHubPlanStep, previewSellerHubPlan, undoSellerHubPlanStep, type SellerHubPlanPreview, type SellerHubPlanProposal } from "@/lib/seller-hub/client-api";
import type { PlanStepLog } from "@/lib/seller-hub/agent/plan-exec";
import { AgentSwitch } from "./hub-agents-ui";
import { HubButton, hub, hubNumeric, hubSans } from "./hub-ui";

/** «Агент делает шаги сам»: выбирается до принятия плана и меняется в любой момент. */
export function PlanAutoSwitch({ checked, disabled, onChange, warning, className = "" }: { checked: boolean; disabled?: boolean; onChange: (on: boolean) => void; /** Предупреждение, которое человек видит в момент включения. */ warning?: string; className?: string }) {
  return (
    <div className={`rounded-[16px] px-5 py-4 ${className}`} style={{ backgroundColor: "rgba(1,20,8,0.045)" }}>
      <div className="flex items-start justify-between gap-5">
      <div className="min-w-0">
        <p className="text-[15px] font-semibold" style={{ ...hubSans, color: hub.text }}>Агент делает шаги сам</p>
        <p className="mt-1 max-w-[62ch] text-pretty text-[13.5px] leading-[1.5]" style={{ ...hubSans, color: hub.textMuted }}>
          {checked
            ? "Агент выполнит шаги программы в свой день без вопросов и пришлёт уведомление, что изменил. Ваши шаги остаются за вами."
            : "Выключено: перед каждым изменением агент спросит «Да, выполнить?»."}
        </p>
      </div>
        <AgentSwitch label="Агент делает шаги плана сам" checked={checked} disabled={disabled} onChange={onChange} />
      </div>
      {warning ? <div className="mt-3"><CardWarning text={warning} /></div> : null}
    </div>
  );
}

/** Предупреждение по плану, если в нём есть правка карточки: для переключателя в окне плана. */
export function usePlanWarning(findingId: string, active: boolean): string | undefined {
  const [warning, setWarning] = useState<string | undefined>();
  useEffect(() => {
    if (!active) return;
    let alive = true;
    void previewSellerHubPlan(findingId).then((res) => {
      if (alive && res.ok) setWarning(res.steps?.find((s) => s.warning)?.warning);
    });
    return () => {
      alive = false;
    };
  }, [findingId, active]);
  return warning;
}

export function CardWarning({ text }: { text: string }) {
  return (
    <p className="flex items-start gap-2.5 rounded-[12px] px-3.5 py-3 text-pretty text-[13.5px] leading-[1.5]" style={{ ...hubSans, backgroundColor: hub.warnSoft, color: hub.text }}>
      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" strokeWidth={2} style={{ color: hub.warn }} aria-hidden />
      <span>{text}</span>
    </p>
  );
}

/** В окне принятия: что именно изменит программа, тем же видом, что и после выполнения. */
export function PlanPreview({ findingId, onWarned }: { findingId: string; onWarned: (warned: boolean) => void }) {
  const [steps, setSteps] = useState<SellerHubPlanPreview[] | null>(null);
  useEffect(() => {
    let alive = true;
    void previewSellerHubPlan(findingId).then((res) => {
      if (!alive) return;
      const found = res.ok ? (res.steps ?? []) : [];
      setSteps(found);
      onWarned(found.some((s) => s.warning));
    });
    return () => {
      alive = false;
    };
    // onWarned меняется на каждом рендере; перечитывать нужно только при смене плана.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [findingId]);
  if (steps == null) return <div className="mt-4 h-20 animate-pulse rounded-[14px] motion-reduce:animate-none" style={{ backgroundColor: hub.greenSoft }} aria-label="Считаю изменения" />;
  if (steps.length === 0) return null;
  return (
    <div className="mt-4">
      <p className="text-[14px] font-semibold" style={{ ...hubSans, color: hub.text }}>Что изменит агент</p>
      <ul className="mt-2 space-y-2">
        {steps.map((step) => (
          <li key={step.stepIndex} className="rounded-[14px] px-4 py-3.5" style={{ backgroundColor: hub.greenSoft }}>
            <p className="text-[13px] font-semibold first-letter:uppercase" style={{ ...hubSans, color: hub.greenDark }}>{step.when}</p>
            {step.lines.length > 0 ? (
              <ul className="mt-1.5 space-y-2">{step.lines.map((l) => <ChangeLine key={l} line={l} />)}</ul>
            ) : (
              <p className="mt-1 text-[14.5px] font-medium leading-[1.45] first-letter:uppercase [overflow-wrap:anywhere]" style={{ ...hubSans, color: hub.text }}>{step.title}</p>
            )}
            {step.warning ? <div className="mt-2.5"><CardWarning text={step.warning} /></div> : null}
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Строка «было → станет» крупно; обычные строки как есть. */
function ChangeLine({ line }: { line: string }) {
  const m = /^(.*?):\s(.+?)\s→\s(.+)$/u.exec(line);
  if (!m) return <li className="text-[14px] leading-[1.5] [overflow-wrap:anywhere]" style={{ ...hubSans, color: hub.textMuted }}>{line}</li>;
  return (
    <li className="[overflow-wrap:anywhere]">
      <p className="text-[13px]" style={{ ...hubSans, color: hub.textSubtle }}>{m[1]}</p>
      <p className="mt-0.5 flex flex-wrap items-center gap-x-2.5" style={{ ...hubSans, ...hubNumeric }}>
        <span className="text-[16px] font-medium" style={{ color: hub.textSubtle }}>{m[2]}</span>
        <ArrowRight className="h-4 w-4 shrink-0" style={{ color: hub.textSubtle }} aria-hidden />
        <span className="text-[18px] font-semibold" style={{ color: hub.text }}>{m[3]}</span>
      </p>
    </li>
  );
}

const WHO = { you: "по вашей кнопке", telegram: "по вашему «да» в Telegram", auto: "агент сделал сам" } as const;
const day = (iso: string) => new Date(iso).toLocaleString("ru-RU", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" });

type Stage = { kind: "idle" } | { kind: "busy"; text: string } | { kind: "note"; text: string; tone: "ok" | "warn" };

/**
 * Один шаг программы внутри плана: посчитать «было → станет», спросить «да», выполнить, показать итог и дать вернуть как было.
 * pending: изменение, которое уже посчитано и ждёт ответа.
 */
export function PlanStepRun({ findingId, index, canRun, pending, log, lastError, onChanged }: { findingId: string; index: number; canRun: boolean; pending?: SellerHubPlanProposal; log?: PlanStepLog; lastError?: string; onChanged: () => Promise<unknown> }) {
  const [stage, setStage] = useState<Stage>({ kind: "idle" });
  const [prepared, setPrepared] = useState<SellerHubPlanProposal | null>(null);
  const [dismissed, setDismissed] = useState(false);
  const [askUndo, setAskUndo] = useState(false);
  const proposal = prepared ?? (dismissed ? null : (pending ?? null));
  const busy = stage.kind === "busy";

  async function prepare() {
    setStage({ kind: "busy", text: "Считаю по свежим данным…" });
    const res = await prepareSellerHubPlanStep(findingId, index);
    if (res.ok && res.proposal) {
      setPrepared(res.proposal);
      setDismissed(false);
      setStage({ kind: "idle" });
    } else setStage({ kind: "note", tone: "warn", text: res.error ?? "Сейчас выполнить не получилось." });
  }

  async function confirm(id: string) {
    setStage({ kind: "busy", text: "Отправляю в Wildberries…" });
    const res = await confirmSellerHubPlanStep(findingId, id);
    if (res.ok) {
      setPrepared(null);
      setDismissed(true);
      await onChanged();
      setStage({ kind: "note", tone: "ok", text: res.message ?? "Готово: Wildberries принял изменение." });
    } else setStage({ kind: "note", tone: "warn", text: res.simulated ? "Включён тестовый режим: в Wildberries ничего не отправлено." : (res.error ?? "Не получилось выполнить. Ничего не изменилось.") });
  }

  async function later() {
    setPrepared(null);
    setDismissed(true);
    setStage({ kind: "idle" });
    await cancelSellerHubPlanStep(findingId, index);
  }

  async function undo() {
    if (!askUndo) {
      setAskUndo(true);
      return;
    }
    setAskUndo(false);
    setStage({ kind: "busy", text: "Возвращаю как было…" });
    const res = await undoSellerHubPlanStep(findingId, index);
    if (res.ok) await onChanged();
    setStage({ kind: "note", tone: res.ok ? "ok" : "warn", text: res.ok ? (res.message ?? "Вернул как было.") : res.simulated ? "Включён тестовый режим: в Wildberries ничего не отправлено." : (res.error ?? "Не получилось вернуть.") });
  }

  const note =
    stage.kind === "note" ? (
      <p role="status" className="text-pretty text-[14px] font-medium leading-[1.5]" style={{ ...hubSans, color: stage.tone === "ok" ? hub.greenDark : hub.warn }}>{stage.text}</p>
    ) : stage.kind === "busy" ? (
      <p role="status" className="flex items-center gap-2 text-[14px]" style={{ ...hubSans, color: hub.textMuted }}>
        <Loader2 className="h-4 w-4 animate-spin motion-reduce:animate-none" aria-hidden />
        {stage.text}
      </p>
    ) : null;

  if (log) {
    return (
      <div className="mt-3 w-full space-y-2.5">
        <div className="rounded-[14px] px-4 py-3.5" style={{ backgroundColor: log.undoneAt ? hub.surfaceMuted : hub.greenSoft }}>
          <p className="flex items-center gap-2 text-[13.5px] font-semibold" style={{ ...hubSans, color: log.undoneAt ? hub.textMuted : hub.greenDark }}>
            {log.undoneAt ? <Undo2 className="h-4 w-4" aria-hidden /> : <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />}
            {log.undoneAt ? `Возвращено как было, ${day(log.undoneAt)}` : `Изменено ${day(log.at)}, ${WHO[log.by]}`}
          </p>
          <ul className="mt-2 space-y-2">{log.lines.map((l) => <ChangeLine key={l} line={l} />)}</ul>
          {!log.undoneAt ? (
            <div className="mt-3 flex flex-wrap items-center gap-2">
              {log.undo ? (
                <HubButton size="sm" variant="secondary" disabled={busy} onClick={() => void undo()}>
                  <Undo2 className="h-3.5 w-3.5" strokeWidth={2} />
                  {askUndo ? (log.action.type === "characteristics" || log.action.type === "content" ? "Точно? Карточка снова уйдёт на проверку" : "Точно вернуть? План встанет на паузу") : "Вернуть как было"}
                </HubButton>
              ) : (
                <p className="text-[13px]" style={{ ...hubSans, color: hub.textSubtle }}>Это действие автоматически не возвращается.</p>
              )}
            </div>
          ) : null}
        </div>
        {note}
      </div>
    );
  }

  return (
    <div className="mt-3 w-full space-y-2.5">
      {proposal ? (
        <div className="rounded-[14px] border-[1.5px] bg-white px-4 py-4" style={{ borderColor: hub.ink }}>
          <p className="text-[15px] font-semibold" style={{ ...hubSans, color: hub.text }}>Выполнить этот шаг?</p>
          <ul className="mt-3 space-y-2.5">{proposal.lines.map((l) => <ChangeLine key={l} line={l} />)}</ul>
          <p className="mt-3 max-w-[64ch] text-pretty text-[13.5px] leading-[1.5]" style={{ ...hubSans, color: hub.textMuted }}>{proposal.effect}</p>
          {proposal.warning ? <div className="mt-3"><CardWarning text={proposal.warning} /></div> : null}
          <div className="mt-3.5 flex flex-wrap items-center gap-2">
            <HubButton size="sm" variant="primary" disabled={busy} onClick={() => void confirm(proposal.id)}>
              <Check className="h-3.5 w-3.5" strokeWidth={2.5} />
              Да, выполнить
            </HubButton>
            <HubButton size="sm" variant="ghost" disabled={busy} onClick={() => void later()}>Не сейчас</HubButton>
          </div>
        </div>
      ) : canRun && !busy ? (
        <HubButton size="sm" variant="secondary" onClick={() => void prepare()}>Выполнить сейчас</HubButton>
      ) : null}
      {lastError && !proposal && stage.kind === "idle" ? <p className="text-[13.5px] leading-[1.5]" style={{ ...hubSans, color: hub.warn }}>Агент не смог выполнить: {lastError}. Можно повторить кнопкой.</p> : null}
      {note}
    </div>
  );
}
