// apps/toyota-wars/feature/vehciles/components/tank-part.tsx
"use client";

import type { ReactNode } from "react";
import type { Team } from "@toyota/combat";
import { HealthBar } from "@/feature/combat/components/health-bar";

type TankPartProps = {
  position?: [number, number, number];
  health: number;
  maxHealth: number;
  team?: Team;
  barColor?: string;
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
          position={barPosition}
        />
      )}
    </group>
  );
}
