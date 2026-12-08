// apps/toyota-wars/feature/camera/components/drone-roam-status-bar.tsx
"use client";

import { useCameraModeActions } from "@/store/camera-mode/camera-mode-selectors";
import { useViewport } from "@/context/viewport-context";
import { useSquadOrders } from "@/store/combat/combat-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import {
  ALLY_ATTACK_MODE,
  FIRE_DESIGNATION_GROUP,
  SQUAD_DIRECTIVE,
  type SquadDirective,
} from "@/lib/squad/squad.types";
import { HudButton } from "@/feature/hud/components/hud-parts";
import styles from "./drone-roam-overlay.module.css";

const COMPASS_POINTS = [
  { label: "NW", deg: 315 },
  { label: "N", deg: 0 },
  { label: "NE", deg: 45 },
  { label: "E", deg: 90 },
  { label: "SE", deg: 135 },
  { label: "S", deg: 180 },
  { label: "SW", deg: 225 },
  { label: "W", deg: 270 },
];

function formatMoveStatus(
  allyMoveOrder: ReturnType<typeof useSquadOrders>["allyMoveOrder"],
  attackOrder: ReturnType<typeof useSquadOrders>["attackOrder"],
  fireDesignation: ReturnType<typeof useSquadOrders>["fireDesignation"],
  allyDirective: SquadDirective,
): string {
  const type63Mission =
    fireDesignation?.group === FIRE_DESIGNATION_GROUP.TYPE63
      ? fireDesignation
      : null;

  if (type63Mission) {
    return type63Mission.targetId
      ? "T63 FIRE → TARGET"
      : `T63 FIRE → (${Math.round(type63Mission.point.x)}, ${Math.round(type63Mission.point.z)})`;
  }
  if (allyMoveOrder) {
    return `MOVE → (${Math.round(allyMoveOrder.point.x)}, ${Math.round(allyMoveOrder.point.z)})`;
  }
  if (attackOrder?.mode === ALLY_ATTACK_MODE.FOCUS) {
    return `FOCUS ${attackOrder.targetId ? "ENEMY" : "SEEK"}`;
  }
  if (attackOrder?.mode === ALLY_ATTACK_MODE.SEEK) {
    return "SEEK";
  }
  if (allyDirective === SQUAD_DIRECTIVE.ADVANCE) {
    return "ADVANCE";
  }
  return "HOLD";
}

interface DroneRoamStatusBarProps {
  headingDeg?: number;
}

export function DroneRoamStatusBar({ headingDeg = 0 }: DroneRoamStatusBarProps) {
  const { cycleMode } = useCameraModeActions();
  const { isTouch } = useViewport();
  const { allyMoveOrder, attackOrder, fireDesignation } = useSquadOrders();
  const allyDirective = useCombatStore((state) => state.allyDirective);

  const moveStatus = formatMoveStatus(
    allyMoveOrder,
    attackOrder,
    fireDesignation,
    allyDirective,
  );
  const normalizedHeading = ((headingDeg % 360) + 360) % 360;

  return (
    <div className="pointer-events-none fixed inset-x-0 top-3 z-20 flex flex-col items-center gap-1.5 px-4">
      {/* Top Compass Strip */}
      <div
        className={`relative flex w-full max-w-md items-center justify-between overflow-hidden px-4 py-1 text-[11px] font-mono tracking-widest uppercase ${styles.compassBar}`}
        aria-label={`Compass heading ${Math.round(normalizedHeading)} degrees`}
      >
        <div
          className="flex w-full items-center justify-between transition-transform duration-150 ease-out"
          style={{
            transform: `translateX(${-((normalizedHeading % 45) / 45) * 24}px)`,
          }}
        >
          {COMPASS_POINTS.map((pt) => (
            <div key={pt.label} className="flex flex-col items-center gap-0.5">
              <span
                className={
                  pt.label === "N"
                    ? "font-bold text-amber-400"
                    : "text-amber-100/75"
                }
              >
                {pt.label}
              </span>
              <span className="h-1.5 w-px bg-amber-200/50" />
            </div>
          ))}
        </div>
        <span className="ml-3 shrink-0 rounded bg-black/50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-300">
          {String(Math.round(normalizedHeading)).padStart(3, "0")}°
        </span>
      </div>

      {/* Telemetry & Mode Bar */}
      <div
        className={`flex items-center gap-3 px-3 py-1 ${styles.status}`}
      >
        <span
          className={`text-xs font-semibold tracking-wider uppercase ${styles.label}`}
        >
          RECON DRONE
        </span>
        <span className={`font-mono text-xs tracking-wide ${styles.label}`}>
          {moveStatus}
        </span>
        {!isTouch && (
          <span className={`text-xs opacity-80 ${styles.label}`}>
            SPACE CMD · G T63 · M MARK · R ROTATE
          </span>
        )}
        <HudButton
          className={`pointer-events-auto ${styles.exitButton}`}
          shortcut="V"
          onClick={cycleMode}
        >
          EXIT
        </HudButton>
      </div>
    </div>
  );
}