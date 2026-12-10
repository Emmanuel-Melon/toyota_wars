"use client";

import { useEffect, useRef, useState } from "react";
import { useReconMarks } from "@/store/combat/combat-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { cn } from "@/lib/utils";
import styles from "./recon-mark-tracker.module.css";

type TrackerUiState = {
  distanceText: string;
  angleDeg: number;
  arrived: boolean;
  pulse: number;
} | null;

const ARRIVAL_RADIUS_METERS = 12;

function shortestAngleDeltaDeg(currentDeg: number, targetDeg: number): number {
  return ((targetDeg - currentDeg + 540) % 360) - 180;
}

function TrackerDirectionArrow({
  angleDeg,
  arrived,
  pulse,
}: {
  angleDeg: number;
  arrived: boolean;
  pulse: number;
}) {
  const scale = 1 + pulse * 0.08;

  return (
    <span
      className="inline-flex h-4 w-4 items-center justify-center will-change-transform"
      style={{ transform: `rotate(${angleDeg}deg) scale(${scale})` }}
    >
      <svg
        viewBox="0 0 16 16"
        className={cn(
          "h-3.5 w-3.5 overflow-visible transition-colors",
          arrived
            ? "text-amber-400 drop-shadow-[0_0_6px_rgba(251,191,36,0.75)]"
            : "text-lime-300/95 drop-shadow-[0_0_6px_rgba(163,230,53,0.5)]",
        )}
        fill="none"
        aria-hidden="true"
      >
        <path
          d="M8 1.5L13.5 12.5L8 9.6L2.5 12.5L8 1.5Z"
          fill="currentColor"
        />
      </svg>
    </span>
  );
}

function TrackerDistanceReadout({
  distanceText,
  arrived,
  pulse,
}: {
  distanceText: string;
  arrived: boolean;
  pulse: number;
}) {
  return (
    <span
      className={cn(
        "font-mono text-[11px] font-semibold tracking-wider whitespace-nowrap uppercase tabular-nums transition-colors",
        arrived
          ? "text-amber-300 drop-shadow-[0_0_6px_rgba(251,191,36,0.55)]"
          : "text-lime-300/90 drop-shadow-[0_0_6px_rgba(163,230,53,0.35)]",
      )}
      style={{ opacity: 0.9 + pulse * 0.1 }}
    >
      {distanceText}
    </span>
  );
}

export function ReconMarkTracker({ hidden = false }: { hidden?: boolean }) {
  const marks = useReconMarks();
  const playerApi = usePlayerStoreApi();
  const [uiState, setUiState] = useState<TrackerUiState>(null);

  const smoothAngleRef = useRef<number | null>(null);
  const pulseClockRef = useRef(0);
  const lastUiPushRef = useRef(0);

  useEffect(() => {
    const primaryTarget = marks[0];
    if (!primaryTarget) {
      smoothAngleRef.current = null;
      setUiState(null);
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
      const km = (meters / 1000).toFixed(1);
      const distanceText = meters >= 1000 ? `${km} KM` : `${meters} M`;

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
        const turnAlpha = 1 - Math.exp(-16 * dt);
        smoothAngleRef.current += deltaDeg * turnAlpha;
      }

      const speedRate = distance < 45 ? 7.5 : 4.2;
      pulseClockRef.current =
        (pulseClockRef.current + dt * speedRate) % (Math.PI * 2);

      if (now - lastUiPushRef.current >= 32) {
        lastUiPushRef.current = now;
        setUiState({
          distanceText,
          angleDeg: smoothAngleRef.current,
          arrived: distance <= ARRIVAL_RADIUS_METERS,
          pulse: Math.sin(pulseClockRef.current),
        });
      }

      rafId = requestAnimationFrame(step);
    };

    rafId = requestAnimationFrame(step);
    return () => cancelAnimationFrame(rafId);
  }, [marks, playerApi]);

  if (hidden || !uiState) return null;

  const { distanceText, angleDeg, arrived, pulse } = uiState;

  return (
    <div
      className={cn(
        styles.tracker,
        "pointer-events-none inline-flex items-center gap-1.5 select-none",
      )}
      aria-live="polite"
    >
      <TrackerDirectionArrow
        angleDeg={angleDeg}
        arrived={arrived}
        pulse={pulse}
      />
      <TrackerDistanceReadout
        distanceText={distanceText}
        arrived={arrived}
        pulse={pulse}
      />
    </div>
  );
}