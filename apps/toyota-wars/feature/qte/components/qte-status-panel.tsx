"use client";

import type { QtePrompt } from "@/lib/mission-flow/qte/qte.types";
import { cn } from "@/lib/utils";
import styles from "./qte-overlay.module.css";

type PromptStatus = "pending" | "active" | "hit" | "missed";

interface QteStatusPanelProps {
  kicker: string;
  title: string;
  detail: string;
  hint: string;
  prompts: readonly QtePrompt[];
  promptStates: Record<string, PromptStatus | undefined>;
}

export function QteStatusPanel({
  kicker,
  title,
  detail,
  hint,
  prompts,
  promptStates,
}: QteStatusPanelProps) {
  return (
    <div
      className={cn(
        styles.panel,
        "absolute left-1/2 top-8 w-[min(420px,calc(100vw-32px))] -translate-x-1/2 rounded-md border border-ui-secondary/30 px-4 pb-3 pt-[14px] text-center text-ui-text shadow-[0_18px_48px_rgb(var(--ui-panel-rgb)/0.5)] max-[919px]:top-4",
      )}
    >
      <span className="font-mono text-[10px] font-semibold leading-[1.4] tracking-[0.16em] text-ui-primary uppercase">
        {kicker}
      </span>
      <div className="mt-2 font-mono text-[18px] font-bold leading-[1.3] tracking-[0.06em] uppercase">
        {title}
      </div>
      <p className="mt-[5px] font-mono text-[12px] leading-[1.5] text-ui-text/80">
        {detail}
      </p>
      <div className="mt-[9px] font-mono text-[10px] font-semibold leading-[1.4] tracking-[0.12em] text-ui-primary/95 uppercase">
        {hint}
      </div>
      <div className="mt-3 flex gap-1.5" aria-hidden="true">
        {prompts.map((prompt) => {
          const status = promptStates[prompt.id] ?? "pending";
          return (
            <span
              key={prompt.id}
              className={cn(
                "h-[3px] flex-1 bg-ui-secondary/25",
                status === "hit" && "bg-ui-primary",
                status === "active" && "bg-ui-primary/60",
                status === "missed" && "bg-red-400/70",
              )}
            />
          );
        })}
      </div>
    </div>
  );
}
