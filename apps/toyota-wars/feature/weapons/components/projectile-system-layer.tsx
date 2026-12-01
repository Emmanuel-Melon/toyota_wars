// apps/toyota-wars/feature/weapons/components/projectile-system-layer.tsx
"use client";

import { useCallback } from "react";
import type { VehiclePart } from "@toyota/combat";
import {
  useCombatEvents,
  useCombatHealth,
} from "@/store/combat/combat-selectors";
import { usePlayerBody, usePlayerGates } from "@/store/player/player-selectors";
import { useProjectileTargets } from "@/store/targets/targets-selectors";
import { ProjectileSystem } from "./projectile-system";
import { FxAudio } from "../../fx/components/fx-audio";
import { IncomingFireRadioBridge } from "@/feature/radio/components/incoming-fire-radio-bridge";
import { useProjectileSystem } from "../../../context/battle-context";

export function ProjectileSystemLayer() {
  const { health } = useCombatHealth();
  const { onHit, onKill, getHealth, recordPlayerDamage } = useCombatEvents();
  const { paused } = usePlayerGates();
  const playerBody = usePlayerBody();
  const projectileTargets = useProjectileTargets();
  const projectiles = useProjectileSystem();

  const handleHit = useCallback(
    (
      id: string,
      part: VehiclePart,
      damage: number,
      source: "player" | "ai",
    ) => {
      onHit(id, part, damage, source);
      if (source === "player") {
        recordPlayerDamage(id, damage);
      }
    },
    [onHit, recordPlayerDamage],
  );

  return (
    <>
      <ProjectileSystem
        systemRef={projectiles}
        targets={projectileTargets}
        health={health}
        getHealth={getHealth}
        onHit={handleHit}
        onKill={onKill}
        listener={playerBody.position}
        paused={paused}
      />
      <FxAudio />
      <IncomingFireRadioBridge />
    </>
  );
}
