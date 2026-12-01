"use client";

import { useRef } from "react";
import { useGameFrame } from "@/render-loop";
import { useBattle } from "@/store/battle/battle-selectors";
import { useMissionRunner } from "@/store/missions/mission-store-provider";
import { setMissionUnitPositions } from "@toyota/missions";
import type { Vec2 } from "@toyota/missions";

export function MissionPositionBridge() {
  const { registry } = useBattle();
  const runner = useMissionRunner();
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
    for (const id of positions.keys()) {
      if (!registry.get(id)) positions.delete(id);
    }
    runner.setUnitPositions(positions);
    setMissionUnitPositions(positions);
  }, "missionPositions");

  return null;
}
