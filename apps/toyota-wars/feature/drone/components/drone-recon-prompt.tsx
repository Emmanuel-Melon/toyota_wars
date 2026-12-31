"use client";

import { ReconDroneIcon } from "@/components/ReconDroneIcon";
import { ActionPromptCard } from "@/components/action-prompt-card";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useMission } from "@/store/missions/mission-selectors";
import {
  useCameraModeActions,
  useRoamActive,
} from "@/store/camera-mode/camera-mode-selectors";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";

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

  const title = isExit ? "Coordinates marked" : "Recon task active";
  const detail = isExit
    ? "Press [v] to exit drone mode and return to your vehicle."
    : "Press [v] to launch the recon drone and mark the contact area.";
  const actionText = isExit ? "Exit Drone" : "Activate Drone";

  return (
    <ActionPromptCard
      visible={show}
      promptKey={task?.id ?? "drone-recon-prompt"}
      icon={<ReconDroneIcon className="h-11 w-16" />}
      title={title}
      detail={detail}
      placement="bottom-center"
      inFrame={roamActive}
      isTouch={isTouch}
      keys={[
        {
          id: isExit ? "drone-key-exit" : "drone-key-v",
          label: "V",
          actionLabel: actionText,
          buttonLabel: actionText,
          onPress: isTouch ? cycleMode : undefined,
        },
      ]}
    />
  );
}
