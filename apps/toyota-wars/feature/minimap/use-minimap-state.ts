"use client";

import { useRef } from "react";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { usePlayerBody } from "@/store/player/player-selectors";
import {
  useCombatHealth,
  useCombatRadarOnline,
  useReconMarks,
} from "@/store/combat/combat-selectors";
import { useAllyTargets, useEnemies } from "@/store/targets/targets-selectors";
import { useMission } from "@/store/missions/mission-selectors";
import type { MinimapState } from "./minimap.types";

/**
 * Reads the five contexts the minimap depends on and keeps a per-frame
 * snapshot in a ref so the draw loop never closes over stale values.
 */
export function useMinimapState() {
  const arena = useArenaRuntime();
  const playerBody = usePlayerBody();
  const allyTargets = useAllyTargets();
  const enemies = useEnemies();
  const { health } = useCombatHealth();
  const radarOnline = useCombatRadarOnline();
  const { activeObjective, objectives } = useMission();
  const reconMarks = useReconMarks();

  const stateRef = useRef<MinimapState>({
    objective: activeObjective,
    playerBody,
    allyTargets,
    enemies,
    enemiesVisible: radarOnline,
    health,
    arena,
    reconMarks,
  });
  stateRef.current = {
    objective: activeObjective,
    playerBody,
    allyTargets,
    enemies,
    enemiesVisible: radarOnline,
    health,
    arena,
    reconMarks,
  };

  return { stateRef, activeObjective, objectives };
}
