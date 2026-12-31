"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useReconMarks } from "@/store/combat/combat-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { cn } from "@/lib/utils";
import styles from "./recon-mark-tracker.module.css";

interface TrackerReadout {
  distanceValue: string;
  distanceUnit: "M" | "KM";
  arrived: boolean;
  markCount: number;
}

const ARRIVAL_RADIUS_METERS = 12;

function shortestAngleDeltaDeg(currentDeg: number, targetDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

function ReconCompassSvg({
  rotorRef,
  arrived,
}: {
  rotorRef: React.RefObject<SVGGElement | null>;
  arrived: boolean;
}) {
  return (
    <svg
      viewBox="0 0 44 44"
      className={cn(styles.compassSvg, arrived && styles.compassArrived)}
      aria-hidden="true"
    >
      {/* Outer ring track & segmented tactical arc (mirrors PromptRingSvg) */}
      <circle cx="22" cy="22" r="18" className={styles.ringTrack} />
      <circle
        cx="22"
        cy="22"
        r="18"
        strokeDasharray="24 8 24 8 24 25"
        transform="rotate(-90 22 22)"
        className={styles.ringArc}
      />

      {/* Cardinal compass ticks */}
      <path
        d="M22 2.5V5.5 M22 38.5V41.5 M2.5 22H5.5 M38.5 22H41.5"
        className={styles.ticks}
      />

      {/* Rotating pointer OR arrived lock-on diamond */}
      {arrived ? (
        <g className={styles.arrivedReticle}>
          <path d="M22 12.5 L31.5 22 L22 31.5 L12.5 22 Z" />
          <circle cx="22" cy="22" r="2.2" fill="currentColor" stroke="none" />
        </g>
      ) : (
        <g ref={rotorRef} className={styles.rotor}>
          {/* Directional chevron */}
          <path
            d="M22 8.5 L28.5 25.5 L22 21.8 L15.5 25.5 Z"
            fill="currentColor"
          />
          {/* Subtle tail pip for bearing clarity */}
          <circle cx="22" cy="30.5" r="1.4" fill="currentColor" opacity="0.55" />
        </g>
      )}
    </svg>
  );
}

export function ReconMarkTracker({
  hidden = false,
  className,
}: {
  hidden?: boolean;
  className?: string;
}) {
  const marks = useReconMarks();
  const playerApi = usePlayerStoreApi();
  const [readout, setReadout] = useState<TrackerReadout | null>(null);

  const rotorRef = useRef<SVGGElement | null>(null);
  const smoothAngleRef = useRef<number | null>(null);
  const lastReadoutRef = useRef<TrackerReadout | null>(null);

  useEffect(() => {
    const primaryTarget = marks[0];
    if (!primaryTarget) {
      smoothAngleRef.current = null;
      lastReadoutRef.current = null;
      setReadout(null);
      return;
    }

    let rafId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const state = playerApi.getState();
      const px = state.playerBody.position.x;
      const pz = state.playerBody.position.z;
      const dx = primaryTarget.x - px;
      const dz = primaryTarget.z - pz;

      const distance = Math.hypot(dx, dz);
      const meters = Math.round(distance);
      const isKm = meters >= 1000;
      const distanceValue = isKm ? (meters / 1000).toFixed(1) : `${meters}`;
      const distanceUnit: "M" | "KM" = isKm ? "KM" : "M";
      const arrived = distance <= ARRIVAL_RADIUS_METERS;

      const bearing = Math.atan2(dx, dz);
      const relRad = bearing - state.playerBody.heading;
      const targetAngleDeg = (relRad * 180) / Math.PI;

      if (smoothAngleRef.current === null) {
        smoothAngleRef.current = targetAngleDeg;
      } else {
        const deltaDeg = shortestAngleDeltaDeg(
          smoothAngleRef.current,
          targetAngleDeg,
        );
        const turnAlpha = 1 - Math.exp(-18 * dt);
        smoothAngleRef.current += deltaDeg * turnAlpha;
      }

      // 60fps+ direct DOM rotation — zero React re-renders
      if (rotorRef.current) {
        rotorRef.current.style.transform = `rotate(${smoothAngleRef.current.toFixed(2)}deg)`;
      }

      // Only push React state when displayed values actually change
      const prev = lastReadoutRef.current;
      if (
        !prev ||
        prev.distanceValue !== distanceValue ||
        prev.distanceUnit !== distanceUnit ||
        prev.arrived !== arrived ||
        prev.markCount !== marks.length
      ) {
        const next: TrackerReadout = {
          distanceValue,
          distanceUnit,
          arrived,
          markCount: marks.length,
        };
        lastReadoutRef.current = next;
        setReadout(next);
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [marks, playerApi]);

  const visible = !hidden && readout !== null;

  return (
    <AnimatePresence initial={false}>
      {visible && readout ? (
        <motion.div
          key="recon-mark-tracker"
          className={cn(styles.wrap, className)}
          aria-live="polite"
          initial={{ opacity: 0, y: -10, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -8, scale: 0.96 }}
          transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
        >
          <div className={cn(styles.panel, readout.arrived && styles.panelArrived)}>
            <div className={styles.compassSlot}>
              <ReconCompassSvg rotorRef={rotorRef} arrived={readout.arrived} />
            </div>

            <span className={styles.divider} aria-hidden="true" />

            <div className={styles.telemetry}>
              <div className={styles.kickerRow}>
                <span className={styles.kicker}>
                  {readout.arrived ? "ON TARGET" : "RECON MARK"}
                </span>
                {readout.markCount > 1 ? (
                  <span className={styles.countBadge}>+{readout.markCount - 1}</span>
                ) : null}
              </div>

              <div className={styles.distanceRow}>
                <span className={styles.distanceValue}>
                  {readout.distanceValue}
                </span>
                <span className={styles.distanceUnit}>
                  {readout.distanceUnit}
                </span>
              </div>
            </div>
          </div>
        </motion.div>
      ) : null}
    </AnimatePresence>
  );
}