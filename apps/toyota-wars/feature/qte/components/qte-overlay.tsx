"use client";

import { useCallback, useEffect, useRef, useState } from "react";

import type { QteInput } from "@/lib/mission-flow/qte/qte.types";

import {
  useMissionFlow,
  useMissionFlowRunner,
} from "../../mission-flow/mission-flow.context";
import { QteKeyPrompts } from "./qte-key-prompts";
import { QteStatusPanel } from "./qte-status-panel";
import { QteTimerBar } from "./qte-timer-bar";

const OUTCOME_LABEL = {
  success: "Success",
  failure: "Failed",
  skipped: "Skipped",
} as const;

const PRESS_CLEAR_MS = 350;

export function QteOverlay() {
  const flow = useMissionFlow();
  const runner = useMissionFlowRunner();
  const qte = flow.qte;
  const [pressedLabel, setPressedLabel] = useState<string | null>(null);
  const [pressId, setPressId] = useState(0);
  const clearPress = useRef<ReturnType<typeof setTimeout> | null>(null);

  const prompts = qte?.spec.prompts ?? [];
  const actionPrompt =
    prompts.find((prompt) => qte?.state.prompts[prompt.id] === "active") ??
    prompts.find((prompt) => qte?.state.prompts[prompt.id] === "pending");
  const statusPrompt =
    actionPrompt ??
    prompts.find((prompt) => qte?.state.prompts[prompt.id] === "hit") ??
    prompts.find((prompt) => qte?.state.prompts[prompt.id] === "missed");
  const outcomeLabel = qte?.outcome ? OUTCOME_LABEL[qte.outcome] : null;

  const triggerPress = useCallback(
    (input: QteInput, key: string) => {
      setPressedLabel(input.label);
      setPressId((id) => id + 1);
      runner.resolveQte(key);
      if (clearPress.current) clearTimeout(clearPress.current);
      clearPress.current = setTimeout(
        () => setPressedLabel(null),
        PRESS_CLEAR_MS,
      );
    },
    [runner],
  );

  useEffect(() => {
    if (!qte || qte.outcome) return;

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.repeat) return;

      if (event.key === "Escape") {
        event.preventDefault();
        event.stopImmediatePropagation();
        runner.skip();
        return;
      }

      const key = event.key.toLowerCase();
      const input = actionPrompt?.inputs.find((candidate) =>
        candidate.keys.some(
          (candidateKey) => candidateKey.toLowerCase() === key,
        ),
      );

      event.preventDefault();
      event.stopImmediatePropagation();

      if (input) triggerPress(input, key);
      else runner.resolveQte(key);
    };

    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [actionPrompt, qte, runner, triggerPress]);

  useEffect(() => {
    return () => {
      if (clearPress.current) clearTimeout(clearPress.current);
    };
  }, []);

  if (!qte) return null;

  const hitCount = prompts.filter(
    (prompt) => qte.state.prompts[prompt.id] === "hit",
  ).length;
  const missedCount = prompts.filter(
    (prompt) => qte.state.prompts[prompt.id] === "missed",
  ).length;
  const kicker =
    outcomeLabel ?? flow.title ?? statusPrompt?.text ?? "QUICK TIME EVENT";
  const title = outcomeLabel ?? statusPrompt?.text ?? "React";
  const detail =
    statusPrompt?.detail ?? flow.caption ?? "Respond before the window closes.";
  const statusHint =
    missedCount > 0
      ? `${missedCount} MISSED`
      : hitCount > 0
        ? `${hitCount} DONE`
        : null;
  const hint = outcomeLabel
    ? "SEQUENCE COMPLETE"
    : (statusHint ?? "ESC TO SKIP");

  return (
    <div
      className="pointer-events-none absolute inset-0 z-[15] text-ui-text"
      role="alert"
      aria-live="assertive"
    >
      <QteStatusPanel
        kicker={kicker}
        title={title}
        detail={detail}
        hint={hint}
        prompts={prompts}
        promptStates={qte.state.prompts}
      />

      {statusPrompt && (!outcomeLabel || pressedLabel) ? (
        <QteKeyPrompts
          prompt={statusPrompt}
          disabled={Boolean(outcomeLabel)}
          pressedLabel={pressedLabel}
          pressId={pressId}
          onTrigger={triggerPress}
        />
      ) : null}

      {!outcomeLabel ? (
        <QteTimerBar durationMs={qte.spec.durationMs} />
      ) : null}
    </div>
  );
}