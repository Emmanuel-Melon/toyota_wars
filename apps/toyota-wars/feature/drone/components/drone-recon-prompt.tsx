"use client";

import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useMission } from "@/store/missions/mission-selectors";
import {
  useCameraModeActions,
  useRoamActive,
} from "@/store/camera-mode/camera-mode-selectors";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import { ActionPromptCard } from "@/feature/drone/components/action-prompt-card";

export function DroneReconPrompt({ hidden = false }: { hidden?: boolean }) {
  const flow = useMissionFlow();
  const { mission } = useMission();
  const { cycleMode } = useCameraModeActions();
  const roamActive = useRoamActive();
  const { paused, destroyed } = usePlayerGates();
  const { isTouch } = useViewport();

  const task = flow.task;
  const isFirstMission = mission?.id === "first-contact";
  const isRecon = task?.kind === "drone-recon-confirm";
  const isExit = task?.kind === "exit-drone";
  const show =
    !hidden &&
    isFirstMission &&
    !paused &&
    !destroyed &&
    flow.phase === "gameplay" &&
    !!task &&
    !task.completed &&
    ((isRecon && !roamActive) || (isExit && roamActive));

  const title = isExit ? "Coordinates marked" : "Mark enemy coordinates";
  const detail = isExit
    ? "Return to vehicle control."
    : "Activate drone recon, then mark the contact area.";
  const actionText = isExit ? "Exit Drone" : "Activate Drone";
  const keyActionLabel = isExit ? "Exit drone mode" : "Activate drone mode";

  return (
    <ActionPromptCard
      visible={show}
      promptKey={task?.id ?? "drone-prompt"}
      kicker="Recon Task"
      title={title}
      detail={detail}
      isTouch={isTouch}
      keys={[
        {
          id: task?.id ?? "drone-key-v",
          label: "V",
          actionLabel: keyActionLabel,
          buttonLabel: actionText,
          onPress: isTouch ? cycleMode : undefined,
        },
      ]}
    />
  );
}