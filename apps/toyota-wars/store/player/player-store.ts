import type { RefObject } from "react";
import { type Object3D, Vector3 } from "three";
import { createStore } from "zustand/vanilla";
import type { StoreApi } from "zustand/vanilla";
import {
  AIM_START,
  AimController,
  COMBAT_CONFIG,
  DEFAULT_FALLBACK_AIM_DISTANCE,
  WEAPONS,
  WeaponCelebrationSystem,
  getVehicleDamageEffects,
  partHealthRatio,
  projectPartHealth,
  type AimingMode,
  type AimState,
  type VehicleDamageEffects,
  type WeaponConfig,
  type WeaponId,
} from "@toyota/combat";

const PLAYER_HEAT_OVERHEAT = 1;

type VehicleAmmoEntry = {
  weaponId: WeaponId;
  current: number;
  reserve: number;
  heat: number;
  overheated: boolean;
};

function createFullAmmoEntry(weaponId: WeaponId): VehicleAmmoEntry {
  const spec = WEAPONS[weaponId].ammo;
  return {
    weaponId,
    current: spec.magSize,
    reserve: spec.reserveCapacity,
    heat: 0,
    overheated: false,
  };
}
import type { ArenaRuntime } from "@/lib/map/arena";
import {
  createRaycastVehicleBody,
  type RaycastVehicleBody,
} from "@/lib/vehicles/raycast-vehicle.body";
import { createPlayerRaycastVehicleConfig } from "@/lib/vehicles/raycast-vehicle.config";
import type { DriveCommand } from "@/lib/movement/movement.types";
import { SQUAD_CONFIG } from "@/lib/squad/squad.config";
import type { FireDesignationGroup } from "@/lib/squad/squad.types";
import type {
  VehicleLoadout,
  VehicleModelId,
  VehiclePlatform,
} from "@/lib/vehicles/vehicle.types";
import type { VehicleMotion } from "@/lib/vehicles/vehicle.motion";
import {
  createSpeedSenseState,
  resetSpeedSenseState,
  type SpeedSenseState,
} from "@/lib/vehicles/speed-sense";
import { VEHICLE_PLATFORMS } from "@/lib/vehicles/vehicle.config";
import {
  createRecoilState,
  type RecoilRef,
} from "@/feature/vehciles/hooks/use-wreck-visual";
import type { CombatStoreState } from "../combat/combat-store";
import { TargetsStoreState } from "../targets/targets-store";

export type VehicleBinding = {
  unitId: string;
  loadout: VehicleLoadout;
  maxHealth: number;
  position: [number, number];
  heading: number;
};

