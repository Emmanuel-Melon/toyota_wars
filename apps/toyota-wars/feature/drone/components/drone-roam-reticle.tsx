// apps/toyota-wars/feature/drone/components/drone-roam-reticle.tsx
"use client";

import { useEffect, useRef } from "react";
import { useCombatTelemetry } from "@/store/combat/combat-selectors";
import { useDroneRoam } from "./drone-roam.context";
import styles from "./drone-roam-overlay.module.css";

interface DroneRoamReticleProps {
  armed?: boolean;
  locked?: boolean;
  distanceMeters?: number | null;
  modeLabel?: string;
  jammingLevel?: number;
}

export function DroneRoamReticle({
  armed = true,
  locked = false,
  distanceMeters = null,
  modeLabel = "RECON",
  jammingLevel = 0,
}: DroneRoamReticleProps) {
  const { state } = useDroneRoam();
  const { livingEnemies } = useCombatTelemetry();

  const altRef = useRef<HTMLSpanElement>(null);
  const speedRef = useRef<HTMLSpanElement>(null);
  const gridRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    let rafId = 0;
    let prevX = state.x;
    let prevZ = state.z;
    let prevTime = performance.now();
    let smoothSpeed = 0;
    let lastAlt = -1;
    let lastSpd = -1;
    let lastGrid = "";

    const update = (now: number) => {
      const dt = Math.max(0.016, (now - prevTime) / 1000);
      prevTime = now;

      const dist = Math.hypot(state.x - prevX, state.z - prevZ);
      prevX = state.x;
      prevZ = state.z;
      const instKmh = (dist / dt) * 3.6;
      smoothSpeed += (instKmh - smoothSpeed) * Math.min(1, dt * 8);

      const alt = Math.round(state.altitude);
      const spd = Math.round(smoothSpeed);
      const gx = Math.round(state.x);
      const gz = Math.round(state.z);
      const gridText = `${gx >= 0 ? "+" : ""}${gx} / ${gz >= 0 ? "+" : ""}${gz}`;

      if (altRef.current && alt !== lastAlt) {
        lastAlt = alt;
        altRef.current.textContent = `${alt} m`;
      }
      if (speedRef.current && spd !== lastSpd) {
        lastSpd = spd;
        speedRef.current.textContent = `${spd} km/h`;
      }
      if (gridRef.current && gridText !== lastGrid) {
        lastGrid = gridText;
        gridRef.current.textContent = gridText;
      }

      rafId = requestAnimationFrame(update);
    };

    rafId = requestAnimationFrame(update);
    return () => cancelAnimationFrame(rafId);
  }, [state]);

  const formattedDistance =
    typeof distanceMeters === "number" && Number.isFinite(distanceMeters)
      ? `${Math.round(distanceMeters)} M`
      : "--- M";

  const linkStrength = Math.max(0, Math.min(1, 1 - jammingLevel));

  return (
    <>
      {/* Full-screen circular UAV optical lens vignette & curved lens arcs */}
      <div className={styles.lensVignette} aria-hidden="true" />
      <svg
        viewBox="0 0 1600 900"
        preserveAspectRatio="xMidYMid slice"
        className={styles.lensRingsSvg}
        aria-hidden="true"
      >
        {/* Outer subtle lens rings */}
        <circle cx="800" cy="450" r="680" className={styles.lensRingOuter} />
        <circle cx="800" cy="450" r="635" className={styles.lensRingInner} />
        {/* Left & right curved telemetry brackets */}
        <path
          d="M115 390 L102 406 V494 L115 510"
          className={styles.sideBracket}
        />
        <path
          d="M1485 390 L1498 406 V494 L1485 510"
          className={styles.sideBracket}
        />
      </svg>

      {/* Inner Viewfinder Frame with crisp white L-brackets & corner telemetry */}
      <div className={styles.viewfinder} aria-hidden="true">
        <span className={`${styles.corner} ${styles.topLeft}`} />
        <span className={`${styles.corner} ${styles.topRight}`} />
        <span className={`${styles.corner} ${styles.bottomLeft}`} />
        <span className={`${styles.corner} ${styles.bottomRight}`} />

        {/* Subtle micro ruler above top-left bracket */}
        <div className={styles.topRuler} />
        {/* Subtle vertical ruler along bottom-right edge */}
        <div className={styles.rightRuler} />

        {/* Top-left flight telemetry (HEIGHT | SPEED) */}
        <div className={styles.telemetryTopLeft}>
          <span>
            HEIGHT <strong ref={altRef}>68 m</strong>
          </span>
          <span className={styles.telemetryDivider} />
          <span>
            SPEED <strong ref={speedRef}>0 km/h</strong>
          </span>
        </div>

        {/* Top-right control hints */}
        <div className={styles.telemetryTopRight}>
          <div className={styles.hintRow}>
            <kbd className={styles.hintKey}>WASD</kbd>
            <span>
              FLIGHT <em className={styles.hintMuted}>Pan</em>
            </span>
          </div>
          <div className={styles.hintRow}>
            <kbd className={styles.hintKey}>Q / E</kbd>
            <span>
              ALTITUDE <em className={styles.hintMuted}>Up / Down</em>
            </span>
          </div>
        </div>

        {/* Bottom-left tactical readout (HOSTILES & SIGNAL LINK) */}
        <div className={styles.telemetryBottomLeft}>
          <div className={styles.hostileRow}>
            HOSTILES : <strong>{livingEnemies}</strong>
          </div>
          <div className={styles.signalRow}>
            <span>LINK</span>
            <div className={styles.signalTrack}>
              <div
                className={styles.signalFill}
                style={{
                  width: `${Math.round(linkStrength * 100)}%`,
                  background:
                    linkStrength < 0.35
                      ? "#e05a4a"
                      : linkStrength < 0.7
                        ? "#f0a846"
                        : "#9fb57c",
                }}
              />
            </div>
          </div>
        </div>

        {/* Bottom-right sensor readout (GRID & OPTICS) */}
        <div className={styles.telemetryBottomRight}>
          <div>
            GRID <strong ref={gridRef}>+0 / +0</strong>
          </div>
          <div>
            MODE <strong>{modeLabel}</strong>
          </div>
        </div>
      </div>

      {/* Center AAA Optical Targeting Reticle */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2"
        aria-hidden="true"
      >
        <div className="relative flex h-44 w-44 items-center justify-center">
          <svg
            viewBox="0 0 180 180"
            className="h-full w-full overflow-visible drop-shadow-[0_1px_4px_rgba(0,0,0,0.9)]"
          >
            {/* Outer segmented optical ring */}
            <circle
              cx="90"
              cy="90"
              r="58"
              fill="none"
              stroke={locked ? "#e05a4a" : "#f0a846"}
              strokeWidth="1.3"
              strokeDasharray="52 39"
              strokeDashoffset="26"
              opacity={locked ? "0.95" : "0.68"}
            />

            {/* Cardinal optical stadia & mil pips */}
            <g
              fill="none"
              stroke="rgba(245, 240, 227, 0.84)"
              strokeWidth="1.15"
              strokeLinecap="square"
            >
              <path d="M90 26 V60" />
              <path d="M90 120 V154" />
              <path d="M26 90 H60 M40 87.5 V92.5 M50 88 V92" />
              <path d="M120 90 H154 M140 87.5 V92.5 M130 88 V92" />
            </g>

            {/* Diagonal amber laser-designation ticks */}
            <g
              fill="none"
              stroke="#f0a846"
              strokeWidth="1.4"
              strokeLinecap="round"
              opacity="0.82"
            >
              <path d="M62 62 L69 69" />
              <path d="M118 62 L111 69" />
              <path d="M62 118 L69 111" />
              <path d="M118 118 L111 111" />
            </g>

            {/* Inner lock brackets */}
            <g
              fill="none"
              stroke={locked ? "#e05a4a" : "#f5f0e3"}
              strokeWidth="1.5"
              strokeLinecap="square"
              opacity={locked ? "1" : "0.86"}
            >
              <path d="M74 81 V74 H81" />
              <path d="M106 81 V74 H99" />
              <path d="M74 99 V106 H81" />
              <path d="M106 99 V106 H99" />
            </g>

            {/* Center pip */}
            <path
              d="M90 85 V95 M85 90 H95"
              stroke="#f5f0e3"
              strokeWidth="1"
              opacity="0.78"
            />
            <circle
              cx="90"
              cy="90"
              r="1.6"
              fill={locked ? "#e05a4a" : "#f0a846"}
            />
          </svg>

          {/* Compact left/right optic tags */}
          <span
            className={`absolute top-1/2 -left-6 -translate-y-1/2 font-mono text-[9px] font-semibold tracking-[0.14em] uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)] ${
              armed ? "text-[#f5f0e3]/85" : "text-[#ebe6d8]/40"
            }`}
          >
            <span className={armed ? "text-[#f0a846]" : "text-[#ebe6d8]/40"}>
              •
            </span>{" "}
            {armed ? "ARM" : "SAFE"}
          </span>

          <span className="absolute top-1/2 -right-10 -translate-y-1/2 font-mono text-[9px] font-semibold tracking-[0.12em] whitespace-nowrap tabular-nums text-[#f5f0e3]/85 uppercase drop-shadow-[0_1px_4px_rgba(0,0,0,0.95)]">
            {formattedDistance}
          </span>

          {locked ? (
            <div className="absolute top-[64%] left-[60%] flex flex-col rounded-[2px] border border-[#e05a4a]/50 bg-[rgba(24,29,21,0.84)] px-1.5 py-0.5 leading-tight backdrop-blur-[3px]">
              <span className="font-mono text-[9.5px] font-bold tracking-[0.16em] text-[#e05a4a] uppercase">
                LOCKED
              </span>
              <span className="font-mono text-[8.5px] tracking-[0.14em] text-[#f5f0e3]/80 uppercase">
                RDY
              </span>
            </div>
          ) : null}
        </div>
      </div>
    </>
  );
}
