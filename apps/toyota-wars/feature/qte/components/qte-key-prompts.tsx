"use client";

import type { QteInput, QtePrompt } from "@/lib/mission-flow/qte/qte.types";
import { cn } from "@/lib/utils";
import styles from "./qte-overlay.module.css";

interface QteKeyPromptsProps {
  prompt: QtePrompt;
  disabled: boolean;
  pressedLabel: string | null;
  pressId: number;
  onTrigger: (input: QteInput, key: string) => void;
}

export function QteKeyPrompts({
  prompt,
  disabled,
  pressedLabel,
  pressId,
  onTrigger,
}: QteKeyPromptsProps) {
  return (
    <div className="pointer-events-auto absolute left-1/2 top-1/2 flex w-[min(420px,calc(100vw-48px))] -translate-x-1/2 -translate-y-1/2 flex-wrap justify-center gap-[14px]">
      {prompt.inputs.map((input) => {
        const pressed = pressedLabel === input.label;
        return (
          <button
            key={`${prompt.id}-${input.id}-${pressed ? pressId : "idle"}`}
            type="button"
            disabled={disabled}
            aria-label={`Press ${input.label}`}
            className={cn(
              styles.key,
              "grid min-h-16 min-w-16 place-items-center rounded-[10px] border-2 border-ui-secondary/55 bg-ui-panel/90 p-[10px_14px] font-mono text-[28px] font-bold leading-none text-ui-text shadow-[0_6px_0_rgb(var(--ui-panel-rgb)/0.7),0_18px_40px_rgb(var(--ui-panel-rgb)/0.45)] max-[919px]:min-h-[52px] max-[919px]:min-w-[52px] max-[919px]:text-[22px]",
              pressed &&
                cn(
                  styles.pressed,
                  "border-ui-primary bg-ui-primary text-ui-panel shadow-[0_4px_0_rgb(var(--ui-panel-rgb)/0.7),0_0_36px_rgb(var(--ui-primary-rgb)/0.5)]",
                ),
            )}
            onClick={() => onTrigger(input, input.keys[0] ?? "")}
          >
            {input.label}
          </button>
        );
      })}
    </div>
  );
}