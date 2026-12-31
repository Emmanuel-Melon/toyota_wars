// apps/toyota-wars/feature/drone/components/drone-roam-status-bar.tsx
"use client";

import { useEffect, useRef } from "react";
import { useDroneRoam } from "./drone-roam.context";
import styles from "./drone-roam-overlay.module.css";

// 24 ticks every 15° across 360°, repeated 3x for seamless infinite horizontal wrap
const CARDINALS: Record<number, string> = {
  0: "N",
  45: "NE",
  90: "E",
  135: "SE",
  180: "S",
  225: "SW",
  270: "W",
  315: "NW",
};

const STEP_DEG = 15;
const PX_PER_DEG = 4;

const TICKS: Array<{ deg: number; label?: string; major: boolean }> = [];
for (let rep = -1; rep <= 1; rep += 1) {
  for (let d = 0; d < 360; d += STEP_DEG) {
    const label = CARDINALS[d];
    TICKS.push({
      deg: rep * 360 + d,
      label,
      major: Boolean(label),
    });
  }
}

export function DroneRoamStatusBar() {
  const { state } = useDroneRoam();
  const trackRef = useRef<HTMLDivElement>(null);
  const headingRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let rafId = 0;
    let lastDeg = -999;

    const update = () => {
      // Convert world yaw (0 = +Z South, PI = -Z North) to compass degrees (0 = N, 90 = E)
      const compassDeg = (((Math.PI - state.heading) * 180) / Math.PI % 360 + 360) % 360;
      const rounded = Math.round(compassDeg) % 360;

      if (trackRef.current) {
        const offsetPx = -compassDeg * PX_PER_DEG;
        trackRef.current.style.transform = `translate3d(${offsetPx.toFixed(1)}px, 0, 0)`;
      }
      if (headingRef.current && rounded !== lastDeg) {
        lastDeg = rounded;
        headingRef.current.textContent = `${String(rounded).padStart(3, "0")}°`;
      }
      rafId = requestAnimationFrame(update);
    };

    rafId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafId);
  }, [state]);

  return (
    <div className={styles.compassWrap} aria-label="Drone compass">
      <div className={styles.compassViewport}>
        <div ref={trackRef} className={styles.compassTrack}>
          {TICKS.map((tick) => (
            <div
              key={tick.deg}
              className={styles.compassTick}
              style={{ left: `${tick.deg * PX_PER_DEG}px` }}
            >
              {tick.label ? (
                <span
                  className={
                    tick.label === "N"
                      ? styles.compassCardinalNorth
                      : styles.compassCardinal
                  }
                >
                  {tick.label}
                </span>
              ) : (
                <span className={styles.compassMinorTick} />
              )}
              <span
                className={
                  tick.major ? styles.compassMajorLine : styles.compassMinorLine
                }
              />
            </div>
          ))}
        </div>
      </div>

      {/* Sharp center bearing caret + compact heading chip */}
      <div className={styles.compassCaret} aria-hidden="true" />
      <div className={styles.compassReadout}>
        <span className={styles.compassReadoutLabel}>HDG</span>
        <span ref={headingRef} className={styles.compassReadoutValue}>
          000°
        </span>
      </div>
    </div>
  );
}
