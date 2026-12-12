"use client";

import React from "react";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useMission } from "@/store/missions/mission-selectors";
import { useCameraModeActions } from "@/store/camera-mode/camera-mode-selectors";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import { ActionPromptCard } from "@/feature/drone/components/action-prompt-card";

export function DroneReconPrompt({ hidden = false }: { hidden?: boolean }) {
  const flow = useMissionFlow();
  const { mission } = useMission();
  const { cycleMode } = useCameraModeActions();
  const { paused, destroyed } = usePlayerGates();
  const { isTouch } = useViewport();

  const task = flow.task;
  const isFirstMission = mission?.id === "first-contact";
  const isRecon = task?.kind === "drone-recon-confirm";

  const show =
    !hidden &&
    isFirstMission &&
    !paused &&
    !destroyed &&
    flow.phase === "gameplay" &&
    !!task &&
    !task.completed &&
    isRecon;

  const title = "Recon task active";
  const detail = "Press V to launch the recon drone and mark the contact area.";
  const actionText = "Activate Drone";
  const keyActionLabel = "V";

  return (
    <ActionPromptCard
      visible={show}
      promptKey="drone-recon-prompt"
      kicker="Recon Task"
      title={title}
      detail={detail}
      isTouch={isTouch}
      keys={[
        {
          id: "drone-key-v",
          label: "V",
          actionLabel: keyActionLabel,
          buttonLabel: actionText,
          onPress: isTouch ? cycleMode : undefined,
        },
      ]}
    />
  );
}
