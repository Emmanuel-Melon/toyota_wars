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
  if (hidden || paused || destroyed || flow.phase !== "gameplay" || !task || task.completed) {
    return null;
  }

  const isRecon = task.kind === "drone-recon-confirm";
  const isExit = task.kind === "exit-drone";
  if (!isRecon && !isExit) return null;
  if (isRecon && roamActive) return null;
  if (isExit && !roamActive) return null;

  const title = isExit ? "Coordinates marked" : "Mark enemy coordinates";
  const action = isExit
    ? isTouch
      ? "EXIT DRONE"
      : "PRESS V TO EXIT DRONE"
    : isTouch
      ? "ACTIVATE DRONE"
      : "PRESS V TO ACTIVATE DRONE";
  const hint = isExit
    ? "Returning to vehicle control..."
    : "Then use M to mark the contact area.";

  return (
    <div className={styles.wrap} aria-live="polite">
      <HudPanel rust="small" className={styles.panel}>
        <div className={styles.kicker}>RECON TASK</div>
        <div className={styles.title}>{title}</div>
        <HudButton
          className={styles.button}
          shortcut={isTouch ? undefined : "V"}
          onClick={cycleMode}
        >
          {action}
        </HudButton>
        <div className={styles.hint}>{hint}</div>
      </HudPanel>
    </div>
  );
}
