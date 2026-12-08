"use client";

import { useMission } from "@/store/missions/mission-selectors";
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
  const flow = useMissionFlow();

  if (
    hidden ||
    !mission ||
    mission.id === tutorialMissionId() ||
    status === "idle" ||
    status === "success" ||
    status === "failed"
  ) {
    return null;
  }

  const visible = objectives.filter((objective) => !objective.hidden);
  const task = flow.task;

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-live="polite"
      aria-label="Mission objectives"
    >
      <div className={styles.header}>
        <span className={styles.kicker}>OBJECTIVES</span>
        <span className={styles.timer}>{formatSeconds(elapsed)}</span>
      </div>

      {task ? (
        <div className={styles.prompt}>
          <div className={styles.promptTitle}>{task.objective}</div>
          {task.hint ? (
            <div className={styles.promptHint}>{task.hint}</div>
          ) : null}
        </div>
      ) : null}

      <ul className={styles.list}>
        {visible.map((objective) => (
          <li
            key={objective.id}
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
          </li>
        ))}
      </ul>
    </div>
  );
}
