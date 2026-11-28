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
import { MissionContext } from "@/context/missions.context";
import {
  UNIT_TEMPLATES,
  type UnitTemplateId,
} from "@/lib/missions/data/templates";
import type { RosterSquadSpawn } from "@/lib/squad/squad.roster";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import { SKIRMISH_SQUADS } from "@/feature/vehciles/spawns";
import { useArenaControls } from "@/context/arena-context";
import { useCombat } from "@/context/combat-context";

type MissionSessionValue = {
  runner: MissionRunner;
  startMission: (mission: Mission) => void;
  retryMission: () => void;
  returnToSkirmish: () => void;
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
  const { roster, events, resetBattle, controlledUnitId } = useCombat();
  const controlledUnitIdRef = useRef(controlledUnitId);
  controlledUnitIdRef.current = controlledUnitId;
  const { setArenaSource } = useArenaControls();
  const playerSpawn = useRef<Vec2>(DEFAULT_ARENA.arena.playerSpawn);
  const lastMission = useRef<Mission | null>(null);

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
          roster.getUnit(unitId)?.maxHealth ??
            COMBAT_CONFIG.PLAYER_MAX_HEALTH,
        );
      },
      cleanup() {
        resetBattle();
      },
    }),
    [resetBattle, roster, setArenaSource],
  );

  const [runner] = useState(
    () => new MissionRunner(host, { playerUnitId: COMBAT_CONFIG.PLAYER_ID }),
  );

  useEffect(() => runner.attach(events), [runner, events]);

  useEffect(() => {
    runner.setPlayerUnitId(controlledUnitId);
  }, [controlledUnitId, runner]);

  const startMission = useCallback(
    (mission: Mission) => {
      lastMission.current = mission;
      runner.load(mission);
      runner.start();
    },
    [runner],
  );

  const retryMission = useCallback(() => {
    const mission = lastMission.current;
    if (!mission) return;
    runner.load(mission);
    runner.start();
  }, [runner]);

  const returnToSkirmish = useCallback(() => {
    runner.reset();
    lastMission.current = null;
    setArenaSource(DEFAULT_ARENA);
    resetBattle();
    roster.registerPlayer(
      COMBAT_CONFIG.PLAYER_ID,
      COMBAT_CONFIG.PLAYER_MAX_HEALTH,
    );
    for (const squad of SKIRMISH_SQUADS) roster.addSquad(squad);
  }, [resetBattle, roster, runner, setArenaSource]);

  const value = useMemo<MissionSessionValue>(
    () => ({ runner, startMission, retryMission, returnToSkirmish }),
    [runner, startMission, retryMission, returnToSkirmish],
  );

  return (
    <MissionContext.Provider value={runner}>
      <MissionSessionCtx.Provider value={value}>
        {children}
      </MissionSessionCtx.Provider>
    </MissionContext.Provider>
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
