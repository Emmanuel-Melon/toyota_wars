// apps/toyota-wars/feature/vehciles/components/tank-part.tsx
"use client";

import type { ReactNode } from "react";
import type { Team } from "@toyota/combat";
import {
  HealthBar,
  type SquadBadgeInfo,
} from "@/feature/combat/components/health-bar";

type TankPartProps = {
  position?: [number, number, number];
  health: number;
  maxHealth: number;
  team?: Team;
  barColor?: string;
  squadBadge?: SquadBadgeInfo | null;
  barPosition: [number, number, number];
  showHealthBar?: boolean;
  children: ReactNode;
};

/** A damageable vehicle section: geometry + its overhead arc health bar. */
export function TankPart({
  position = [0, 0, 0],
  health,
  maxHealth,
  team,
  barColor,
  squadBadge = null,
  barPosition,
  showHealthBar = true,
  children,
}: TankPartProps) {
  return (
    <group position={position}>
      {children}
      {showHealthBar && (
        <HealthBar
          value={health}
          max={maxHealth}
          team={team}
          color={barColor}
          squadBadge={squadBadge}
          position={barPosition}
        />
      )}
    </group>
  );
}
