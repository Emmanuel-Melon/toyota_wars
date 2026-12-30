// feature/vehciles/use-ai-tank-runtime.ts
import { useEffect, useMemo, useRef, useState } from "react";
import {
  buildUtilityAgentTree,
  createAgentDecision,
  type AgentConfig,
  type AgentFormationState,
} from "@toyota/agents";
import * as THREE from "three";
import {
  AutoAimingStrategy,
  DefaultWeaponExecutor,
  WEAPONS,
  Weapon,
  WeaponBloomSystem,
  getVehicleDamageEffects,
  type FireRequest,
  type Team,
  type VehicleDamageEffects,
  type WeaponId,
} from "@toyota/combat";
import {
  AGENT_UTILITY_DEBUG,
  TANK_CONFIG,
} from "@/lib/agents/agent-runtime.config";
import type {
  Obstacle,
  TankLeader,
  TankThreat,
} from "@/lib/movement/movement.types";
import { createTankBody } from "@/lib/movement/movement.body";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import {
  DefaultOrderResolver,
  nearestThreatDistance,
} from "@/lib/movement/movement.resolver";
import {
  createDecision,
  resetDecision,
  type WorldMovement,
} from "@/lib/movement/movement.types";
import { agentPorts } from "@/lib/agents/agent-ports";
import { LeaderTracker } from "@/lib/movement/movement.leader";
import type { VehiclePartHealth } from "@/store/vehicle/vehicle-store";
import { useArenaRuntime } from "@/store/arena/arena-selectors";

type UseAITankRuntimeParams = {
  unitId: string;
  initialPosition: [number, number];
  initialRotationY?: number;
  initialSpeed?: number;
  team: Team;
  obstacles: readonly Obstacle[];
  weaponId: WeaponId;
  agentConfig: AgentConfig;
  health?: number;
  maxHealth: number;
  partHealth?: VehiclePartHealth;
  retreatOnDamage: boolean;
  fireWhileMoving: boolean;
  onShoot?: (
    position: THREE.Vector3,
    heading: number,
    pitch: number,
    spread: number,
    weapon: WeaponId,
    worldMuzzle?: FireRequest["worldMuzzle"],
    barrel?: number,
    fireRole?: FireRequest["fireRole"],
  ) => void;
};

export function useAITankRuntime({
  unitId,
  initialPosition,
  initialRotationY,
  initialSpeed = 0,
  team,
  obstacles,
  weaponId,
  agentConfig,
  health,
  maxHealth,
  partHealth,
  retreatOnDamage,
  fireWhileMoving,
  onShoot,
}: UseAITankRuntimeParams) {
  const groupRef = useRef<THREE.Group>(null);
  const arena = useArenaRuntime();

  const world = useRef<WorldMovement & { terrain: typeof arena.terrain }>({
    terrain: arena.terrain,
    bound: arena.bound,
    obstacles,
  });

  const [body] = useState(() =>
    createTankBody(
      new THREE.Vector3(initialPosition[0], 0, initialPosition[1]),
      initialRotationY ?? 0,
      world.current,
      undefined,
      initialSpeed,
    ),
  );

  const damageEffects: VehicleDamageEffects = useMemo(
    () => getVehicleDamageEffects(partHealth, maxHealth),
    [partHealth, maxHealth],
  );

  useEffect(() => {
    body.setDamageModifiers({
      maxSpeedFactor: damageEffects.maxSpeedFactor,
      accelerationFactor: damageEffects.accelerationFactor,
      turnRateFactor: damageEffects.turnRateFactor,
      tractionFactor: damageEffects.tractionFactor,
    });
  }, [body, damageEffects]);

  const resolver = useMemo(() => new DefaultOrderResolver(), []);
  const weaponConfig = WEAPONS[weaponId];
  const weapon = useMemo(
    () => new Weapon(weaponConfig.cooldown),
    [weaponConfig],
  );
  const bloom = useRef(new WeaponBloomSystem());
  const weaponExecutor = useMemo(
    () =>
      new DefaultWeaponExecutor(
        weapon,
        {
          range: weaponConfig.engagementRange,
          alignmentToleranceRad: agentConfig.defaultMaxAngleOffsetRad,
        },
        new AutoAimingStrategy(),
      ),
    [weapon, weaponConfig, agentConfig],
  );

  const previousHealth = useRef(health);
  const retreatTimer = useRef(0);
  const retreatActive = useRef(false);
  const decision = useRef(createDecision());
  const agentDecision = useRef(createAgentDecision());
  const [home] = useState(
    () => new THREE.Vector3(initialPosition[0], 0, initialPosition[1]),
  );

  const leaderState = useRef<TankLeader & { position: THREE.Vector3 }>({
    position: new THREE.Vector3(),
    heading: MOVEMENT_CONFIG.follow.fallbackLeaderHeading,
  });
  const leaderTracker = useRef(
    new LeaderTracker(MOVEMENT_CONFIG.follow.fallbackLeaderHeading),
  );
  const formationState = useRef<AgentFormationState>({ standby: false });

  // One utility tree per tank: its selector memory and stateful children
  // (patrol goal, flank orbit) must not be shared between vehicles.
  const tree = useMemo(
    () =>
      buildUtilityAgentTree(
        agentConfig,
        AGENT_UTILITY_DEBUG
          ? {
              now: () => performance.now(),
              table: (rows) => console.table(rows),
              debug: (message) => console.debug(message),
            }
          : undefined,
        unitId,
      ),
    [unitId, agentConfig],
  );

  useEffect(() => {
    if (health === undefined) return;
    if (
      previousHealth.current !== undefined &&
      health < previousHealth.current &&
      health / maxHealth <= TANK_CONFIG.combat.lowHealthRetreatFraction
    ) {
      retreatTimer.current = TANK_CONFIG.combat.retreatMaxDuration;
    }
    previousHealth.current = health;
  }, [health]);

  return {
    groupRef,
    body,
    damageEffects,
    resolver,
    weaponExecutor,
    bloom,
    decision,
    agentDecision,
    agentPorts,
    tree,
    world,
    home,
    leaderState,
    leaderTracker,
    formationState,
    retreatTimer,
    retreatActive,
    previousHealth,
  };
}
