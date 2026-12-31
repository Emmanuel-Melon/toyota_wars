"use client";

import { useRef } from "react";
import { PerfScope } from "@/feature/debug/components/perf-scope";
import { PlayerArrowIcon } from "@/components/PlayerArrowIcon";
import { MinimapCanvas } from "./minimap-canvas";
import { useMinimapRender } from "../use-minimap-render";
import { useMinimapState } from "../use-minimap-state";
import styles from "./mission-minimap.module.css";

function MinimapBezelSvg() {
  return (
    <svg viewBox="0 0 140 140" className={styles.bezelSvg} aria-hidden="true">
      {/* Outer ring track & segmented glowing tactical arc (matches ReconMarkTracker) */}
      <circle cx="70" cy="70" r="66" className={styles.ringTrack} />
      <circle
        cx="70"
        cy="70"
        r="66"
        strokeDasharray="68 36 68 36 68 36 68 35"
        transform="rotate(-90 70 70)"
        className={styles.ringArc}
      />
      {/* Cardinal compass ticks */}
      <path
        d="M70 1.5V7 M70 133V138.5 M1.5 70H7 M133 70H138.5"
        className={styles.ticks}
      />
    </svg>
  );
}

export function MissionMinimap() {
  const { stateRef } = useMinimapState();

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const playerArrowRef = useRef<HTMLDivElement>(null);
  const distanceRef = useRef<HTMLSpanElement>(null);
  const bearingRef = useRef<HTMLSpanElement>(null);

  useMinimapRender({
    canvasRef,
    playerArrowRef,
    distanceRef,
    bearingRef,
    stateRef,
  });

  return (
    <PerfScope id="MissionMinimap">
      <div className={styles.wrap} aria-label="Tactical minimap">
        <MinimapCanvas canvasRef={canvasRef} />
        <MinimapBezelSvg />
        <span className={styles.northLabel} aria-hidden="true">
          N
        </span>
        <div ref={playerArrowRef} className={styles.playerArrow}>
          <PlayerArrowIcon className="h-full w-full" />
        </div>
        <div className={styles.navReadout} aria-hidden="true">
          <span ref={distanceRef} />
          <span ref={bearingRef} className={styles.bearing} />
        </div>
      </div>
    </PerfScope>
  );
}
