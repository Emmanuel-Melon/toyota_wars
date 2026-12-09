"use client";

import { useEffect, useRef, useState } from "react";
import { useSyncExternalStore } from "react";
import { useMission } from "@/store/missions/mission-selectors";
import { tutorialMissionId } from "@/lib/missions/missions.registry";
import { getRadioSnapshot, subscribeRadio } from "@/lib/radio/radio.store";
import styles from "./mission-objective-announce.module.css";

const SHOW_MS = 3600;

export function MissionObjectiveAnnounce({
  hidden = false,
  armed = false,
}: {
  hidden?: boolean;
  armed?: boolean;
}) {
  const { status, mission, objectives } = useMission();
  const radio = useSyncExternalStore(
    subscribeRadio,
    getRadioSnapshot,
    getRadioSnapshot,
  );
  const [visible, setVisible] = useState(false);
  const shownRef = useRef<string | null>(null);
  const wasRadioActiveRef = useRef(false);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = Boolean(
    mission &&
    mission.id !== tutorialMissionId() &&
    status !== "idle" &&
    status !== "success" &&
    status !== "failed",
  );
  const objectiveTitle = objectives.find((o) => !o.hidden)?.title ?? null;
  const radioActive = radio.length > 0;

  useEffect(() => {
    if (!active || hidden) {
      wasRadioActiveRef.current = false;
      return;
    }
    if (radioActive) wasRadioActiveRef.current = true;
  }, [active, hidden, radioActive]);

  useEffect(() => {
    if (
      hidden ||
      !armed ||
      !active ||
      !mission ||
      !objectiveTitle ||
      radioActive ||
      !wasRadioActiveRef.current
    )
      return;
    if (shownRef.current === mission.id) return;

    shownRef.current = mission.id;
    setVisible(true);
    timeoutRef.current = setTimeout(() => setVisible(false), SHOW_MS);
  }, [active, armed, hidden, mission, objectiveTitle, radioActive]);

  useEffect(() => {
    if (status === "idle") {
      shownRef.current = null;
      wasRadioActiveRef.current = false;
      setVisible(false);
      if (timeoutRef.current) {
        clearTimeout(timeoutRef.current);
        timeoutRef.current = null;
      }
    }
  }, [status]);

  useEffect(
    () => () => {
      if (timeoutRef.current) clearTimeout(timeoutRef.current);
    },
    [],
  );

  if (!visible || !objectiveTitle || hidden) return null;

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-live="polite"
      aria-label="New objective"
    >
      <div className={styles.kicker}>New Objective</div>
      <div className={styles.title}>{objectiveTitle}</div>
      <div className={styles.rule} aria-hidden="true" />
    </div>
  );
}
