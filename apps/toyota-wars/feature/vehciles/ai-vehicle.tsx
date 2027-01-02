// feature/vehciles/ai-vehicle.tsx
"use client";

import React, { useCallback, useEffect, useMemo, useRef } from "react";
import { fireRangeForOrder, resetAgentDecision } from "@toyota/agents";
import { useGameFrame } from "@/render-loop";
import * as THREE from "three";
import { AGENT_CONFIG, TANK_CONFIG } from "@/lib/agents/agent-runtime.config";
import { canObserveTarget } from "@/lib/agents/vision.sense";
import { visionProfileForWeapon } from "@/lib/agents/vision.config";
import {
  COMBAT_CONFIG,
  calculatePredictedIntercept,
  findBlockingObstacle,
  hasAssignedTarget,
  isCombatActive,
  readMuzzleTransform,
  solveWeaponAim,
  WEAPONS,
  type FireRequest,
  type WeaponId,
} from "@toyota/combat";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import { shortestAngleDiff, wrapAngle } from "@/lib/movement/movement.math";
import {
  IDLE_DRIVE,
  MovementOrders,
  type AvoidanceVehicle,
  type DriveCommand,
  type Obstacle,
  type TankLeader,
  type TankThreat,
} from "@/lib/movement/movement.types";
import { nearestThreatDistance } from "@/lib/movement/movement.resolver";
import {
  createDecisionMappingScratch,
  mapAgentDecisionInto,
} from "@/lib/agents/agent-decision";
import { useBattle } from "@/store/battle/battle-selectors";
import { useRegisterUnit } from "@/store/battle/battle-store-provider";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerBody } from "@/store/player/player-selectors";
import { useAITankRuntime } from "@/hooks/use-ai-tank-runtime";
import {
  resolveVehicleLoadout,
  VEHICLE_PLATFORMS,
} from "@/lib/vehicles/vehicle.config";
import type { GlbWheelMountLike } from "@/lib/vehicles/raycast-vehicle.body";
import {
  syncRaycastVehicleMotion,
  type VehicleMotion,
} from "@/lib/vehicles/vehicle.motion";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useSquadContext } from "@/store/squad/squad-selectors";
import {
  SQUAD_DIRECTIVE,
  type SquadOrderContext,
} from "@/lib/squad/squad.types";
import {
  computeAiShotSpread,
  computeSuppressionAimOffset,
  createAiFireCadenceState,
  FIRETEAM_TACTIC,
  getAiBurstProfile,
  recordAiBurstShot,
  stepAiFireCadence,
  velocityTrackingTauForRole,
  type PlayerEngagementCandidate,
  type SuppressionAimOffset,
} from "@toyota/ai";
import { useFx } from "@/store/fx/fx-selectors";
import type { VehiclePartHealth } from "@/store/vehicle/vehicle-store";
import type { VehicleSpawn } from "@/lib/map/map.types";
import { VehicleVisuals } from "./components/vehicle-visuals";
import { useAITankControl } from "./hooks/use-ai-tank-control";
import {
  createRecoilState,
  kickRecoil,
} from "@/feature/vehciles/hooks/use-wreck-visual";
import { ProceduralAudio } from "@/lib/audio/audio.procedural";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";

type AIVehicleProps = {
  unitId: string;
  slotIndex?: number;
  spawn: VehicleSpawn;
  targetPosition?: THREE.Vector3 | null;
  leader?: TankLeader | null;
  isSquadLeader?: boolean;
  health?: number;
  maxHealth?: number;
  partHealth?: VehiclePartHealth;
  destroyed?: boolean;
  dying?: boolean;
  controlled?: boolean;
  routed?: boolean;
  radius?: number;
  fireWhileMoving?: boolean;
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
  children?: React.ReactNode;
};

const NO_OFFSET: [number, number] = [0, 0];
const WORLD_UP = new THREE.Vector3(0, 1, 0);

type EncounterAimState = {
  active: boolean;
  remainingMissShots: number;
  shotsFired: number;
  lastPlayerTargetAt: number;
  side: number;
};

function hashUnitId(value: string): number {
  let hash = 0;
  for (let i = 0; i < value.length; i += 1) {
    hash = (hash * 31 + value.charCodeAt(i)) | 0;
  }
  return hash;
}

function updateEncounterAimState(
  state: EncounterAimState,
  unitId: string,
  targetingPlayer: boolean,
  now: number,
): void {
  if (!targetingPlayer) {
    if (
      state.active &&
      now - state.lastPlayerTargetAt >= TANK_CONFIG.combat.encounterResetMs
    ) {
      state.active = false;
      state.remainingMissShots = 0;
      state.shotsFired = 0;
    }
    return;
  }

  if (!state.active) {
    state.active = true;
    state.remainingMissShots = TANK_CONFIG.combat.encounterMissShots;
    state.shotsFired = 0;
    state.side = (hashUnitId(unitId) & 1) === 0 ? -1 : 1;
  }
  state.lastPlayerTargetAt = now;
}

function applyEncounterMiss(
  state: EncounterAimState,
  shotDistance: number,
  direction: THREE.Vector3,
  lateralAxis: THREE.Vector3,
  out: THREE.Vector3,
): THREE.Vector3 {
  const distance = Math.max(1, shotDistance);
  const shotIndex =
    TANK_CONFIG.combat.encounterMissShots - state.remainingMissShots;
  const lateral =
    Math.max(
      TANK_CONFIG.combat.encounterMissMinLateral,
      distance * TANK_CONFIG.combat.encounterMissLateralAngle,
    ) * state.side;
  const vertical =
    Math.max(
      TANK_CONFIG.combat.encounterMissMinVertical,
      distance * TANK_CONFIG.combat.encounterMissVerticalAngle,
    ) * (shotIndex % 2 === 0 ? 1 : -1);

  lateralAxis.crossVectors(direction, WORLD_UP);
  if (lateralAxis.lengthSq() < 1e-6) lateralAxis.set(1, 0, 0);
  else lateralAxis.normalize();

  return out
    .copy(direction)
    .addScaledVector(lateralAxis, lateral / distance)
    .addScaledVector(WORLD_UP, vertical / distance)
    .normalize();
}

