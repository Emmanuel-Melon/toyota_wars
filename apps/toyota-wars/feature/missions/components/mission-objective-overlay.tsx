"use client";

import { AnimatePresence, motion } from "framer-motion";
import { useMission } from "@/store/missions/mission-selectors";
import { useRoamActive } from "@/store/camera-mode/camera-mode-selectors";
import { tutorialMissionId } from "@/lib/missions/missions.registry";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { cn } from "@/lib/utils";
import styles from "./mission-objective-overlay.module.css";

function formatSeconds(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  const remainder = seconds % 60;
  return `${minutes}:${remainder.toString().padStart(2, "0")}`;
}

export function MissionObjectiveOverlay({
  hidden = false,
}: {
  hidden?: boolean;
}) {
  const { status, mission, elapsed, objectives } = useMission();
  const roamActive = useRoamActive();
  const flow = useMissionFlow();

  const visible = objectives.filter((objective) => !objective.hidden);
  const task = flow.task;
  const promptBannerActive =
    mission?.id === "first-contact" &&
    flow.phase === "gameplay" &&
    !!task &&
    !task.completed &&
    ((task.kind === "drone-recon-confirm" && !roamActive) ||
      (task.kind === "exit-drone" && roamActive));
  const show =
    !hidden &&
    !!mission &&
    mission.id !== tutorialMissionId() &&
    status !== "idle" &&
    status !== "success" &&
    status !== "failed";

  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.div
          key="mission-objectives"
          className={cn(
            styles.overlay,
            roamActive && styles.roam,
            promptBannerActive && styles.belowPrompt,
          )}
          role="status"
          aria-live="polite"
          aria-label="Mission objectives"
          initial={{ opacity: 0, x: -14, y: -6 }}
          animate={{ opacity: 1, x: 0, y: 0 }}
          exit={{ opacity: 0, x: -14, y: -6 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={styles.header}>
            <span className={styles.kicker}>OBJECTIVES</span>
            <span className={styles.timer}>{formatSeconds(elapsed)}</span>
          </div>

          <AnimatePresence initial={false} mode="wait">
            {task ? (
              <motion.div
                key={task.id}
                className={styles.prompt}
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2 }}
              >
                <div className={styles.promptTitle}>{task.objective}</div>
                {task.hint ? (
                  <div className={styles.promptHint}>{task.hint}</div>
                ) : null}
              </motion.div>
            ) : null}
          </AnimatePresence>

          <ul className={styles.list}>
            <AnimatePresence initial={false}>
              {visible.map((objective) => (
                <motion.li
                  key={objective.id}
                  layout
                  initial={{ opacity: 0, x: -8 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -8 }}
                  transition={{ duration: 0.2 }}
                  className={cn(
                    styles.item,
                    objective.status === "complete" && styles.complete,
                    objective.status === "failed" && styles.failed,
                  )}
                >
                  <span className={styles.marker} aria-hidden="true">
                    {objective.status === "complete" ? "[x]" : "[ ]"}
                  </span>
                  <span className={styles.title}>{objective.title}</span>
                  <span className={styles.status}>
                    {objective.status === "complete"
                      ? "DONE"
                      : objective.status === "failed"
                        ? "FAILED"
                        : `${objective.current}/${objective.target}`}
                  </span>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
