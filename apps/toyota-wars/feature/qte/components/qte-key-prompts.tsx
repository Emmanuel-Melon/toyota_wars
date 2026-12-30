"use client";

import type { QteInput, QtePrompt } from "@/lib/mission-flow/qte/qte.types";
import { useViewport } from "@/context/viewport-context";
import {
  ActionPromptCard,
  type PromptKeyItem,
} from "@/components/action-prompt-card";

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
  const { isTouch } = useViewport();

  const keys: PromptKeyItem[] = prompt.inputs.map((input) => {
    const pressed = pressedLabel === input.label;
    return {
      id: `${prompt.id}-${input.id}-${pressed ? pressId : "idle"}`,
      label: input.label,
      pressed,
      disabled,
      onPress: () => onTrigger(input, input.keys[0] ?? ""),
    };
  });

  const keyLabels = prompt.inputs.map((input) => input.label).join(" / ");

  return (
    <ActionPromptCard
      visible={prompt.inputs.length > 0}
      promptKey={prompt.id}
      kicker="Quick Time Event"
      title={keyLabels ? `Press ${keyLabels}` : "Input Required"}
      detail={
        isTouch
          ? "Tap the action prompt to respond in time."
          : "Press the prompted key to respond in time."
      }
      placement="bottom-center"
      keys={keys}
      isTouch={isTouch}
    />
  );
}
