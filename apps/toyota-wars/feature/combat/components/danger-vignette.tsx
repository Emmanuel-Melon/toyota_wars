"use client";

import type { CSSProperties } from "react";
import { usePlayerVitals } from "@/store/player/player-selectors";
import { COMBAT_CONFIG } from "@toyota/combat";
import styles from "./danger-vignette.module.css";

export function DangerVignette() {
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const ratio = Math.max(0, Math.min(1, playerHealth / playerMaxHealth));
  const threshold = COMBAT_CONFIG.PLAYER_DANGER_HEALTH_FRACTION;

  if (ratio > threshold) return null;

  const intensity =
    threshold <= 0
      ? 1
      : Math.min(1, Math.max(0, (threshold - ratio) / threshold));
  const style = {
    "--danger-inner-alpha": (0.08 + intensity * 0.22).toFixed(3),
    "--danger-edge-alpha": (0.22 + intensity * 0.5).toFixed(3),
    "--danger-pulse-duration": `${(1.6 - intensity * 0.9).toFixed(2)}s`,
  } as CSSProperties;

  return <div aria-hidden="true" className={styles.vignette} style={style} />;
}
