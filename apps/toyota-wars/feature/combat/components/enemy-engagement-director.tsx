// apps/toyota-wars/feature/combat/components/enemy-engagement-director.tsx
"use client";

import { useRef } from "react";
import {
  computePlayerFocusQuota,
  type PlayerEngagementCandidate,
} from "@toyota/ai";
import { COMBAT_CONFIG } from "@toyota/combat";
import { useGameFrame } from "@/render-loop";
import { canObserveTarget } from "@/lib/agents/vision.sense";
import { visionProfileForWeapon } from "@/lib/agents/vision.config";
import { TANK_CONFIG } from "@/lib/agents/agent-runtime.config";
import { SQUAD_CONFIG } from "@/lib/squad/squad.config";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useBattle } from "@/store/battle/battle-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";

/**
 * Runs once per frame in `"squadTargets"` (before `"squadCommand"`) to reconcile
 * the global attack-token pool targeting the player (default: 1 Primary,
 * 1 Flanking/Support, 2 Suppression) across all enemy squads.
 */
export function EnemyEngagementDirector() {
  const { registry, engagementDirector } = useBattle();
  const combatApi = useCombatStoreApi();
  const arena = useArenaRuntime();
  const candidatesRef = useRef<PlayerEngagementCandidate[]>([]);
  const poolRef = useRef<PlayerEngagementCandidate[]>([]);

  useGameFrame(() => {
    const nowMs = performance.now();
    const { controlledUnitId, health, dyingUnits, getPlayerAggro } =
      combatApi.getState();
    const player = registry.get(controlledUnitId);
    if (
      !player ||
      (health[controlledUnitId] ?? COMBAT_CONFIG.MAX_HEALTH) <= 0
    ) {
      engagementDirector.clear();
      return;
    }

    const playerPos = player.position;
    const aggroRadius = TANK_CONFIG.combat.playerAggroRadius;
    const aggroRadiusSq = aggroRadius * aggroRadius;
    const obstacles = arena.obstacles;

    const candidates = candidatesRef.current;
    const pool = poolRef.current;
    candidates.length = 0;

    let engagedEnemies = 0;
    let engagedEnemyStrength = 0;

    const enemies = registry.aiByTeam("enemy");
    for (let i = 0; i < enemies.length; i += 1) {
      const unit = enemies[i];
      const rawHealth = health[unit.id] ?? COMBAT_CONFIG.MAX_HEALTH;
      if (rawHealth <= 0 || dyingUnits[unit.id] === true) {
        engagementDirector.returnToken(unit.id, "dead", nowMs);
        continue;
      }

      const dx = unit.position.x - playerPos.x;
      const dz = unit.position.z - playerPos.z;
      const distSq = dx * dx + dz * dz;
      const aggro = getPlayerAggro(unit.id);
      if (
        distSq > aggroRadiusSq &&
        aggro < TANK_CONFIG.combat.playerAggroDamage
      ) {
        continue;
      }

      const healthFrac = Math.min(1, rawHealth / COMBAT_CONFIG.MAX_HEALTH);
      engagedEnemies += 1;
      engagedEnemyStrength += healthFrac;

      const profile = visionProfileForWeapon(unit.loadout?.weapon);
      const hasLineOfSight = canObserveTarget({
        origin: unit.body.position,
        heading: unit.body.heading,
        targetPosition: playerPos,
        profile,
        obstacles,
      });

      const idx = candidates.length;
      let entry = pool[idx];
      if (!entry) {
        entry = {
          id: unit.id,
          distance: 0,
          aggro: 0,
          health: 1,
          hasLineOfSight: false,
          angleFromPlayer: 0,
        };
        pool[idx] = entry;
      }
      entry.id = unit.id;
      entry.distance = Math.sqrt(distSq);
      entry.aggro = aggro;
      entry.health = healthFrac;
      entry.hasLineOfSight = hasLineOfSight;
      entry.angleFromPlayer = Math.atan2(dx, dz);
      candidates.push(entry);
    }

    let nearbyAllies = 0;
    let nearbyAllyStrength = 0;
    const allies = registry.aiByTeam("ally");
    for (let i = 0; i < allies.length; i += 1) {
      const ally = allies[i];
      const rawHealth = health[ally.id] ?? COMBAT_CONFIG.MAX_HEALTH;
      if (rawHealth <= 0) continue;
      const dx = ally.position.x - playerPos.x;
      const dz = ally.position.z - playerPos.z;
      if (dx * dx + dz * dz > aggroRadiusSq) continue;
      nearbyAllies += 1;
      nearbyAllyStrength += Math.min(1, rawHealth / COMBAT_CONFIG.MAX_HEALTH);
    }

    const quota = computePlayerFocusQuota({
      enemyVehicles: engagedEnemies,
      allyVehicles: nearbyAllies,
      allyStrength: nearbyAllyStrength,
      enemyStrength: engagedEnemyStrength,
      config: SQUAD_CONFIG.enemyPlayerFocus,
    });

    engagementDirector.evaluate(candidates, quota, nowMs);
  }, "squadTargets");

  return null;
}