export type PlayerStoreState = {
  binding: VehicleBinding;
  controlledUnitId: string;
  playerMaxHealth: number;
  playerHealth: number;
  playerLoadout: VehicleLoadout;
  playerWeapon: WeaponConfig;
  playerVehicle: VehiclePlatform;
  playerModel: VehicleModelId;
  playerBody: RaycastVehicleBody;
  playerCommand: RefObject<DriveCommand>;
  playerMotion: RefObject<VehicleMotion>;
  speedSenseRef: RefObject<SpeedSenseState>;
  playerPartHealth: ReturnType<typeof projectPartHealth>;
  playerDamageEffects: VehicleDamageEffects;
  aimRef: RefObject<AimState>;
  aimTargetRef: RefObject<Vector3 | null>;
  playerAimController: RefObject<AimController>;
  celebrationRef: RefObject<WeaponCelebrationSystem>;
  recoilRef: RecoilRef;
  muzzleRef: RefObject<Object3D | null>;
  aimAlignedRef: RefObject<boolean>;
  firingRef: RefObject<boolean>;
  playerAmmo: RefObject<number>;
  reserveAmmo: RefObject<number>;
  reloadRemainingRef: RefObject<number>;
  reloadTotalRef: RefObject<number>;
  reloadMovedRef: RefObject<number>;
  heatRef: RefObject<number>;
  overheatedRef: RefObject<boolean>;
  reloading: boolean;
  reloadRemaining: number;
  heat: number;
  overheated: boolean;
  aimMode: AimingMode;
  paused: boolean;
  roamActive: boolean;
  flowInputLocked: boolean;
  destroyed: boolean;
  vehicleHalted: boolean;
  playerControlsLocked: boolean;
  possessVehicle: (binding: VehicleBinding) => void;
  transferUnitAmmo: (fromUnitId: string, toUnitId: string) => void;
  setAimMode: (mode: AimingMode) => void;
  getCurrentTargetId: () => string | null;
  spendAmmo: (cost: number) => boolean;
  refillAmmo: (amount: number) => number;
  startReload: () => boolean;
  tickWeaponState: (delta: number, firing: boolean) => void;
  designateFireFromAim: (group: FireDesignationGroup) => void;
  setInputs: (inputs: {
    arena?: ArenaRuntime;
    loadout?: VehicleLoadout;
    paused?: boolean;
    roamActive?: boolean;
    flowInputLocked?: boolean;
  }) => void;
  syncControlledUnitId: (unitId: string) => void;
  resetTransientState: () => void;
  resetAmmo: () => void;
  recompute: () => void;
  connect: () => () => void;
  dispose: () => void;
};

const MODEL_GLB_SCALE: Record<VehicleModelId, number> = {
  "land-cruiser": 1.15,
  hilux: 1.06,
  hiace: 1.15,
  radar: 1.15,
};

function buildBody(binding: VehicleBinding, arena: ArenaRuntime) {
  const vehicle = VEHICLE_PLATFORMS[binding.loadout.platform];
  const initialWheelRadius = 0.395 * (MODEL_GLB_SCALE[binding.loadout.model] ?? 1.15);
  const bodyConfig = createPlayerRaycastVehicleConfig(
    vehicle,
    initialWheelRadius,
  );
  return createRaycastVehicleBody(
    new Vector3(binding.position[0], 0, binding.position[1]),
    binding.heading,
    {
      terrain: arena.terrain,
      bound: arena.bound,
      obstacles: arena.obstacles,
    },
    bodyConfig,
  );
}

function derivePlayerState(
  binding: VehicleBinding,
  inputs: {
    paused: boolean;
    roamActive: boolean;
    flowInputLocked: boolean;
  },
  combat: CombatStoreState,
) {
  const playerMaxHealth = binding.maxHealth;
  const playerHealth = combat.health[binding.unitId] ?? playerMaxHealth;
  const playerPartHealth = projectPartHealth(
    combat.partHealth,
    binding.unitId,
    playerMaxHealth,
  );
  const playerDamageEffects = getVehicleDamageEffects(
    playerPartHealth,
    playerMaxHealth,
  );
  const destroyed = playerHealth <= 0;
  const vehicleHalted =
    inputs.roamActive || destroyed || inputs.flowInputLocked;
  const playerControlsLocked = inputs.paused || vehicleHalted;

  return {
    controlledUnitId: combat.controlledUnitId,
    playerMaxHealth,
    playerHealth,
    playerLoadout: binding.loadout,
    playerWeapon: WEAPONS[binding.loadout.weapon],
    playerVehicle: VEHICLE_PLATFORMS[binding.loadout.platform],
    playerModel: binding.loadout.model,
    playerPartHealth,
    playerDamageEffects,
    destroyed,
    vehicleHalted,
    playerControlsLocked,
  };
}

