"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import {
  useCameraModeActions,
  useRoamActive,
} from "@/store/camera-mode/camera-mode-selectors";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useViewport } from "@/context/viewport-context";
import styles from "./drone-recon-prompt.module.css";

export function DroneReconPrompt({ hidden = false }: { hidden?: boolean }) {
  const flow = useMissionFlow();
  const { cycleMode } = useCameraModeActions();
  const roamActive = useRoamActive();
  const { paused, destroyed } = usePlayerGates();
  const { isTouch } = useViewport();

  const task = flow.task;
  const isRecon = task?.kind === "drone-recon-confirm";
  const isExit = task?.kind === "exit-drone";
  const show =
    !hidden &&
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

  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.div
          key={task?.id ?? "drone-prompt"}
          className={styles.wrap}
          aria-live="polite"
          initial={{ opacity: 0, y: 16, scale: 0.98 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 12, scale: 0.98 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={styles.panel}>
            <span className={styles.kicker}>Recon Task</span>
            <div className={styles.title}>{title}</div>
            <p className={styles.detail}>{detail}</p>
            {isTouch ? (
              <button type="button" className={styles.action} onClick={cycleMode}>
                {isExit ? "Exit Drone" : "Activate Drone"}
              </button>
            ) : (
              <div className={styles.keyRow} aria-hidden="true">
                <kbd className={styles.key}>V</kbd>
                <span className={styles.keyLabel}>
                  {isExit ? "Exit drone mode" : "Activate drone mode"}
                </span>
              </div>
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
