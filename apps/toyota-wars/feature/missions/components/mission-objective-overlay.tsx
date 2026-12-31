"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useMission } from "@/store/missions/mission-selectors";
import { useRoamActive } from "@/store/camera-mode/camera-mode-selectors";
import { tutorialMissionId } from "@/lib/missions/missions.registry";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useHudPeek } from "@/lib/hud/hud-peek";
import { cn } from "@/lib/utils";
import styles from "./mission-objective-overlay.module.css";

const INITIAL_REVEAL_MS = 7000;
const UPDATE_REVEAL_MS = 5000;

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
  const peeking = useHudPeek();

  const [autoExpanded, setAutoExpanded] = useState(true);
  const collapseTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const prevMissionIdRef = useRef<string | null>(null);
  const prevSigRef = useRef<string>("");

  const visible = useMemo(
    () => objectives.filter((objective) => !objective.hidden),
    [objectives],
  );
  const task = flow.task;

  const progressSig = useMemo(() => {
    const objSig = visible
      .map((o) => `${o.id}:${o.status}:${o.current}/${o.target}`)
      .join("|");
    return `${task?.id ?? ""}:${task?.completed ? "1" : "0"}::${objSig}`;
  }, [task?.completed, task?.id, visible]);

  // Initial 7s reveal on mission start, and 5s auto-expand whenever an
  // objective progresses, completes, fails, or the active flow task changes.
  useEffect(() => {
    const missionId = mission?.id ?? null;
    if (!missionId || status === "idle") return;

    const isNewMission = prevMissionIdRef.current !== missionId;
    const changed = prevSigRef.current !== progressSig;
    if (!isNewMission && !changed) return;

    prevMissionIdRef.current = missionId;
    prevSigRef.current = progressSig;

    setAutoExpanded(true);
    if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current);
    collapseTimerRef.current = setTimeout(
      () => setAutoExpanded(false),
      isNewMission ? INITIAL_REVEAL_MS : UPDATE_REVEAL_MS,
    );
  }, [mission?.id, progressSig, status]);

  useEffect(() => {
    return () => {
      if (collapseTimerRef.current) clearTimeout(collapseTimerRef.current);
    };
  }, []);

  const show =
    !hidden &&
    !!mission &&
    mission.id !== tutorialMissionId() &&
    status !== "idle" &&
    status !== "success" &&
    status !== "failed";

  const expanded = peeking || autoExpanded;

  // Single active objective for collapsed mode
  const primaryIncomplete =
    visible.find((objective) => objective.status !== "complete") ?? visible[0];
  const collapsedTitle =
    task && !task.completed
      ? task.objective
      : (primaryIncomplete?.title ?? mission?.title ?? "Mission Active");
  const collapsedCounter =
    task && !task.completed
      ? null
      : primaryIncomplete && primaryIncomplete.status !== "complete"
        ? `${primaryIncomplete.current}/${primaryIncomplete.target}`
        : null;

  return (
    <AnimatePresence initial={false}>
      {show ? (
        <motion.div
          key="mission-objectives"
          className={cn(styles.overlay, roamActive && styles.roam)}
          role="status"
          aria-live="polite"
          aria-label="Mission objectives"
          initial={{ opacity: 0, x: -14 }}
          animate={{ opacity: 1, x: 0 }}
          exit={{ opacity: 0, x: -14 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={styles.scrim}>
            {expanded ? (
              <>
                <div className={styles.header}>
                  <span className={styles.kicker}>OBJECTIVES</span>
                  <div className={styles.headerRight}>
                    <span className={styles.timer}>
                      {formatSeconds(elapsed)}
                    </span>
                    <span className={styles.peekHint}>TAB</span>
                  </div>
                </div>

                <AnimatePresence initial={false} mode="wait">
                  {task && !task.completed ? (
                    <motion.div
                      key={task.id}
                      className={styles.activeTask}
                      initial={{ opacity: 0, y: -4 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.18 }}
                    >
                      <span className={styles.pipActive} aria-hidden="true" />
                      <div className={styles.activeTaskCopy}>
                        <div className={styles.promptTitle}>
                          {task.objective}
                        </div>
                        {task.hint ? (
                          <div className={styles.promptHint}>{task.hint}</div>
                        ) : null}
                      </div>
                    </motion.div>
                  ) : null}
                </AnimatePresence>

                <ul className={styles.list}>
                  <AnimatePresence initial={false}>
                    {visible.map((objective) => {
                      const isComplete = objective.status === "complete";
                      const isFailed = objective.status === "failed";
                      const isPrimary =
                        !task?.objective &&
                        primaryIncomplete?.id === objective.id &&
                        !isComplete &&
                        !isFailed;

                      return (
                        <motion.li
                          key={objective.id}
                          layout
                          initial={{ opacity: 0, x: -6 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: -6 }}
                          transition={{ duration: 0.2 }}
                          className={cn(
                            styles.item,
                            isComplete && styles.complete,
                            isFailed && styles.failed,
                          )}
                        >
                          <span
                            className={cn(
                              styles.pip,
                              isComplete
                                ? styles.pipComplete
                                : isFailed
                                  ? styles.pipFailed
                                  : isPrimary
                                    ? styles.pipActive
                                    : styles.pipPending,
                            )}
                            aria-hidden="true"
                          >
                            {isComplete ? "✓" : isFailed ? "✕" : null}
                          </span>
                          <span className={styles.title}>{objective.title}</span>
                          <span className={styles.status}>
                            {isComplete
                              ? "DONE"
                              : isFailed
                                ? "FAIL"
                                : `${objective.current}/${objective.target}`}
                          </span>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </>
            ) : (
              <motion.div
                key="collapsed-objective"
                className={styles.collapsedRow}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
              >
                <span className={styles.pipActive} aria-hidden="true" />
                <span className={styles.collapsedTitle}>{collapsedTitle}</span>
                {collapsedCounter ? (
                  <span className={styles.status}>{collapsedCounter}</span>
                ) : null}
                <span className={styles.peekHint}>TAB</span>
              </motion.div>
            )}
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}
