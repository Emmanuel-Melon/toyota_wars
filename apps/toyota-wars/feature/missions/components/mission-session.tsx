"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { COMBAT_CONFIG } from "@toyota/combat";
import { DEFAULT_ARENA } from "@/lib/map/arena";
import type { MapPosition, VehicleSpawn } from "@/lib/map/map.types";
import {
  MissionRunner,
  type Mission,
  type MissionHost,
  type Squad,
  type Vec2,
} from "@toyota/missions";
import {
  UNIT_TEMPLATES,
  type UnitTemplateId,
} from "@/lib/missions/data/templates";
import { createPlayerSupportSquad } from "@/lib/squad/player-squad";
import type { RosterSquadSpawn } from "@/lib/squad/squad.roster";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { useArenaActions } from "@/store/arena/arena-selectors";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { resetFailureSequence } from "@/lib/game/failure-sequence";
import { useCombatRoster } from "@/store/combat/combat-selectors";
import { useCombatStore } from "@/store/combat/combat-store-provider";
import { MissionStoreProvider } from "@/store/missions/mission-store-provider";

type MissionSessionValue = {
  runner: MissionRunner;
  startMission: (mission: Mission) => void;
  returnToMenu: () => void;
};

const MissionSessionCtx = createContext<MissionSessionValue | null>(null);

function headingToward(from: Vec2, to: Vec2): number {
  return Math.atan2(to.x - from.x, to.z - from.z);
}

function paletteFor(template: UnitTemplateId, squad: Squad, index: number) {
  const palettes = UNIT_TEMPLATES[template].palettes[squad.team];
  return palettes[index % palettes.length];
}

function missionSquadSpawn(squad: Squad, playerSpawn: Vec2): RosterSquadSpawn {
  const units = squad.units.map((unit, index) => {
    const point = squad.spawnPoints[index % squad.spawnPoints.length];
    const position: [number, number] = [point.x, point.z];
    const rotationY = point.yaw ?? headingToward(point, playerSpawn);
    const template = unit.template as UnitTemplateId;
    const spawn: VehicleSpawn = {
      position,
      rotationY,
      palette: paletteFor(template, squad, index),
      model:
        (unit.model as VehicleModelId | undefined) ??
        UNIT_TEMPLATES[template].model,
      formationOffset: undefined,
    };

    return {
      template: unit.template as UnitTemplateId,
      spawn,
      maxHealth: UNIT_TEMPLATES[unit.template as UnitTemplateId].maxHealth,
      isLeader: unit.isLeader,
    };
  });

  return {
    id: squad.id,
    team: squad.team,
    units,
    initialOrder: squad.initialOrder,
    personality: squad.personality,
    formationType: squad.formation,
    formationSpacing: squad.spacing,
    holdFormation: squad.holdFormation,
    holdPosition: squad.spawnAnchor?.holdPosition ?? false,
    fireMode: squad.fireMode,
  };
}

export function MissionSessionProvider({ children }: { children: ReactNode }) {
  const { roster, events, resetBattle } = useCombatRoster();
  const controlledUnitId = useCombatStore((s) => s.controlledUnitId);
  const controlledUnitIdRef = useRef(controlledUnitId);
  controlledUnitIdRef.current = controlledUnitId;
  const { setArenaSource } = useArenaActions();
  const playerSpawn = useRef<Vec2>(DEFAULT_ARENA.arena.playerSpawn);

  const host = useMemo<MissionHost>(
    () => ({
      setupArena(arena, squads, clearancePoints = []) {
        playerSpawn.current = arena.playerSpawn;
        setArenaSource({
          arena,
          squads,
          structureSeed: arena.seed,
          clearancePoints: clearancePoints.map((point): MapPosition => [
            point.x,
            point.z,
          ]),
        });
        resetBattle();
        roster.registerPlayer(
          COMBAT_CONFIG.PLAYER_ID,
          COMBAT_CONFIG.PLAYER_MAX_HEALTH,
        );
        const playerHeading =
          arena.heading ??
          (arena.playerSpawn.x === 0 && arena.playerSpawn.z === 0
            ? 0
            : Math.atan2(-arena.playerSpawn.x, -arena.playerSpawn.z));
        const spawnsInsideBase = (arena.structures ?? []).some((s) => {
          if (s.structure !== "base") return false;
          const halfW = (s.width ?? 36) / 2 + 2;
          const halfD = (s.depth ?? 32) / 2 + 2;
          return (
            Math.abs(arena.playerSpawn.x - s.position.x) <= halfW &&
            Math.abs(arena.playerSpawn.z - s.position.z) <= halfD
          );
        });
        roster.addSquad(
          createPlayerSupportSquad(
            { x: arena.playerSpawn.x, z: arena.playerSpawn.z },
            playerHeading,
            { compact: spawnsInsideBase },
          ),
        );
      },
      spawnSquad(squad) {
        const spawned = roster.addSquad(
          missionSquadSpawn(squad, playerSpawn.current),
        );
        return spawned.map((unit) => ({
          unitId: unit.id,
          isLeader: unit.isLeader,
        }));
      },
      resetPlayerHealth() {
        const unitId = controlledUnitIdRef.current;
        roster.healUnit(
          unitId,
          roster.getUnit(unitId)?.maxHealth ?? COMBAT_CONFIG.PLAYER_MAX_HEALTH,
        );
      },
      cleanup() {
        resetBattle();
      },
    }),
    [resetBattle, roster, setArenaSource],
  );

  const [runner] = useState(
    () =>
      new MissionRunner(host, {
        playerUnitId: COMBAT_CONFIG.PLAYER_ID,
        onProfile: (phase, durationMs) => {
          if (perfMetrics.isEnabled()) {
            perfMetrics.recordPhase(phase, durationMs);
          }
        },
      }),
  );

  useEffect(() => runner.attach(events), [runner, events]);

  useEffect(() => {
    runner.setPlayerUnitId(controlledUnitId);
  }, [controlledUnitId, runner]);

  const startMission = useCallback(
    (mission: Mission) => {
      runner.load(mission);
      runner.start();
    },
    [runner],
  );

  const returnToMenu = useCallback(() => {
    resetFailureSequence();
    runner.reset();
    setArenaSource(DEFAULT_ARENA);
    resetBattle();
    roster.registerPlayer(
      COMBAT_CONFIG.PLAYER_ID,
      COMBAT_CONFIG.PLAYER_MAX_HEALTH,
    );
    roster.addSquad(
      createPlayerSupportSquad(
        DEFAULT_ARENA.arena.playerSpawn,
        DEFAULT_ARENA.arena.heading ?? 0,
      ),
    );
  }, [resetBattle, roster, runner, setArenaSource]);

  const value = useMemo<MissionSessionValue>(
    () => ({ runner, startMission, returnToMenu }),
    [runner, startMission, returnToMenu],
  );

  return (
    <MissionStoreProvider runner={runner}>
      <MissionSessionCtx.Provider value={value}>
        {children}
      </MissionSessionCtx.Provider>
    </MissionStoreProvider>
  );
}

export function useMissionSession(): MissionSessionValue {
  const value = useContext(MissionSessionCtx);
  if (!value)
    throw new Error(
      "useMissionSession must be used inside MissionSessionProvider",
    );
  return value;
}
