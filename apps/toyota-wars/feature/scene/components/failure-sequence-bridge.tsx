// apps/toyota-wars/feature/scene/components/failure-sequence-bridge.tsx
"use client";

import { useEffect } from "react";
import {
  enterFailureSequence,
  resetFailureSequence,
  type FailureReason,
} from "@/lib/game/failure-sequence";
import { useMission } from "@/store/missions/mission-selectors";
import { useCombatOutcome } from "@/store/combat/combat-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { usePlayerGates } from "@/store/player/player-selectors";
import { useEnemies } from "@/store/targets/targets-selectors";
import { useBattle } from "@/store/battle/battle-selectors";

/**
 * Bridges mission failure / player defeat into the slow-motion `FAILING`
 * sequence, choosing the appropriate failure headline and orbit focus point
 * (player wreck, or lead escaping convoy vehicle when a convoy escapes).
 */
export function FailureSequenceBridge() {
  const { status, result, objectives } = useMission();
  const { winner } = useCombatOutcome();
  const { destroyed } = usePlayerGates();
  const playerApi = usePlayerStoreApi();
  const enemies = useEnemies();
  const { registry } = useBattle();

  const missionActive = status === "briefing" || status === "active";
  const isFailing = status === "failed" || (winner === "enemy" && !missionActive);

  useEffect(() => {
    if (!isFailing) return;

    const objectiveList = result?.objectives ?? objectives;
    const failedObjectives = objectiveList.filter(
      (obj) => obj.status === "failed",
    );
    const convoyEscaped = failedObjectives.some(
      (obj) =>
        obj.id.toLowerCase().includes("convoy") ||
        obj.title.toLowerCase().includes("convoy"),
    );

    const playerPos = playerApi.getState().playerBody.position;
    let focusPos: { x: number; y: number; z: number } = {
      x: playerPos.x,
      y: playerPos.y,
      z: playerPos.z,
    };
    let reason: FailureReason = destroyed
      ? "vehicle-destroyed"
      : "mission-failed";

    if (convoyEscaped) {
      reason = "convoy-escaped";
      // Orbit the lead living convoy vehicle when the convoy escapes
      const convoyEnemy =
        enemies.find((e) => e.id.toLowerCase().includes("convoy")) ??
        enemies[0];
      if (convoyEnemy) {
        const liveUnit = registry.get(convoyEnemy.id);
        if (liveUnit) {
          focusPos = {
            x: liveUnit.position.x,
            y: liveUnit.position.y,
            z: liveUnit.position.z,
          };
        } else {
          focusPos = {
            x: convoyEnemy.position[0],
            y: convoyEnemy.position[1],
            z: convoyEnemy.position[2],
          };
        }
      }
    }

    enterFailureSequence(focusPos, reason);
  }, [isFailing, destroyed, result, objectives, playerApi, enemies, registry]);

  useEffect(() => () => resetFailureSequence(), []);

  return null;
}
