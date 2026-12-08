"use client";

import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import {
  useCameraModeActions,
  useRoamActive,
} from "@/store/camera-mode/camera-mode-selectors";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import { HudButton, HudPanel } from "@/feature/hud/components/hud-parts";
import styles from "./drone-recon-prompt.module.css";

export function DroneReconPrompt({ hidden = false }: { hidden?: boolean }) {
  const flow = useMissionFlow();
  const { cycleMode } = useCameraModeActions();
  const roamActive = useRoamActive();
  const { paused, destroyed } = usePlayerGates();
  const { isTouch } = useViewport();

  const task = flow.task;
  if (
    hidden ||
    paused ||
    destroyed ||
    roamActive ||
    flow.phase !== "gameplay" ||
    !task ||
    task.kind !== "drone-recon-confirm" ||
    task.completed
  ) {
    return null;
  }

  return (
    <div className={styles.wrap} aria-live="polite">
      <HudPanel rust="small" className={styles.panel}>
        <div className={styles.kicker}>RECON TASK</div>
        <div className={styles.title}>Mark enemy coordinates</div>
        <HudButton
          className={styles.button}
          shortcut={isTouch ? undefined : "V"}
          onClick={cycleMode}
        >
          {isTouch ? "ACTIVATE DRONE" : "PRESS V TO ACTIVATE DRONE"}
        </HudButton>
        <div className={styles.hint}>Then use M to mark the contact area.</div>
      </HudPanel>
    </div>
  );
}