// Neutral order used until the squad orchestrator publishes one for this unit.
const NO_SQUAD_ORDER: SquadOrderContext = {
  directive: SQUAD_DIRECTIVE.HOLD,
  fireteamTactic: FIRETEAM_TACTIC.HOLD_FORMATION,
  assignedRole: "support",
  formationType: "line",
  formationOffset: NO_OFFSET,
  subGroupLeaderId: null,
  useOrbitTactic: false,
  targetPosition: null,
  holdPosition: false,
  rallyPoint: { x: 0, y: 0 },
  isExplicitOrder: false,
  retreatingRatio: 0,
  retreatAllowed: false,
};

export function AIVehicle({
  unitId,
  slotIndex = 0,
  spawn,
  targetPosition = null,
  leader = null,
  isSquadLeader = false,
  health,
  maxHealth = COMBAT_CONFIG.MAX_HEALTH,
  partHealth,
  destroyed = false,
  dying = false,
  controlled = false,
  routed = false,
  radius = MOVEMENT_CONFIG.body.radius,
  fireWhileMoving = false,
  onShoot,
  children,
}: AIVehicleProps) {
  const {
    team,
    obstacles,
    targetPositionsRef,
    targetIdsRef,
    contactsRef,
    squadOrdersRef,
    retreatOnDamage,
  } = useSquadContext();
  const {
    position: initialPosition,
    rotationY: initialRotationY,
    initialSpeed = 0,
    palette,
    formationOffset = NO_OFFSET,
  } = spawn;
  const loadout = useMemo(
    () => resolveVehicleLoadout(spawn),
    [spawn.model, spawn.weapon, spawn.platform],
  );
  const weapon = WEAPONS[loadout.weapon];
  const vehicle = VEHICLE_PLATFORMS[loadout.platform];
  const visionProfile = useMemo(
    () => visionProfileForWeapon(loadout.weapon),
    [loadout.weapon],
  );
  const agentConfig = useMemo(
    () => ({
      ...AGENT_CONFIG,
      fireRange: visionProfile.effectiveFireRange,
      fightingDistance: Math.min(
        AGENT_CONFIG.fightingDistance,
        visionProfile.effectiveFireRange * 0.72,
      ),
    }),
    [visionProfile],
  );
  const burstProfile = useMemo(() => getAiBurstProfile(weapon.id), [weapon.id]);
  const visualRef = useRef<THREE.Group>(null);
  const muzzleRef = useRef<THREE.Object3D>(null);
  const recoilRef = useRef(createRecoilState());
  const nextBarrelRef = useRef(0);
  const muzzleWorld = useRef(new THREE.Vector3());
  const muzzleDirection = useRef(new THREE.Vector3());
  const encounterMissDirection = useRef(new THREE.Vector3());
  const encounterMissLateralAxis = useRef(new THREE.Vector3());
  const encounterAimRef = useRef<EncounterAimState>({
    active: false,
    remainingMissShots: 0,
    shotsFired: 0,
    lastPlayerTargetAt: 0,
    side: 1,
  });
  const aimAlignedRef = useRef(false);
  const aimTargetRef = useRef<THREE.Vector3 | null>(targetPosition);
  const externalTargetRef = useRef<THREE.Vector3 | null>(
    targetPosition ?? null,
  );
  const ballisticTargetRef = useRef<THREE.Vector3 | null>(
    targetPosition ?? null,
  );
  const lastKnownPositionRef = useRef(new THREE.Vector3());
  const hasLastKnownPositionRef = useRef(false);
  const trackedTargetIdRef = useRef<string | null>(null);
  const lineOfSightClearRef = useRef(true);
  const canObserveTargetRef = useRef(false);
  const blockingObstacleRef = useRef<Obstacle | null>(null);
  const muzzleReadyRef = useRef(false);
  const orderTarget = useRef(new THREE.Vector3());
  const designationTarget = useRef(new THREE.Vector3());
  const targetVelocity = useRef(new THREE.Vector3());
  const trackedVelocity = useRef(new THREE.Vector3());
  const aimPoint = useRef(new THREE.Vector3());
  const cameraForward = useRef(new THREE.Vector3());
  const toShooter = useRef(new THREE.Vector3());
  const telegraphDirection = useRef(new THREE.Vector3());
  const suppressionTarget = useRef(new THREE.Vector3());
  const suppressionZeroVelocity = useRef(new THREE.Vector3());
  const suppressionOffsetScratch = useRef<SuppressionAimOffset>({
    offsetX: 0,
    offsetY: 0,
    offsetZ: 0,
  });
  const tokenCandidateScratch = useRef<PlayerEngagementCandidate>({
    id: unitId,
    distance: 0,
    aggro: 0,
    health: 1,
    hasLineOfSight: false,
    isReloading: false,
    weaponDisabled: false,
    angleFromPlayer: 0,
  });
  const fireCadenceRef = useRef(createAiFireCadenceState(unitId));
  const timeVisibleToPlayerRef = useRef(0);
  const rubberBandBoostRef = useRef(1);
  const fx = useFx();
  const lastTargetHeadingRef = useRef<number | null>(null);
  const targetTurnRateRef = useRef(0);
  const motion = useRef<VehicleMotion>({ speed: 0, steer: 0 });
  const threatsScratch = useRef<TankThreat[]>([]);
  const singleFleeThreat = useRef<[TankThreat]>([
    { position: new THREE.Vector3() },
  ]);
  const effectiveSquadOrderRef = useRef<SquadOrderContext>({
    ...NO_SQUAD_ORDER,
  });
  const decisionScratch = useRef(createDecisionMappingScratch());
  const idleOrderRef = useRef<{ type: typeof MovementOrders.Idle }>({
    type: MovementOrders.Idle,
  });
  const holdWeaponRef = useRef<{ type: "hold" }>({ type: "hold" });
  const moveHomeOrderRef = useRef<
    Extract<
      ReturnType<typeof mapAgentDecisionInto>["movement"],
      { type: typeof MovementOrders.MoveTo }
    >
  >({
    type: MovementOrders.MoveTo,
    point: new THREE.Vector3(),
    speed: AGENT_CONFIG.patrolSpeed,
    stopDistance: AGENT_CONFIG.patrolArriveRadius,
    slowRadius: AGENT_CONFIG.followSlowRadius,
  });
  const fleeOrderRef = useRef<
    Extract<
      ReturnType<typeof mapAgentDecisionInto>["movement"],
      { type: typeof MovementOrders.Flee }
    >
  >({
    type: MovementOrders.Flee,
    threats: [],
    speed: MOVEMENT_CONFIG.throttle.flee,
  });
  const attackRingOrderRef = useRef<
    Extract<
      ReturnType<typeof mapAgentDecisionInto>["movement"],
      { type: typeof MovementOrders.MoveTo }
    >
  >({
    type: MovementOrders.MoveTo,
    point: new THREE.Vector3(),
    speed: 0.55,
    stopDistance: 6,
    slowRadius: 16,
  });
  const holdAnchorRef = useRef(new THREE.Vector3());
  const wasHoldingRef = useRef(false);
  const holdInitializedRef = useRef(false);
  const avoidanceVehiclesPoolRef = useRef<AvoidanceVehicle[]>([]);
  const avoidanceVehiclesRef = useRef<AvoidanceVehicle[]>([]);
  const steerFrameRef = useRef(0);
  const steerAccumDtRef = useRef(0);
  const lastOrderTypeRef = useRef<string | null>(null);
  const lastLeaderStoppedRef = useRef(true);
  const cachedCommandRef = useRef<DriveCommand>({
    throttle: 0,
    desiredHeading: null,
    steer: 0,
    targetSpeed: null,
    brake: false,
  });
  const smoothedCommandRef = useRef<DriveCommand>({
    throttle: 0,
    desiredHeading: null,
    steer: 0,
    targetSpeed: null,
    brake: false,
  });
  const ammo = useRef<number>(Number.POSITIVE_INFINITY);
  const { registry, wrecks, engagementDirector } = useBattle();
  const combatApi = useCombatStoreApi();
  const playerBody = usePlayerBody();
  const arena = useArenaRuntime();
  const playerStoreApi = usePlayerStoreApi();

  const runtime = useAITankRuntime({
    unitId,
    initialPosition,
    initialRotationY,
    initialSpeed,
    team,
    obstacles,
    loadout,
    weaponId: weapon.id,
    agentConfig,
    health,
    maxHealth,
    partHealth,
    retreatOnDamage,
    fireWhileMoving,
    onShoot,
  });
  const onChassisReady = useCallback(
    (
      mounts: readonly GlbWheelMountLike[],
      wheelRadius: number,
      scale: number,
    ) => {
      runtime.body.syncWheelGeometry(mounts, wheelRadius, scale);
    },
    [runtime.body],
  );
  const wasControlledRef = useRef(controlled);
  const controlledBodyRef = useRef({
    position: new THREE.Vector3(),
    heading: 0,
  });
  const { bodyGroupRef, registryPosition, bodyAdapter } = useAITankControl({
    unitId,
    team,
    destroyed,
    initialPosition,
    runtime,
    terrain: arena.terrain,
    wrecks,
  });

  useEffect(() => {
    if (controlled) {
      controlledBodyRef.current.position.copy(playerBody.position);
      controlledBodyRef.current.heading = playerBody.heading;
    } else if (wasControlledRef.current) {
      runtime.body.reset(
        controlledBodyRef.current.position.clone(),
        controlledBodyRef.current.heading,
      );
      runtime.body.halt();
      registryPosition.current.copy(runtime.body.position);
      if (bodyGroupRef.current) {
        bodyGroupRef.current.position.copy(runtime.body.position);
        bodyGroupRef.current.quaternion.copy(runtime.body.quaternion);
      }
      syncRaycastVehicleMotion(motion.current, runtime.body);
    }
    wasControlledRef.current = controlled;
  }, [bodyGroupRef, controlled, playerBody, registryPosition, runtime.body]);

  useEffect(() => {
    if (destroyed || dying || controlled) {
      engagementDirector.returnToken(unitId, "dead", performance.now());
    }
  }, [controlled, destroyed, dying, engagementDirector, unitId]);

  useEffect(() => {
    return () => {
      ProceduralAudio.stopVehicleLoop(unitId);
      engagementDirector.returnToken(unitId, "dead", performance.now());
    };
  }, [engagementDirector, unitId]);

  const initialY = arena.terrain.getVehicleHeight(
    initialPosition[0],
    initialPosition[1],
  );

  useRegisterUnit(
    {
      id: unitId,
      team,
      kind: "tank",
      radius,
      ai: true,
      loadout,
      body: bodyAdapter,
      nudge: bodyAdapter.nudge,
      applyImpulseXZ: bodyAdapter.applyImpulseXZ,
    },
    !destroyed && !controlled,
  );

  useGameFrame((state, delta) => {
    if (controlled) {
      controlledBodyRef.current.position.copy(playerBody.position);
      controlledBodyRef.current.heading = playerBody.heading;
      return;
    }
    if (destroyed) {
      ProceduralAudio.stopVehicleLoop(unitId);
      return;
    }
    const bodyGroup = bodyGroupRef.current;
    if (!bodyGroup) return;

    const squadOrder = squadOrdersRef?.current.get(unitId) ?? NO_SQUAD_ORDER;
    const designation = squadOrder.fireDesignation;
    const designationActive = Boolean(
      designation && designation.expiresAt > performance.now(),
    );
    let externalTarget: THREE.Vector3 | null = null;
    let usingObjectiveTarget = false;
    let usingSquadTarget = false;
    if (designation && designationActive) {
      const tracked = designation.targetId
        ? registry.get(designation.targetId)
        : undefined;
      if (tracked) {
        designationTarget.current.copy(tracked.position);
      } else {
        designationTarget.current.set(
          designation.point.x,
          arena.terrain.getHeight(designation.point.x, designation.point.z),
          designation.point.z,
        );
      }
      externalTarget = designationTarget.current;
    }
    if (!externalTarget) {
      const squadTarget = targetPositionsRef?.current?.get(unitId) ?? null;
      if (squadTarget) {
        externalTarget = squadTarget;
        usingSquadTarget = true;
      } else if (targetPosition) {
        externalTarget = targetPosition;
      } else if (
        squadOrder.directive === SQUAD_DIRECTIVE.ADVANCE &&
        squadOrder.targetPosition
      ) {
        const { x, y } = squadOrder.targetPosition;
        orderTarget.current.set(x, arena.terrain.getHeight(x, y), y);
        externalTarget = orderTarget.current;
        usingObjectiveTarget = true;
      }
    }

    let targetUnitId: string | null = null;
    if (designationActive && designation?.targetId) {
      targetUnitId = designation.targetId;
    } else if (usingSquadTarget) {
      targetUnitId = targetIdsRef?.current?.get(unitId) ?? null;
    }
    if (targetUnitId !== trackedTargetIdRef.current) {
      hasLastKnownPositionRef.current = false;
      trackedTargetIdRef.current = targetUnitId;
      trackedVelocity.current.set(0, 0, 0);
      lastTargetHeadingRef.current = null;
      targetTurnRateRef.current = 0;
    }
    const targetUnit = targetUnitId ? registry.get(targetUnitId) : undefined;
    const observationTarget =
      targetUnit?.position ??
      (designationActive
        ? designationTarget.current
        : usingObjectiveTarget
          ? null
          : externalTarget);
    const sightHeading =
      trackedTargetIdRef.current !== null && muzzleReadyRef.current
        ? Math.atan2(muzzleDirection.current.x, muzzleDirection.current.z)
        : runtime.body.heading;
    const canObserve =
      observationTarget !== null &&
      canObserveTarget({
        origin: runtime.body.position,
        heading: sightHeading,
        targetPosition: observationTarget,
        profile: visionProfile,
        obstacles,
      });
    canObserveTargetRef.current = canObserve;
    if (canObserve && targetUnit) externalTarget = targetUnit.position;

    const trackedTarget = usingObjectiveTarget ? null : externalTarget;
    if (!trackedTarget) hasLastKnownPositionRef.current = false;
    const weaponOrigin = muzzleReadyRef.current
      ? muzzleWorld.current
      : runtime.body.position;
    const blockingObstacle = trackedTarget
      ? findBlockingObstacle(weaponOrigin, trackedTarget, obstacles)
      : null;
    const lineOfSightClear = blockingObstacle === null;
    lineOfSightClearRef.current = lineOfSightClear;
    blockingObstacleRef.current = blockingObstacle;
    if (trackedTarget) {
      if (lineOfSightClear || !hasLastKnownPositionRef.current) {
        lastKnownPositionRef.current.copy(trackedTarget);
        hasLastKnownPositionRef.current = true;
      } else {
        externalTarget = lastKnownPositionRef.current;
      }
    }
    let effectiveSquadOrder: SquadOrderContext = squadOrder;
    if (!usingObjectiveTarget) {
      const targetOrder = effectiveSquadOrderRef.current;
      Object.assign(targetOrder, squadOrder);
      targetOrder.fireDesignation = designationActive ? designation : undefined;
      targetOrder.targetIsObjective = false;
      targetOrder.targetStopDistance = undefined;
      effectiveSquadOrder = targetOrder;
    }
    runtime.weaponExecutor.setRange(
      fireRangeForOrder(
        weapon,
        agentConfig,
        effectiveSquadOrder.attackOrder,
        effectiveSquadOrder.fireDesignation,
      ),
    );

    const { controlledUnitId } = combatApi.getState();
    const targetingPlayer =
      team === "enemy" && targetUnitId === controlledUnitId;
    const engagementRole = targetingPlayer
      ? engagementDirector.getRole(unitId)
      : null;
    updateEncounterAimState(
      encounterAimRef.current,
      unitId,
      targetingPlayer,
      performance.now(),
    );
    if (targetUnit) {
      targetVelocity.current.set(
        Math.sin(targetUnit.body.heading) * targetUnit.body.speed,
        0,
        Math.cos(targetUnit.body.heading) * targetUnit.body.speed,
      );
      const prevTargetHeading = lastTargetHeadingRef.current;
      if (prevTargetHeading !== null && delta > 1e-4) {
        let dh = targetUnit.body.heading - prevTargetHeading;
        while (dh > Math.PI) dh -= Math.PI * 2;
        while (dh < -Math.PI) dh += Math.PI * 2;
        targetTurnRateRef.current = Math.abs(dh) / delta;
      } else {
        targetTurnRateRef.current = 0;
      }
      lastTargetHeadingRef.current = targetUnit.body.heading;
      const trackingTau = velocityTrackingTauForRole(
        targetingPlayer,
        engagementRole,
      );
      const alpha =
        delta > 0 ? 1 - Math.exp(-delta / Math.max(0.05, trackingTau)) : 0;
      trackedVelocity.current.lerp(targetVelocity.current, alpha);
    } else {
      targetVelocity.current.set(0, 0, 0);
      trackedVelocity.current.set(0, 0, 0);
      lastTargetHeadingRef.current = null;
      targetTurnRateRef.current = 0;
    }
    const aimTarget = externalTarget
      ? calculatePredictedIntercept(
          weaponOrigin,
          externalTarget,
          trackedVelocity.current,
          weapon.projectile.speed,
          aimPoint.current,
          weapon.projectile.gravity,
          3,
        )
      : null;
    aimTargetRef.current = aimTarget;
    externalTargetRef.current = aimTarget;
    ballisticTargetRef.current = externalTarget;

    const targetDistance = externalTarget
      ? Math.hypot(
          runtime.body.position.x - externalTarget.x,
          runtime.body.position.z - externalTarget.z,
        )
      : Infinity;
    const hasCombatTarget = !usingObjectiveTarget && trackedTarget !== null;
    const scriptedMovement =
      usingObjectiveTarget || squadOrder.targetIsObjective === true;
    const combatActive =
      designationActive ||
      hasCombatTarget ||
      isCombatActive(COMBAT_CONFIG.COMBAT_ACTIVITY_WINDOW_MS);

    if (leader) {
      runtime.leaderTracker.current.update(
        leader.position,
        delta,
        leader.heading,
        leader.speed,
      );
      runtime.leaderState.current.position.copy(
        runtime.leaderTracker.current.anchorPosition,
      );
      runtime.leaderState.current.heading =
        runtime.leaderTracker.current.heading;
      runtime.leaderState.current.speed = runtime.leaderTracker.current.speed;
      runtime.leaderState.current.hasMoved =
        runtime.leaderTracker.current.hasMoved;
    }
    runtime.world.current.obstacles = obstacles;
    runtime.weaponExecutor.tick(delta);

    const knownContacts = contactsRef?.current;
    const threats = threatsScratch.current;
    threats.length = 0;
    if (knownContacts) {
      for (const contact of knownContacts.values()) {
        threats.push({ position: contact.position });
      }
    }

    if (runtime.retreatTimer.current > 0) {
      runtime.retreatTimer.current = Math.max(
        0,
        runtime.retreatTimer.current - delta,
      );
    }
    if (
      retreatOnDamage &&
      runtime.retreatTimer.current > 0 &&
      nearestThreatDistance(runtime.body.position, threats) >=
        TANK_CONFIG.combat.retreatSafeDistance
    ) {
      runtime.retreatTimer.current = 0;
    }
    runtime.retreatActive.current =
      retreatOnDamage && runtime.retreatTimer.current > 0;

    resetAgentDecision(runtime.agentDecision.current);
    runtime.tree.evaluate({
      unitId,
      position: runtime.body.position,
      heading: runtime.body.heading,
      speed: runtime.body.speed,
      delta,
      targetPosition: externalTarget,
      hasAssignedTarget: hasAssignedTarget(externalTarget),
      lastKnownPosition: hasLastKnownPositionRef.current
        ? lastKnownPositionRef.current
        : null,
      blockingObstacle: blockingObstacleRef.current,
      lineOfSightClear,
      weaponOrigin,
      obstacles,
      leader: leader ? runtime.leaderState.current : null,
      isSquadLeader,
      formationOffset,
      canFire: runtime.weaponExecutor.ready && ammo.current >= weapon.ammoCost,
      decision: runtime.agentDecision.current,
      formationState: runtime.formationState.current,
      home: runtime.home,
      threats,
      retreatActive: runtime.retreatActive.current,
      routed,
      canFireWhileMoving: fireWhileMoving,
      health: Math.min(
        1,
        Math.max(
          0,
          (health ?? COMBAT_CONFIG.MAX_HEALTH) / COMBAT_CONFIG.MAX_HEALTH,
        ),
      ),
      targetDistance,
      enemiesNearby: threats.length,
      alliesNearby: Math.max(0, registry.byTeam(team).length - 1),
      leaderDistance: leader
        ? runtime.body.position.distanceTo(leader.position)
        : Infinity,
      vehicle,
      weapon,
      bound: arena.bound,
      squadOrder: effectiveSquadOrder,
      damagedNeighborsCount: 0,
      retreatingNeighborsCount: 0,
      config: agentConfig,
      ports: runtime.agentPorts,
    });
    mapAgentDecisionInto(
      runtime.agentDecision.current,
      runtime.decision.current,
      decisionScratch.current,
    );

    const holdingStation =
      squadOrder.holdPosition === true &&
      squadOrder.attackOrder == null &&
      !scriptedMovement &&
      !runtime.retreatActive.current;
    if (holdingStation) {
      if (!wasHoldingRef.current) {
        if (!holdInitializedRef.current && squadOrder.isExplicitOrder !== true) {
          holdAnchorRef.current.copy(runtime.home);
        } else {
          holdAnchorRef.current.copy(runtime.body.position);
        }
        wasHoldingRef.current = true;
      }
      const holdDistance = runtime.body.position.distanceTo(
        holdAnchorRef.current,
      );
      if (holdDistance > 4) {
        moveHomeOrderRef.current.point = holdAnchorRef.current;
        moveHomeOrderRef.current.stopDistance = 4;
        moveHomeOrderRef.current.slowRadius = 12;
        runtime.decision.current.movement = moveHomeOrderRef.current;
      } else {
        runtime.decision.current.movement = idleOrderRef.current;
      }
    } else {
      wasHoldingRef.current = false;
      holdInitializedRef.current = true;
    }

    // Ally tactical Attack command: hold a 50–75m firing-range ring around the
    // assigned enemy, spaced into unique angular sectors per ally slotIndex so
    // vehicles never bunch into one lane or ram targets.
    const allyAttackRingActive =
      team === "ally" &&
      !dying &&
      !holdingStation &&
      !scriptedMovement &&
      !runtime.retreatActive.current &&
      squadOrder.directive !== SQUAD_DIRECTIVE.GENERAL_RETREAT &&
      hasCombatTarget &&
      externalTarget !== null &&
      (squadOrder.attackOrder != null ||
        squadOrder.directive === SQUAD_DIRECTIVE.ADVANCE);
    if (allyAttackRingActive && externalTarget) {
      if (targetDistance >= 50 && targetDistance <= 75 && lineOfSightClear) {
        runtime.decision.current.movement = idleOrderRef.current;
      } else {
        const refPos = leader ? leader.position : runtime.body.position;
        const baseAngle = Math.atan2(
          refPos.x - externalTarget.x,
          refPos.z - externalTarget.z,
        );
        const sectorOffset =
          slotIndex === 0
            ? 0
            : (slotIndex % 2 === 1 ? -1 : 1) *
              Math.ceil(slotIndex / 2) *
              0.58;
        const sectorAngle = baseAngle + sectorOffset;
        const ringRadius = 62;
        const maxCoord = Math.max(20, arena.bound - 16);
        const rx = THREE.MathUtils.clamp(
          externalTarget.x + Math.sin(sectorAngle) * ringRadius,
          -maxCoord,
          maxCoord,
        );
        const rz = THREE.MathUtils.clamp(
          externalTarget.z + Math.cos(sectorAngle) * ringRadius,
          -maxCoord,
          maxCoord,
        );
        attackRingOrderRef.current.point.set(rx, externalTarget.y, rz);
        runtime.decision.current.movement = attackRingOrderRef.current;
      }
    }

    if (!combatActive) {
      aimTargetRef.current = null;
      externalTargetRef.current = null;
      ballisticTargetRef.current = null;
      hasLastKnownPositionRef.current = false;
      canObserveTargetRef.current = false;
      const allowFormationFollow =
        team === "ally" && leader !== null && !holdingStation;
      if (!scriptedMovement && !allowFormationFollow) {
        runtime.decision.current.movement = idleOrderRef.current;
        runtime.decision.current.weapon = holdWeaponRef.current;
      } else if (!scriptedMovement) {
        runtime.decision.current.weapon = holdWeaponRef.current;
      }
    }

    if (dying) {
      let fleeThreats: readonly TankThreat[] = threats;
      if (fleeThreats.length === 0) {
        const foeTeam = team === "ally" ? "enemy" : "ally";
        let nearestDist = Infinity;
        let nearestPos: THREE.Vector3 | null = null;
        for (const enemy of registry.byTeam(foeTeam)) {
          const dist = runtime.body.position.distanceToSquared(enemy.position);
          if (dist < nearestDist) {
            nearestDist = dist;
            nearestPos = enemy.position;
          }
        }
        if (nearestPos) {
          singleFleeThreat.current[0].position = nearestPos;
          fleeThreats = singleFleeThreat.current;
        }
      }
      fleeOrderRef.current.threats = fleeThreats;
      runtime.decision.current.movement = fleeOrderRef.current;
      runtime.decision.current.weapon = holdWeaponRef.current;
    }

    // Staggered 15–20 Hz Context Steering tick (every 3rd frame, offset by
    // slotIndex) with zero-GC 2D vehicle/wreck avoidance and smooth per-frame
    // command interpolation.
    steerFrameRef.current += 1;
    steerAccumDtRef.current += delta;
    const movementOrder = runtime.decision.current.movement;
    const orderChanged = movementOrder.type !== lastOrderTypeRef.current;
    const leaderStoppedNow = leader
      ? Math.abs(runtime.leaderState.current.speed ?? 0) < 0.8
      : true;
    const leaderStopChanged = leaderStoppedNow !== lastLeaderStoppedRef.current;
    lastLeaderStoppedRef.current = leaderStoppedNow;
    const shouldEvaluateSteering =
      orderChanged ||
      leaderStopChanged ||
      steerFrameRef.current === 1 ||
      (steerFrameRef.current + slotIndex) % 3 === 0;

    if (shouldEvaluateSteering) {
      const pool = avoidanceVehiclesPoolRef.current;
      const out = avoidanceVehiclesRef.current;
      let count = 0;

      const allUnits = registry.all();
      for (let i = 0; i < allUnits.length; i += 1) {
        const other = allUnits[i];
        if (other.id === unitId) continue;
        let entry = pool[count];
        if (!entry) {
          entry = {
            x: 0,
            z: 0,
            vx: 0,
            vz: 0,
            radius: 2.4,
            isHostile: false,
          };
          pool[count] = entry;
        }
        entry.x = other.position.x;
        entry.z = other.position.z;
        const linVel = other.body.linearVelocity;
        if (linVel) {
          entry.vx = linVel.x;
          entry.vz = linVel.z;
        } else {
          entry.vx = Math.sin(other.body.heading) * other.body.speed;
          entry.vz = Math.cos(other.body.heading) * other.body.speed;
        }
        entry.radius = Math.max(2.2, other.radius);
        entry.isHostile = other.team !== team;
        count += 1;
      }

      const allWrecks = wrecks.getSnapshot();
      for (let i = 0; i < allWrecks.length; i += 1) {
        const wreck = allWrecks[i];
        let entry = pool[count];
        if (!entry) {
          entry = {
            x: 0,
            z: 0,
            vx: 0,
            vz: 0,
            radius: 2.6,
            isHostile: false,
          };
          pool[count] = entry;
        }
        entry.x = wreck.position.x;
        entry.z = wreck.position.z;
        entry.vx = 0;
        entry.vz = 0;
        entry.radius = 2.6;
        entry.isHostile = false;
        count += 1;
      }

      out.length = count;
      for (let i = 0; i < count; i += 1) {
        out[i] = pool[i];
      }
      runtime.world.current.vehicles = out;

      let resolved = runtime.resolver.resolve(
        movementOrder,
        runtime.body,
        runtime.world.current,
        steerAccumDtRef.current,
      );
      steerAccumDtRef.current = 0;
      lastOrderTypeRef.current = movementOrder.type;

      if (
        !combatActive &&
        !resolved.brake &&
        Math.abs(resolved.throttle) <= 0.01 &&
        (resolved.targetSpeed ?? 0) <= 0.01
      ) {
        resolved = IDLE_DRIVE;
      }
      cachedCommandRef.current.throttle = resolved.throttle;
      cachedCommandRef.current.desiredHeading = resolved.desiredHeading;
      cachedCommandRef.current.steer = resolved.steer;
      cachedCommandRef.current.targetSpeed = resolved.targetSpeed ?? null;
      cachedCommandRef.current.brake = resolved.brake === true;
    }

    const cached = cachedCommandRef.current;
    const smoothed = smoothedCommandRef.current;
    if (cached.brake) {
      smoothed.throttle = 0;
      smoothed.desiredHeading = null;
      smoothed.steer = 0;
      smoothed.targetSpeed = 0;
      smoothed.brake = true;
    } else if (
      cached.throttle === 0 &&
      cached.desiredHeading === null &&
      cached.steer === 0 &&
      (cached.targetSpeed ?? 0) === 0
    ) {
      smoothed.throttle = 0;
      smoothed.desiredHeading = null;
      smoothed.steer = 0;
      smoothed.targetSpeed = null;
      smoothed.brake = false;
    } else {
      smoothed.brake = false;
      smoothed.throttle = THREE.MathUtils.damp(
        smoothed.throttle,
        cached.throttle,
        12,
        delta,
      );
      smoothed.steer = THREE.MathUtils.damp(
        smoothed.steer,
        cached.steer,
        12,
        delta,
      );
      if (cached.targetSpeed !== null && cached.targetSpeed !== undefined) {
        const baseSpeed = smoothed.targetSpeed ?? runtime.body.speed;
        smoothed.targetSpeed = THREE.MathUtils.damp(
          baseSpeed,
          cached.targetSpeed,
          12,
          delta,
        );
      } else {
        smoothed.targetSpeed = null;
      }
      if (cached.desiredHeading !== null) {
        const baseHeading = smoothed.desiredHeading ?? runtime.body.heading;
        const diff = shortestAngleDiff(baseHeading, cached.desiredHeading);
        const alpha = 1 - Math.exp(-14 * delta);
        smoothed.desiredHeading = wrapAngle(baseHeading + diff * alpha);
      } else {
        smoothed.desiredHeading = null;
      }
    }
    const command = smoothed;

    // Subtle off-screen rubber-banding: +22% speed/accel when >180m & outside
    // player FOV, smoothly lerping back to 1.0x inside 130m or once visible.
    if (team === "enemy" && !dying) {
      const distToPlayer = Math.hypot(
        runtime.body.position.x - playerBody.position.x,
        runtime.body.position.z - playerBody.position.z,
      );
      state.camera.getWorldDirection(cameraForward.current);
      toShooter.current
        .subVectors(runtime.body.position, state.camera.position)
        .normalize();
      const offScreen = cameraForward.current.dot(toShooter.current) < 0.45;
      const targetBoost =
        offScreen && distToPlayer > 180
          ? 1.22
          : distToPlayer <= 130 || !offScreen
            ? 1.0
            : rubberBandBoostRef.current;
      rubberBandBoostRef.current = THREE.MathUtils.damp(
        rubberBandBoostRef.current,
        targetBoost,
        3.0,
        delta,
      );
      runtime.body.setMobilityBoost(rubberBandBoostRef.current);
    }

    runtime.body.step(command, delta);

    const position = runtime.body.position;
    registryPosition.current.copy(position);

    bodyGroup.position.copy(position);
    bodyGroup.quaternion.copy(runtime.body.quaternion);

    syncRaycastVehicleMotion(motion.current, runtime.body);
  }, "aiSim");

  useGameFrame((state, delta) => {
    if (destroyed || controlled) {
      ProceduralAudio.stopVehicleLoop(unitId);
      return;
    }
    const { paused } = playerStoreApi.getState();
    const speed = Math.abs(runtime.body.speed);
    if (paused || speed <= 0.4) {
      ProceduralAudio.stopVehicleLoop(unitId);
    } else {
      ProceduralAudio.startVehicleLoop(unitId);
      ProceduralAudio.setVehicleLoop(unitId, speed, {
        x: registryPosition.current.x,
        y: 0,
        z: registryPosition.current.z,
      });
    }

    const weaponOrder = runtime.weaponExecutor.resolveOrder(
      runtime.decision.current.weapon,
      runtime.body,
      {
        targetPosition: externalTargetRef.current,
        canFireWhileMoving: fireWhileMoving,
      },
    );
    const retreating =
      runtime.retreatActive.current ||
      runtime.decision.current.movement.type === "flee";
    const outOfRange =
      weaponOrder.type === "fireAt" &&
      runtime.body.position.distanceTo(weaponOrder.point) >
        runtime.weaponExecutor.getRange();

    const muzzleReady = readMuzzleTransform(
      muzzleRef.current,
      muzzleWorld.current,
      muzzleDirection.current,
    );
    muzzleReadyRef.current = muzzleReady;
    const target = externalTargetRef.current;
    const blocker =
      target !== null && muzzleReady
        ? findBlockingObstacle(muzzleWorld.current, target, obstacles)
        : null;
    const targetBlocked = blocker !== null;
    blockingObstacleRef.current = blocker;
    lineOfSightClearRef.current = !targetBlocked;

    const currentTargetId = trackedTargetIdRef.current;
    const nowMs = performance.now();
    const {
      controlledUnitId,
      health: combatHealth,
      getPlayerAggro,
    } = combatApi.getState();
    const targetingPlayer =
      team === "enemy" && currentTargetId === controlledUnitId;
    const hasLosToTarget = canObserveTargetRef.current && !targetBlocked;
    const isReloading = fireCadenceRef.current.phase === "pausing";

    let engagementRole = null as ReturnType<typeof engagementDirector.getRole>;
    if (targetingPlayer) {
      engagementDirector.reportUnitStatus(
        unitId,
        {
          reloading: isReloading,
          weaponDisabled: runtime.damageEffects.weaponDisabled,
          hasLineOfSight: hasLosToTarget,
        },
        nowMs,
      );

      const candidate = tokenCandidateScratch.current;
      const dx = runtime.body.position.x - playerBody.position.x;
      const dz = runtime.body.position.z - playerBody.position.z;
      candidate.id = unitId;
      candidate.distance = Math.hypot(dx, dz);
      candidate.aggro = getPlayerAggro(unitId);
      candidate.health = Math.min(
        1,
        Math.max(0, (health ?? maxHealth) / Math.max(1, maxHealth)),
      );
      candidate.hasLineOfSight = hasLosToTarget;
      candidate.isReloading = isReloading;
      candidate.weaponDisabled = runtime.damageEffects.weaponDisabled;
      candidate.angleFromPlayer = Math.atan2(dx, dz);

      const tokenGrant = engagementDirector.requestToken(candidate, nowMs);
      engagementRole = tokenGrant?.type ?? null;
    }

    // Enemy Type 63 attacks against the player are orchestrated via
    // EnemyArtilleryBarrage (anti-camp salvos with ground warning circles),
    // preventing unwarned direct rocket snipes while the player is on the move.
    const deferToArtilleryBarrage =
      team === "enemy" && loadout.weapon === "type63" && targetingPlayer;

    const hasAttackToken = !targetingPlayer || engagementRole !== null;
    const hasShotWindow =
      !paused &&
      !dying &&
      !deferToArtilleryBarrage &&
      hasAttackToken &&
      weaponOrder.type === "fireAt" &&
      hasLosToTarget &&
      !runtime.damageEffects.weaponDisabled &&
      ammo.current >= weapon.ammoCost &&
      !outOfRange &&
      muzzleReady;

    // Lateral target speed perpendicular to line-of-fire rewards evasive driving.
    let targetLateralSpeed = 0;
    const ballisticTarget = ballisticTargetRef.current;
    if (ballisticTarget) {
      const lx = ballisticTarget.x - muzzleWorld.current.x;
      const lz = ballisticTarget.z - muzzleWorld.current.z;
      const lLen = Math.hypot(lx, lz);
      if (lLen > 1e-3) {
        const perpX = -lz / lLen;
        const perpZ = lx / lLen;
        targetLateralSpeed = Math.abs(
          targetVelocity.current.x * perpX + targetVelocity.current.z * perpZ,
        );
      }
    }
    const evasiveBreak =
      targetLateralSpeed > 9 || targetTurnRateRef.current > 1.2;

    let isOffScreen = false;
    if (targetingPlayer) {
      state.camera.getWorldDirection(cameraForward.current);
      toShooter.current
        .subVectors(muzzleWorld.current, state.camera.position)
        .normalize();
      isOffScreen = cameraForward.current.dot(toShooter.current) < 0.45;
      if (!isOffScreen && hasLosToTarget) {
        timeVisibleToPlayerRef.current += delta;
      }
    }

    const cadenceAllowsFire = stepAiFireCadence(
      fireCadenceRef.current,
      burstProfile,
      delta,
      hasShotWindow,
      currentTargetId,
      evasiveBreak,
      engagementRole,
    );

    // Emit short audio/visual telegraph when the Primary token holder begins windup.
    if (
      targetingPlayer &&
      engagementRole === "primary" &&
      fireCadenceRef.current.telegraphJustStarted
    ) {
      const aimPointWorld =
        ballisticTarget ??
        (weaponOrder.type === "fireAt" ? weaponOrder.point : null);
      if (aimPointWorld) {
        telegraphDirection.current
          .subVectors(aimPointWorld, muzzleWorld.current)
          .normalize();
      } else {
        telegraphDirection.current.copy(muzzleDirection.current);
      }
      fx.emit("telegraph", {
        unitId,
        origin: muzzleWorld.current.clone(),
        direction: telegraphDirection.current.clone(),
        duration: burstProfile.telegraphSec,
      });
    }

    runtime.bloom.current.update(
      delta,
      weaponOrder.type === "fireAt" && cadenceAllowsFire,
    );

    if (
      !hasShotWindow ||
      !cadenceAllowsFire ||
      (!retreating && !aimAlignedRef.current)
    ) {
      return;
    }

    const fireHeading = runtime.weaponExecutor.execute(
      weaponOrder,
      runtime.body,
    );
    if (fireHeading === null) return;

    ammo.current = Math.max(0, ammo.current - weapon.ammoCost);
    runtime.bloom.current.registerShot();
    const muzzleCount = weapon.muzzles?.length ?? 1;
    const barrel = nextBarrelRef.current % muzzleCount;
    nextBarrelRef.current = (barrel + 1) % muzzleCount;
    kickRecoil(recoilRef, weapon.recoil, barrel);

    const shotDistance = Math.max(
      1,
      muzzleWorld.current.distanceTo(weaponOrder.point),
    );

    const playerMax = playerStoreApi.getState().playerMaxHealth;
    const targetHealthFraction =
      targetingPlayer && playerMax > 0
        ? (combatHealth[controlledUnitId] ?? playerMax) / playerMax
        : 1;

    const bloomSpread = runtime.bloom.current.getSpreadAngle(0, 0);
    const spread = computeAiShotSpread({
      distance: shotDistance,
      weaponBaseSpread: weapon.spread,
      bloomSpread,
      attackerSpeed: runtime.body.speed,
      targetLateralSpeed,
      targetingPlayer,
      role: engagementRole,
      exposureSeconds: fireCadenceRef.current.exposureSeconds,
      timeVisibleToPlayer: timeVisibleToPlayerRef.current,
      isOffScreen,
      targetHealthFraction,
      retreating,
      retreatSpreadMultiplier: TANK_CONFIG.combat.retreatSpreadMultiplier,
    });

    const isSuppressionShot =
      targetingPlayer && engagementRole === "suppression";
    let solution = null as ReturnType<typeof solveWeaponAim>;
    if (ballisticTarget) {
      if (isSuppressionShot) {
        const offset = computeSuppressionAimOffset(
          {
            shooterX: muzzleWorld.current.x,
            shooterZ: muzzleWorld.current.z,
            targetX: ballisticTarget.x,
            targetZ: ballisticTarget.z,
            targetVelX: targetVelocity.current.x,
            targetVelZ: targetVelocity.current.z,
            distance: shotDistance,
            burstShotIndex: fireCadenceRef.current.burstShotsFired,
            sideSign: encounterAimRef.current.side,
          },
          suppressionOffsetScratch.current,
        );
        suppressionTarget.current.set(
          ballisticTarget.x + offset.offsetX,
          ballisticTarget.y + offset.offsetY,
          ballisticTarget.z + offset.offsetZ,
        );
        solution = solveWeaponAim(
          weapon.id,
          muzzleWorld.current,
          suppressionTarget.current,
          suppressionZeroVelocity.current,
        );
      } else {
        solution = solveWeaponAim(
          weapon.id,
          muzzleWorld.current,
          ballisticTarget,
          trackedVelocity.current,
        );
      }
    }

    const baseDirection = solution?.launchDir ?? muzzleDirection.current;
    const encounter = encounterAimRef.current;
    // Primary bursts are already telegraphed; non-primary openers still apply opening warning misses.
    const applyMiss =
      team === "enemy" &&
      engagementRole !== "primary" &&
      !isSuppressionShot &&
      encounter.active &&
      encounter.remainingMissShots > 0;
    const shotDirection = applyMiss
      ? applyEncounterMiss(
          encounter,
          shotDistance,
          baseDirection,
          encounterMissLateralAxis.current,
          encounterMissDirection.current,
        )
      : baseDirection;
    const shotHeading = solution
      ? Math.atan2(shotDirection.x, shotDirection.z)
      : fireHeading;
    onShoot?.(
      muzzleWorld.current.clone(),
      shotHeading,
      Math.asin(THREE.MathUtils.clamp(shotDirection.y, -1, 1)),
      spread,
      weapon.id,
      { position: muzzleWorld.current, direction: shotDirection },
      barrel,
      targetingPlayer ? (engagementRole ?? undefined) : undefined,
    );
    const pauseScale =
      targetingPlayer && engagementRole === "suppression"
        ? 1.25
        : targetingPlayer && engagementRole === "flank"
          ? 1.15
          : targetingPlayer && engagementRole === null
            ? 1.5
            : 1.0;
    const burstEnded = recordAiBurstShot(
      fireCadenceRef.current,
      burstProfile,
      pauseScale,
    );
    if (burstEnded && targetingPlayer && engagementRole === "primary") {
      // Immediately hand back the Primary Attack Token on reload/burst completion.
      engagementDirector.reportUnitStatus(unitId, { reloading: true }, nowMs);
      engagementDirector.returnToken(unitId, "reloading", nowMs);
    }
    if (applyMiss) {
      encounter.remainingMissShots -= 1;
      encounter.shotsFired += 1;
    }
  }, "weapons");

  if (controlled) return null;

  const wreckPosition: [number, number, number] = [
    runtime.body.position.x,
    arena.terrain.getVehicleHeight(
      runtime.body.position.x,
      runtime.body.position.z,
    ),
    runtime.body.position.z,
  ];

  return (
    <VehicleVisuals
      unitId={unitId}
      team={team}
      palette={palette}
      model={loadout.model}
      platform={loadout.platform}
      weapon={weapon}
      initialPosition={initialPosition}
      initialY={initialY}
      initialRotationY={initialRotationY}
      wreckPosition={wreckPosition}
      wreckRotationY={runtime.body.heading}
      health={health ?? maxHealth}
      maxHealth={maxHealth}
      partHealth={partHealth}
      destroyed={destroyed}
      bodyGroupRef={bodyGroupRef}
      visualRef={visualRef}
      muzzleRef={muzzleRef}
      recoilRef={recoilRef}
      aimTargetRef={aimTargetRef}
      aimAlignedRef={aimAlignedRef}
      motionRef={motion}
      onChassisReady={onChassisReady}
    >
      {children}
    </VehicleVisuals>
  );
}
