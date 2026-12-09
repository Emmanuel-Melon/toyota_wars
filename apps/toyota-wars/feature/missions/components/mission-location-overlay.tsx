"use client";

import { useEffect, useRef, useState } from "react";
import { useMission } from "@/store/missions/mission-selectors";
import { tutorialMissionId } from "@/lib/missions/missions.registry";
import { HudPanel } from "@/feature/hud/components/hud-parts";
import {
  formatMissionLocationName,
  getMissionLocation,
} from "@/lib/world/locations";
import styles from "./mission-location-overlay.module.css";

const LOCATION_OVERLAY_MS = 4200;

function formatMissionTime(date: Date): string {
  return new Intl.DateTimeFormat(undefined, {
    year: "numeric",
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(date);
}

export function MissionLocationOverlay({
  hidden = false,
  reveal = true,
}: {
  hidden?: boolean;
  reveal?: boolean;
}) {
  const { status, mission } = useMission();
  const [visible, setVisible] = useState(false);
  const [startedAt, setStartedAt] = useState<Date | null>(null);
  const shownRef = useRef<string | null>(null);
  const timeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const active = Boolean(
    mission &&
    mission.id !== tutorialMissionId() &&
    status !== "idle" &&
    status !== "success" &&
    status !== "failed",
  );
  const location = mission ? getMissionLocation(mission.id) : undefined;

  useEffect(() => {
    if (hidden || !reveal || !active || !mission || !location) return;
    if (shownRef.current === mission.id) return;

    shownRef.current = mission.id;
    setStartedAt(new Date());
    setVisible(true);
    if (timeoutRef.current) clearTimeout(timeoutRef.current);
    timeoutRef.current = setTimeout(
      () => setVisible(false),
      LOCATION_OVERLAY_MS,
    );
  }, [active, hidden, location, mission, reveal]);

  useEffect(() => {
    if (status === "idle") {
      shownRef.current = null;
      setStartedAt(null);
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

  if (!visible || !mission || !location || !startedAt || hidden) return null;

  return (
    <div
      className={styles.overlay}
      role="status"
      aria-live="polite"
      aria-label="Mission location"
    >
      <HudPanel rust="large" className={styles.panel}>
        <div className={styles.kicker}>Mission Deployment</div>
        <div className={styles.location}>
          {formatMissionLocationName(location)}
        </div>
        <div className={styles.mission}>{mission.title}</div>
        <div className={styles.meta}>
          <span>{formatMissionTime(startedAt)}</span>
          <span>{mission.timeOfDay.toUpperCase()}</span>
        </div>
      </HudPanel>
    </div>
  );
}
