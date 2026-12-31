import type { RefObject } from "react";
import { createStore } from "zustand/vanilla";
import type { StoreApi } from "zustand/vanilla";
import {
  type EnemyTarget,
  type HealthMap,
  type TargetPart,
  type Team,
} from "@toyota/combat";
import type { ArenaRuntime } from "@/lib/map/arena";
import type { RosterUnit } from "@/lib/squad/squad.roster";
import { resolveVehicleModel } from "@/lib/vehicles/vehicle.config";
import type { VehicleModelId } from "@/lib/vehicles/vehicle.types";
import type { CombatStoreState } from "./combat/combat-store";

export type TargetsStoreState = {
  enemies: EnemyTarget[];
  allyTargets: EnemyTarget[];
  playerTarget: RefObject<EnemyTarget>;
  projectileTargets: RefObject<EnemyTarget[]>;
  recompute: () => void;
  setInputs: (arena: ArenaRuntime, playerModel: VehicleModelId) => void;
  connect: () => () => void;
  dispose: () => void;
};

function hitboxesFor(model?: VehicleModelId): TargetPart[] {
  return [...resolveVehicleModel(model ? { model } : null).frame.hitboxes];
}

function makeTarget(
  id: string,
  team: Team,
  x: number,
  z: number,
  heading: number,
  arena: ArenaRuntime,
  parts: TargetPart[],
): EnemyTarget {
  return {
    id,
    team,
    heading,
    position: [x, arena.terrain.getVehicleHeight(x, z), z],
    parts,
  };
}

function rosterTargets(
  units: readonly RosterUnit[],
  team: Team,
  arena: ArenaRuntime,
  health: HealthMap,
): EnemyTarget[] {
  const targets: EnemyTarget[] = [];
  for (const unit of units) {
    if (unit.team !== team || unit.kind !== "tank" || !unit.spawn) continue;
    if ((health[unit.id] ?? unit.maxHealth) <= 0) continue;
    targets.push(
      makeTarget(
        unit.id,
        unit.team,
        unit.spawn.position[0],
        unit.spawn.position[1],
        unit.spawn.rotationY,
        arena,
        hitboxesFor(unit.spawn.model),
      ),
    );
  }
  return targets;
}

function makePlayerTarget(
  arena: ArenaRuntime,
  controlledUnitId: string,
  playerModel: VehicleModelId,
): EnemyTarget {
  const [x, z] = arena.playerSpawn;
  return {
    id: controlledUnitId,
    team: "ally",
    heading: arena.playerHeading,
    position: [x, arena.terrain.getVehicleHeight(x, z), z],
    parts: hitboxesFor(playerModel),
  };
}

export function createTargetsStore({
  combatApi,
  arena: initialArena,
  playerModel: initialPlayerModel,
}: {
  combatApi: StoreApi<CombatStoreState>;
  arena: ArenaRuntime;
  playerModel: VehicleModelId;
}): StoreApi<TargetsStoreState> {
  let arena = initialArena;
  let playerModel = initialPlayerModel;
  let unsubscribeCombat: (() => void) | null = null;
  let lastUnits: readonly RosterUnit[];
  let lastHealth: HealthMap;
  let lastControlledUnitId: string;

  const initialCombat = combatApi.getState();
  lastUnits = initialCombat.units;
  lastHealth = initialCombat.health;
  lastControlledUnitId = initialCombat.controlledUnitId;

  const playerTarget: RefObject<EnemyTarget> = {
    current: makePlayerTarget(arena, lastControlledUnitId, playerModel),
  };
  const initialEnemies = rosterTargets(lastUnits, "enemy", arena, lastHealth);
  const initialAllyTargets = rosterTargets(
    lastUnits,
    "ally",
    arena,
    lastHealth,
  ).filter((target) => target.id !== lastControlledUnitId);
  const projectileTargets: RefObject<EnemyTarget[]> = {
    current: [...initialEnemies, ...initialAllyTargets, playerTarget.current],
  };

  const store = createStore<TargetsStoreState>()((set, get) => {
    const recompute = () => {
      const { units, health, controlledUnitId, contactLocked } =
        combatApi.getState();
      const enemies = contactLocked
        ? []
        : rosterTargets(units, "enemy", arena, health);
      const allyTargets = rosterTargets(units, "ally", arena, health).filter(
        (target) => target.id !== controlledUnitId,
      );
      const controlledSpawn = units.find(
        (unit) => unit.id === controlledUnitId,
      )?.spawn;

      playerTarget.current.id = controlledUnitId;
      playerTarget.current.parts = hitboxesFor(
        controlledSpawn?.model ?? playerModel,
      );
      projectileTargets.current = [
        ...enemies,
        ...allyTargets,
        playerTarget.current,
      ];

      set({ enemies, allyTargets });
    };

    const disconnect = () => {
      if (!unsubscribeCombat) return;
      unsubscribeCombat();
      unsubscribeCombat = null;
    };

    return {
      enemies: initialEnemies,
      allyTargets: initialAllyTargets,
      playerTarget,
      projectileTargets,

      recompute,

      setInputs: (nextArena, nextPlayerModel) => {
        if (nextArena === arena && nextPlayerModel === playerModel) return;
        const arenaChanged = nextArena !== arena;
        arena = nextArena;
        playerModel = nextPlayerModel;
        if (arenaChanged) {
          const [x, z] = arena.playerSpawn;
          playerTarget.current.position[0] = x;
          playerTarget.current.position[1] = arena.terrain.getVehicleHeight(
            x,
            z,
          );
          playerTarget.current.position[2] = z;
          playerTarget.current.heading = arena.playerHeading;
        }
        get().recompute();
      },

      connect: () => {
        disconnect();
        const state = combatApi.getState();
        lastUnits = state.units;
        lastHealth = state.health;
        lastControlledUnitId = state.controlledUnitId;
        let lastContactLocked = state.contactLocked;
        unsubscribeCombat = combatApi.subscribe((next) => {
          if (
            next.units === lastUnits &&
            next.health === lastHealth &&
            next.controlledUnitId === lastControlledUnitId &&
            next.contactLocked === lastContactLocked
          ) {
            return;
          }
          lastUnits = next.units;
          lastHealth = next.health;
          lastControlledUnitId = next.controlledUnitId;
          lastContactLocked = next.contactLocked;
          get().recompute();
        });
        get().recompute();
        return disconnect;
      },

      dispose: disconnect,
    };
  });

  store.getState().recompute();

  return store;
}
