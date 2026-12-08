// apps/toyota-wars/feature/camera/components/drone-roam-reticle.tsx
"use client";

import styles from "./drone-roam-overlay.module.css";

interface DroneRoamReticleProps {
  armed?: boolean;
  locked?: boolean;
  distanceMeters?: number | null;
  modeLabel?: string;
}

export function DroneRoamReticle({
  armed = true,
  locked = false,
  distanceMeters = null,
  modeLabel = "AUTO",
}: DroneRoamReticleProps) {
  const formattedDistance =
    typeof distanceMeters === "number" && Number.isFinite(distanceMeters)
      ? `${Math.round(distanceMeters)} m`
      : "--- m";

  return (
    <>
      <div
        className={`pointer-events-none absolute inset-0 z-10 ${styles.frame}`}
        aria-hidden="true"
      >
        <span className={`${styles.corner} ${styles.topLeft}`} />
        <span className={`${styles.corner} ${styles.topRight}`} />
        <span className={`${styles.corner} ${styles.bottomLeft}`} />
        <span className={`${styles.corner} ${styles.bottomRight}`} />
      </div>

      {/* Military UAV Targeting Reticle */}
      <div
        className="pointer-events-none absolute top-1/2 left-1/2 z-10 -translate-x-1/2 -translate-y-1/2 font-mono select-none"
        aria-hidden="true"
      >
        <div className="relative h-56 w-56">
          {/* Top crosshair tick + mode label */}
          <div className="absolute top-1 left-1/2 flex -translate-x-1/2 flex-col items-center">
            <span className="mb-1 text-[10px] font-semibold tracking-widest text-lime-300/90 uppercase">
              {modeLabel}
            </span>
            <span className="h-9 w-0.5 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />
          </div>

          {/* Bottom crosshair tick */}
          <span className="absolute bottom-1 left-1/2 h-9 w-0.5 -translate-x-1/2 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />

          {/* Left crosshair tick + ARM indicator */}
          <div className="absolute top-1/2 left-1 flex -translate-y-1/2 items-center gap-2">
            <span
              className={`text-[10px] font-semibold tracking-wider uppercase ${
                armed ? "text-lime-300/90" : "text-lime-300/40"
              }`}
            >
              {armed ? "• ARM" : "SAFE"}
            </span>
            <span className="h-0.5 w-9 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />
          </div>

          {/* Right crosshair tick + DST readout */}
          <div className="absolute top-1/2 right-1 flex -translate-y-1/2 items-center gap-2">
            <span className="h-0.5 w-9 bg-lime-400/85 shadow-[0_0_6px_rgba(163,230,53,0.45)]" />
            <span className="text-[10px] font-semibold tracking-wider whitespace-nowrap text-lime-300/90 uppercase">
              DST {formattedDistance}
            </span>
          </div>

          {/* Inner target lock corner brackets */}
          <div className="pointer-events-none absolute top-1/2 left-1/2 h-11 w-11 -translate-x-1/2 -translate-y-1/2">
            <span className="absolute top-0 left-0 h-2.5 w-2.5 border-t-2 border-l-2 border-lime-300/90" />
            <span className="absolute top-0 right-0 h-2.5 w-2.5 border-t-2 border-r-2 border-lime-300/90" />
            <span className="absolute bottom-0 left-0 h-2.5 w-2.5 border-b-2 border-l-2 border-lime-300/90" />
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 border-b-2 border-r-2 border-lime-300/90" />
          </div>

          {/* Diagonal amber laser/designation ticks */}
          <span className="absolute top-[64px] left-[64px] h-0.5 w-4 rotate-45 bg-amber-400/90" />
          <span className="absolute top-[64px] right-[64px] h-0.5 w-4 -rotate-45 bg-amber-400/90" />
          <span className="absolute bottom-[64px] left-[64px] h-0.5 w-4 -rotate-45 bg-amber-400/90" />
          <span className="absolute bottom-[64px] right-[64px] h-0.5 w-4 rotate-45 bg-amber-400/90" />

          {/* Center aim cross */}
          <span className="absolute top-1/2 left-1/2 h-2.5 w-px -translate-x-1/2 -translate-y-1/2 bg-lime-200/90" />
          <span className="absolute top-1/2 left-1/2 h-px w-2.5 -translate-x-1/2 -translate-y-1/2 bg-lime-200/90" />

          {/* Target lock callout */}
          {locked && (
            <div className="absolute top-[62%] left-[56%] flex flex-col leading-tight">
              <span className="text-[11px] font-bold tracking-widest text-amber-400 uppercase drop-shadow-[0_0_6px_rgba(251,191,36,0.5)]">
                LOCKED
              </span>
              <span className="text-[10px] tracking-widest text-amber-300/85 uppercase">
                RDY
              </span>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