function applyDamageModifiers(
  body: RaycastVehicleBody,
  effects: VehicleDamageEffects,
  partHealth: ReturnType<typeof projectPartHealth>,
  maxHealth: number,
) {
  body.setDamageModifiers({
    maxSpeedFactor: effects.maxSpeedFactor,
    accelerationFactor: effects.accelerationFactor,
    turnRateFactor: effects.turnRateFactor,
    tractionFactor: effects.tractionFactor,
  });
  body.setWheelHealthFactors(
    partHealthRatio(partHealth?.wheelFL, "wheelFL", maxHealth),
    partHealthRatio(partHealth?.wheelFR, "wheelFR", maxHealth),
    partHealthRatio(partHealth?.wheelRL, "wheelRL", maxHealth),
    partHealthRatio(partHealth?.wheelRR, "wheelRR", maxHealth),
  );
}

export function createPlayerStore({
  combatApi,
  targetsApi,
  arena: initialArena,
  loadout: initialLoadout,
  paused: initialPaused,
  roamActive: initialRoamActive,
  flowInputLocked: initialFlowInputLocked,
}: {
  combatApi: StoreApi<CombatStoreState>;
  targetsApi: StoreApi<TargetsStoreState>;
  arena: ArenaRuntime;
  loadout: VehicleLoadout;
  paused: boolean;
  roamActive: boolean;
  flowInputLocked: boolean;
}): StoreApi<PlayerStoreState> {
  let arena = initialArena;
  let currentLoadout = initialLoadout;
  let paused = initialPaused;
  let roamActive = initialRoamActive;
  let flowInputLocked = initialFlowInputLocked;
  let unsubscribeCombat: (() => void) | null = null;

  const initialCombat = combatApi.getState();
  const initialBinding: VehicleBinding = {
    unitId: initialCombat.controlledUnitId,
    loadout: initialLoadout,
    maxHealth: COMBAT_CONFIG.PLAYER_MAX_HEALTH,
    position: [arena.playerSpawn[0], arena.playerSpawn[1]],
    heading: arena.playerHeading,
  };
  const initialDerived = derivePlayerState(
    initialBinding,
    { paused, roamActive, flowInputLocked },
    initialCombat,
  );

  let lastCombat = {
    controlledUnitId: initialCombat.controlledUnitId,
    health: initialCombat.health,
    partHealth: initialCombat.partHealth,
  };

  const playerCommand: RefObject<DriveCommand> = {
    current: { throttle: 0, desiredHeading: null, steer: 0 },
  };
  const playerMotion: RefObject<VehicleMotion> = {
    current: { speed: 0, steer: 0 },
  };
  const speedSenseRef: RefObject<SpeedSenseState> = {
    current: createSpeedSenseState(),
  };
  const aimRef: RefObject<AimState> = { current: { ...AIM_START } };
  const aimTargetRef: RefObject<Vector3 | null> = { current: null };
  const playerAimController: RefObject<AimController> = {
    current: new AimController("auto"),
  };
  const celebrationRef: RefObject<WeaponCelebrationSystem> = {
    current: new WeaponCelebrationSystem(),
  };
  const recoilRef: RecoilRef = { current: createRecoilState() };
  const muzzleRef: RefObject<Object3D | null> = { current: null };
  const aimAlignedRef: RefObject<boolean> = { current: false };
  const firingRef: RefObject<boolean> = { current: false };
  const initialAmmoSpec = WEAPONS[initialBinding.loadout.weapon].ammo;
  const vehicleAmmoByUnitId = new Map<string, VehicleAmmoEntry>([
    [
      initialBinding.unitId,
      createFullAmmoEntry(initialBinding.loadout.weapon),
    ],
  ]);

  const playerAmmo: RefObject<number> = {
    current: initialAmmoSpec.magSize,
  };
  const reserveAmmo: RefObject<number> = {
    current: initialAmmoSpec.reserveCapacity,
  };
  const reloadRemainingRef: RefObject<number> = { current: 0 };
  const reloadTotalRef: RefObject<number> = { current: 0 };
  const reloadMovedRef: RefObject<number> = { current: 0 };
  const heatRef: RefObject<number> = { current: 0 };
  const overheatedRef: RefObject<boolean> = { current: false };

  const store = createStore<PlayerStoreState>()((set, get) => {
    const recompute = () => {
      const state = get();
      const derived = derivePlayerState(
        state.binding,
        {
          paused: state.paused,
          roamActive: state.roamActive,
          flowInputLocked: state.flowInputLocked,
        },
        combatApi.getState(),
      );
      applyDamageModifiers(
        state.playerBody,
        derived.playerDamageEffects,
        derived.playerPartHealth,
        derived.playerMaxHealth,
      );
      set(derived);
    };

    const disconnect = () => {
      if (!unsubscribeCombat) return;
      unsubscribeCombat();
      unsubscribeCombat = null;
    };

    const saveActiveAmmo = (unitId: string, weaponId: WeaponId) => {
      vehicleAmmoByUnitId.set(unitId, {
        weaponId,
        current: playerAmmo.current,
        reserve: reserveAmmo.current,
        heat: heatRef.current,
        overheated: overheatedRef.current,
      });
    };

    const publishAmmoToCombat = (weaponId: WeaponId) => {
      const spec = WEAPONS[weaponId].ammo;
      const combat = combatApi.getState();
      combat.setMaxAmmo(spec.magSize);
      combat.setCurrentAmmo(playerAmmo.current);
      combat.setReserveAmmo(reserveAmmo.current);
    };

    const loadUnitAmmo = (
      unitId: string,
      weaponId: WeaponId,
      forceFull = false,
    ) => {
      let entry = vehicleAmmoByUnitId.get(unitId);
      if (forceFull || !entry || entry.weaponId !== weaponId) {
        entry = createFullAmmoEntry(weaponId);
        vehicleAmmoByUnitId.set(unitId, entry);
      }
      playerAmmo.current = entry.current;
      reserveAmmo.current = entry.reserve;
      reloadRemainingRef.current = 0;
      reloadTotalRef.current = 0;
      reloadMovedRef.current = 0;
      heatRef.current = entry.heat;
      overheatedRef.current = entry.overheated;
      publishAmmoToCombat(weaponId);
      return {
        reloading: false,
        reloadRemaining: 0,
        heat: entry.heat,
        overheated: entry.overheated,
      };
    };

    return {
      binding: initialBinding,
      ...initialDerived,
      playerBody: buildBody(initialBinding, arena),
      playerCommand,
      playerMotion,
      speedSenseRef,
      aimRef,
      aimTargetRef,
      playerAimController,
      celebrationRef,
      recoilRef,
      muzzleRef,
      aimAlignedRef,
      firingRef,
      playerAmmo,
      reserveAmmo,
      reloadRemainingRef,
      reloadTotalRef,
      reloadMovedRef,
      heatRef,
      overheatedRef,
      reloading: false,
      reloadRemaining: 0,
      heat: 0,
      overheated: false,
      aimMode: "auto",

      possessVehicle: (binding) => {
        const prevBinding = get().binding;
        saveActiveAmmo(prevBinding.unitId, prevBinding.loadout.weapon);
        const body = buildBody(binding, arena);
        set({ binding, playerBody: body });
        get().resetTransientState();
        const ammoUi = loadUnitAmmo(binding.unitId, binding.loadout.weapon);
        set(ammoUi);
        get().recompute();
        combatApi.getState().setControlledUnitId(binding.unitId);
      },

      transferUnitAmmo: (fromUnitId, toUnitId) => {
        if (fromUnitId === toUnitId) return;
        const activeBinding = get().binding;
        if (activeBinding.unitId === fromUnitId) {
          saveActiveAmmo(fromUnitId, activeBinding.loadout.weapon);
        }
        const source = vehicleAmmoByUnitId.get(fromUnitId);
        if (source) {
          vehicleAmmoByUnitId.set(toUnitId, { ...source });
        }
      },

      setAimMode: (mode) => {
        get().playerAimController.current.setMode(mode);
        set({ aimMode: mode });
      },

      getCurrentTargetId: () => get().playerAimController.current.getTargetId(),

      spendAmmo: (cost) => {
        const state = get();
        if (state.reloading || state.overheated) return false;
        if (playerAmmo.current < cost) return false;
        const ammoSpec = state.playerWeapon.ammo;
        playerAmmo.current -= cost;
        combatApi.getState().setCurrentAmmo(playerAmmo.current);
        heatRef.current = Math.min(
          PLAYER_HEAT_OVERHEAT,
          heatRef.current + ammoSpec.heatPerShot * cost,
        );
        const overheated =
          heatRef.current >= PLAYER_HEAT_OVERHEAT ? true : state.overheated;
        if (
          overheated !== overheatedRef.current ||
          Math.abs(heatRef.current - state.heat) >= 0.05
        ) {
          overheatedRef.current = overheated;
          set({ heat: heatRef.current, overheated });
        }
        saveActiveAmmo(state.binding.unitId, state.binding.loadout.weapon);
        if (playerAmmo.current <= 0 && reserveAmmo.current > 0) {
          get().startReload();
        }
        return true;
      },

      refillAmmo: (amount) => {
        if (amount <= 0) return 0;
        const state = get();
        const maxReserve = state.playerWeapon.ammo.reserveCapacity;
        const next = Math.min(maxReserve, reserveAmmo.current + amount);
        const gained = next - reserveAmmo.current;
        if (gained <= 0) return 0;
        reserveAmmo.current = next;
        combatApi.getState().setReserveAmmo(next);
        saveActiveAmmo(state.binding.unitId, state.binding.loadout.weapon);
        if (playerAmmo.current <= 0 && !state.reloading) {
          get().startReload();
        }
        return gained;
      },

      startReload: () => {
        const state = get();
        const ammoSpec = state.playerWeapon.ammo;
        if (state.reloading) return false;
        if (playerAmmo.current >= ammoSpec.magSize) return false;
        if (reserveAmmo.current <= 0) return false;
        reloadRemainingRef.current = ammoSpec.reloadSeconds;
        reloadTotalRef.current = Math.min(
          ammoSpec.magSize - playerAmmo.current,
          reserveAmmo.current,
        );
        reloadMovedRef.current = 0;
        set({ reloading: true, reloadRemaining: ammoSpec.reloadSeconds });
        return true;
      },

      tickWeaponState: (delta, firing) => {
        const state = get();
        const ammoSpec = state.playerWeapon.ammo;
        let changed = false;
        let nextHeat = heatRef.current;
        let nextOverheated = overheatedRef.current;
        let nextReloading = state.reloading;
        let nextReloadRemaining = reloadRemainingRef.current;

        if (!firing && !nextReloading) {
          nextHeat = Math.max(
            0,
            nextHeat - ammoSpec.heatDecayPerSec * Math.max(0, delta),
          );
        } else if (!firing) {
          nextHeat = Math.max(
            0,
            nextHeat - ammoSpec.heatDecayPerSec * 0.5 * Math.max(0, delta),
          );
        }
        if (nextOverheated && nextHeat <= ammoSpec.overheatRecover) {
          nextOverheated = false;
        }

        if (nextReloading) {
          nextReloadRemaining = Math.max(
            0,
            nextReloadRemaining - Math.max(0, delta),
          );
          reloadRemainingRef.current = nextReloadRemaining;

          const reloadSec = Math.max(0.1, ammoSpec.reloadSeconds);
          const progress = 1 - nextReloadRemaining / reloadSec;
          const targetMoved = Math.min(
            reloadTotalRef.current,
            Math.floor(progress * reloadTotalRef.current),
          );
          const wanted = targetMoved - reloadMovedRef.current;
          if (wanted > 0) {
            const moved = Math.min(wanted, reserveAmmo.current);
            if (moved > 0) {
              playerAmmo.current += moved;
              reserveAmmo.current -= moved;
              reloadMovedRef.current += moved;
              combatApi.getState().setCurrentAmmo(playerAmmo.current);
              combatApi.getState().setReserveAmmo(reserveAmmo.current);
              saveActiveAmmo(state.binding.unitId, state.binding.loadout.weapon);
            }
          }

          if (nextReloadRemaining <= 0) {
            nextReloading = false;
          }
        }

        heatRef.current = nextHeat;
        overheatedRef.current = nextOverheated;
        const quantizedReloadRemaining = nextReloading
          ? Math.ceil(nextReloadRemaining * 10) / 10
          : 0;
        const heatCrossedZero = nextHeat === 0 && state.heat > 0;
        if (heatCrossedZero || Math.abs(nextHeat - state.heat) >= 0.05) {
          changed = true;
        }
        if (nextOverheated !== state.overheated) changed = true;
        if (nextReloading !== state.reloading) changed = true;
        if (quantizedReloadRemaining !== state.reloadRemaining) changed = true;
        if (changed) {
          set({
            heat: nextHeat,
            overheated: nextOverheated,
            reloading: nextReloading,
            reloadRemaining: quantizedReloadRemaining,
          });
        }
      },

      designateFireFromAim: (group) => {
        const state = get();
        if (state.playerControlsLocked) return;
        const aim = aimTargetRef.current;
        const origin = state.playerBody.position;
        const point = aim
          ? { x: aim.x, z: aim.z }
          : {
              x:
                origin.x +
                Math.sin(state.playerBody.heading) *
                  DEFAULT_FALLBACK_AIM_DISTANCE,
              z:
                origin.z +
                Math.cos(state.playerBody.heading) *
                  DEFAULT_FALLBACK_AIM_DISTANCE,
            };
        let targetId: string | undefined;
        let closest = SQUAD_CONFIG.designateVehicleSnapRadius ** 2;
        for (const enemy of targetsApi.getState().enemies) {
          const dx = enemy.position[0] - point.x;
          const dz = enemy.position[2] - point.z;
          const distanceSq = dx * dx + dz * dz;
          if (distanceSq < closest) {
            closest = distanceSq;
            targetId = enemy.id;
          }
        }
        combatApi.getState().designateFire(group, point, targetId);
      },

      setInputs: (inputs) => {
        const arenaChanged =
          inputs.arena !== undefined && inputs.arena !== arena;
        if (arenaChanged && inputs.arena) arena = inputs.arena;

        const loadoutChanged =
          inputs.loadout !== undefined && inputs.loadout !== currentLoadout;
        if (loadoutChanged && inputs.loadout) {
          currentLoadout = inputs.loadout;
        }
        const bindingLoadoutChanged =
          loadoutChanged &&
          inputs.loadout !== undefined &&
          get().binding.unitId === COMBAT_CONFIG.PLAYER_ID;

        if (inputs.paused !== undefined) paused = inputs.paused;
        if (inputs.roamActive !== undefined) roamActive = inputs.roamActive;
        if (inputs.flowInputLocked !== undefined) {
          flowInputLocked = inputs.flowInputLocked;
        }

        let nextBinding = get().binding;
        if (arenaChanged) {
          nextBinding = {
            unitId: combatApi.getState().controlledUnitId,
            loadout: currentLoadout,
            maxHealth: COMBAT_CONFIG.PLAYER_MAX_HEALTH,
            position: [arena.playerSpawn[0], arena.playerSpawn[1]],
            heading: arena.playerHeading,
          };
        } else if (bindingLoadoutChanged && inputs.loadout) {
          nextBinding = { ...nextBinding, loadout: inputs.loadout };
        }

        const bindingChanged = arenaChanged || bindingLoadoutChanged;
        const weaponChanged =
          bindingLoadoutChanged &&
          inputs.loadout !== undefined &&
          inputs.loadout.weapon !== get().binding.loadout.weapon;
        const platformChanged =
          bindingLoadoutChanged &&
          inputs.loadout !== undefined &&
          inputs.loadout.platform !== get().binding.loadout.platform;
        const modelChanged =
          bindingLoadoutChanged &&
          inputs.loadout !== undefined &&
          inputs.loadout.model !== get().binding.loadout.model;
        const bodyChanged = arenaChanged || platformChanged || modelChanged;
        set({
          paused,
          roamActive,
          flowInputLocked,
          ...(bindingChanged ? { binding: nextBinding } : {}),
          ...(bodyChanged ? { playerBody: buildBody(nextBinding, arena) } : {}),
        });

        if (arenaChanged || weaponChanged || platformChanged) {
          get().resetTransientState();
        }
        if (arenaChanged) {
          get().resetAmmo();
        } else if (weaponChanged) {
          const ammoUi = loadUnitAmmo(
            nextBinding.unitId,
            nextBinding.loadout.weapon,
            true,
          );
          set(ammoUi);
        }
        get().recompute();
      },

      syncControlledUnitId: (unitId) => {
        if (get().binding.unitId === unitId) return;
        const prevBinding = get().binding;
        saveActiveAmmo(prevBinding.unitId, prevBinding.loadout.weapon);
        const binding: VehicleBinding = {
          ...prevBinding,
          unitId,
          loadout: currentLoadout,
          maxHealth: COMBAT_CONFIG.PLAYER_MAX_HEALTH,
          position: [arena.playerSpawn[0], arena.playerSpawn[1]],
          heading: arena.playerHeading,
        };
        set({ binding, playerBody: buildBody(binding, arena) });
        get().resetTransientState();
        const ammoUi = loadUnitAmmo(binding.unitId, binding.loadout.weapon);
        set(ammoUi);
        get().recompute();
      },

      resetTransientState: () => {
        playerCommand.current.throttle = 0;
        playerCommand.current.steer = 0;
        playerCommand.current.desiredHeading = null;
        playerMotion.current.speed = 0;
        playerMotion.current.steer = 0;
        playerMotion.current.wheels = undefined;
        resetSpeedSenseState(speedSenseRef.current);
        aimRef.current = { ...AIM_START };
        aimTargetRef.current = null;
        playerAimController.current.setMode("auto");
        celebrationRef.current.reset();
        recoilRef.current = createRecoilState();
        aimAlignedRef.current = false;
        firingRef.current = false;
        reloadRemainingRef.current = 0;
        reloadTotalRef.current = 0;
        reloadMovedRef.current = 0;
        heatRef.current = 0;
        overheatedRef.current = false;
        set({
          aimMode: "auto",
          reloading: false,
          reloadRemaining: 0,
          heat: 0,
          overheated: false,
        });
      },

      resetAmmo: () => {
        vehicleAmmoByUnitId.clear();
        const { unitId, loadout } = get().binding;
        const ammoUi = loadUnitAmmo(unitId, loadout.weapon, true);
        set(ammoUi);
      },

      recompute,

      connect: () => {
        disconnect();
        const state = combatApi.getState();
        lastCombat = {
          controlledUnitId: state.controlledUnitId,
          health: state.health,
          partHealth: state.partHealth,
        };
        publishAmmoToCombat(get().binding.loadout.weapon);
        unsubscribeCombat = combatApi.subscribe((next) => {
          const controlledChanged =
            next.controlledUnitId !== lastCombat.controlledUnitId;
          const healthChanged = next.health !== lastCombat.health;
          const partHealthChanged = next.partHealth !== lastCombat.partHealth;
          lastCombat = {
            controlledUnitId: next.controlledUnitId,
            health: next.health,
            partHealth: next.partHealth,
          };
          if (controlledChanged) {
            get().syncControlledUnitId(next.controlledUnitId);
          } else if (healthChanged || partHealthChanged) {
            get().recompute();
          }
        });
        get().recompute();
        return disconnect;
      },

      dispose: disconnect,
    };
  });

  return store;
}
