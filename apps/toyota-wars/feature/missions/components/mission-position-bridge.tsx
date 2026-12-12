"use client";

import { useRef } from "react";
import { useGameFrame } from "@/render-loop";
import { useBattle } from "@/store/battle/battle-selectors";
import { useMissionRunner } from "@/store/missions/mission-store-provider";
import { setMissionUnitPositions } from "@toyota/missions";
import type { Vec2 } from "@toyota/missions";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";

export function MissionPositionBridge() {
  const { registry } = useBattle();
  const runner = useMissionRunner();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();
  const positionsRef = useRef(new Map<string, Vec2>());

  useGameFrame(() => {
    const positions = positionsRef.current;
    for (const unit of registry.all()) {
      let point = positions.get(unit.id);
      if (!point) {
        point = { x: unit.position.x, z: unit.position.z };
        positions.set(unit.id, point);
      } else {
        point.x = unit.position.x;
        point.z = unit.position.z;
      }
    }
    // Mission reach/escort objectives alias the controlled unit as "player".
    // Use the authoritative player body as fallback (works even if registry
    // entry is momentarily unavailable during vehicle switching/spawn).
    const controlledId = combatApi.getState().controlledUnitId;
    const bodyPos = playerApi.getState().playerBody?.position;
    const playerPos =
      registry.get("player")?.position ??
      registry.get(controlledId)?.position ??
      bodyPos;
    if (playerPos) {
      const point = positions.get("player");
      if (point) {
        point.x = playerPos.x;
        point.z = playerPos.z;
      } else {
        positions.set("player", { x: playerPos.x, z: playerPos.z });
      }
    }
    for (const id of positions.keys()) {
      if (id !== "player" && !registry.get(id)) positions.delete(id);
    }
    runner.setUnitPositions(positions);
    setMissionUnitPositions(positions);
  }, "missionPositions");

  return null;
}
