import * as THREE from "three";
import {
  COMBAT_CONFIG,
  WEAPONS,
  type HealthMap,
  type PotentialTarget,
  type Team,
} from "@toyota/combat";
import type { UnitRegistry } from "./squad.registry";
import type { TargetAllocationOptions } from "./squad.targets";
import type {
  AllyAttackOrder,
  SquadDirective,
  SquadMemberTelemetry,
  SquadOrderContext,
} from "./squad.types";
import { SquadManager } from "./squad.core";
import {
  FIRETEAM_TACTIC,
  MESO_CONFIG,
  MesoEvaluator,
  type MemberAssignment,
} from "@toyota/ai";
import {
  DEFAULT_VEHICLE_LOADOUT,
  VEHICLE_PLATFORMS,
} from "../vehicles/vehicle.config";
import type { VehicleLoadout } from "../vehicles/vehicle.types";
import type { Vec2 } from "@toyota/missions";
import type { AgentIntentId } from "@toyota/agents";
import { perfMetrics } from "@/feature/debug/perf-metrics";

export interface SquadTickState {
  directive: SquadDirective;
  isExplicitOrder: boolean;
  rallyPoint: THREE.Vector3;
  objectiveTarget?: Vec2 | null;
  targetStopDistance?: number;
  targetIsObjective?: boolean;
  holdPosition?: boolean;
  forcedIntent?: AgentIntentId;
  attackOrder?: AllyAttackOrder | null;
  priorityTargetId?: string;
  priorityMemberIds?: ReadonlySet<string>;
  excludedTargetIdForNonPriority?: string;
  retreatAllowed: boolean;
  effectiveStrengthRatio?: number;
  pressPosture?: boolean;
  splitAllowed?: boolean;
  referencePoint?: Vec2 | null;
}

type AllocateTargetsFn = (
  members: { id: string; position: THREE.Vector3 }[],
  targets: PotentialTarget[],
  health: HealthMap,
  options?: TargetAllocationOptions,
) => Record<string, string | undefined>;

export class SquadOrchestrator {
  private readonly tacticalManager = new SquadManager();
  private readonly mesoEvaluator = new MesoEvaluator();
  private readonly retreatingUnits = new Set<string>();
  private previousAssignments: MemberAssignment[] = [];
  private previousTactic: string | undefined;
  private readonly membersScratch: { id: string; position: THREE.Vector3 }[] = [];
  private readonly targetsScratch: PotentialTarget[] = [];
  private readonly telemetryScratch: SquadMemberTelemetry[] = [];
  private readonly enemies2DScratch: Point2D[] = [];
  private readonly referencePointScratch: Point2D = { x: 0, z: 0 };

  constructor(
    private readonly registry: UnitRegistry,
    private readonly team: Team,
    private readonly allocateTargets: AllocateTargetsFn,
  ) {}

  public reportUnitRetreating(unitId: string, isRetreating: boolean): void {
    if (isRetreating) this.retreatingUnits.add(unitId);
    else this.retreatingUnits.delete(unitId);
  }

  public clearSplitMemory(): void {
    this.previousAssignments = [];
    this.previousTactic = undefined;
  }

  public update(
    enemyTargets: readonly PotentialTarget[],
    healthMap: HealthMap,
    loadouts: Readonly<Record<string, VehicleLoadout>>,
    targetPositions: Map<string, THREE.Vector3>,
    targetIds: Map<string, string>,
    squadOrders: Map<string, SquadOrderContext>,
    state: SquadTickState,
  ): void {
    const aiUnits = this.registry.aiByTeam(this.team);
    if (aiUnits.length === 0) {
      targetPositions.clear();
      targetIds.clear();
      squadOrders.clear();
      return;
    }

    const profiled = perfMetrics.isEnabled();
    const allocStart = profiled ? performance.now() : 0;
    const primaryTargetPos = this.allocate(
      aiUnits,
      enemyTargets,
      healthMap,
      state,
      targetPositions,
      targetIds,
    );
    if (profiled) {
      perfMetrics.recordPhase(
        "squad.targetAllocation",
        performance.now() - allocStart,
      );
    }
    const telemetry = this.buildTelemetry(aiUnits, healthMap, loadouts);
    const mesoResult = this.evaluateMeso(
      telemetry,
      aiUnits,
      enemyTargets,
      state.directive,
      state.effectiveStrengthRatio,
      state,
    );

    const pressPosture =
      state.pressPosture === true ||
      mesoResult.fireteamTactic === FIRETEAM_TACTIC.PRESS;

    const orders = this.tacticalManager.evaluateSquad({
      members: telemetry,
      currentDirective: mesoResult.adaptedDirective,
      fireteamTactic: mesoResult.fireteamTactic,
      targetPosition: state.objectiveTarget
        ? { x: state.objectiveTarget.x, y: state.objectiveTarget.z }
        : primaryTargetPos
          ? { x: primaryTargetPos.x, y: primaryTargetPos.z }
          : null,
      targetStopDistance: state.objectiveTarget
        ? state.targetStopDistance
        : undefined,
      targetIsObjective: state.objectiveTarget
        ? (state.targetIsObjective ?? true)
        : false,
      holdPosition: state.holdPosition,
      rallyPoint: { x: state.rallyPoint.x, y: state.rallyPoint.z },
      isExplicitOrder: state.isExplicitOrder,
      forcedIntent: state.forcedIntent,
      attackOrder: state.attackOrder,
      retreatAllowed: state.retreatAllowed,
      pressPosture,
    });

    squadOrders.clear();
    for (const [id, order] of orders) squadOrders.set(id, order);

    if (
      mesoResult.fireteamTactic === FIRETEAM_TACTIC.SPLIT_FIRE &&
      mesoResult.assignments
    ) {
      this.previousAssignments = mesoResult.assignments;
      this.previousTactic = mesoResult.fireteamTactic;
    } else if (!state.splitAllowed || pressPosture) {
      this.clearSplitMemory();
    } else {
      this.previousTactic = mesoResult.fireteamTactic;
    }
  }

  private allocate(
    aiUnits: ReturnType<UnitRegistry["aiByTeam"]>,
    enemyTargets: readonly PotentialTarget[],
    healthMap: HealthMap,
    state: SquadTickState,
    targetPositions: Map<string, THREE.Vector3>,
    targetIds: Map<string, string>,
  ): THREE.Vector3 | null {
    const members = this.membersScratch;
    members.length = 0;
    for (let i = 0; i < aiUnits.length; i += 1) {
      const u = aiUnits[i];
      members.push({ id: u.id, position: u.position });
    }
    const targetsCopy = this.targetsScratch;
    targetsCopy.length = 0;
    for (let i = 0; i < enemyTargets.length; i += 1) {
      targetsCopy.push(enemyTargets[i]);
    }
    const allocations = this.allocateTargets(
      members,
      targetsCopy,
      healthMap,
      {
        priorityTargetId: state.priorityTargetId,
        priorityMemberIds: state.priorityMemberIds,
        excludedTargetIdForNonPriority: state.excludedTargetIdForNonPriority,
      },
    );

    targetPositions.clear();
    targetIds.clear();

    let primary: THREE.Vector3 | null = null;
    for (let i = 0; i < aiUnits.length; i += 1) {
      const unit = aiUnits[i];
      const targetId = allocations[unit.id];
      if (!targetId) continue;
      let target: PotentialTarget | undefined;
      for (let j = 0; j < enemyTargets.length; j += 1) {
        if (enemyTargets[j].id === targetId) {
          target = enemyTargets[j];
          break;
        }
      }
      if (target) {
        targetPositions.set(unit.id, target.position);
        targetIds.set(unit.id, target.id);
        if (!primary) primary = target.position;
      }
    }
    return primary;
  }

  private buildTelemetry(
    aiUnits: ReturnType<UnitRegistry["aiByTeam"]>,
    healthMap: HealthMap,
    loadouts: Readonly<Record<string, VehicleLoadout>>,
  ): SquadMemberTelemetry[] {
    const telemetry = this.telemetryScratch;
    telemetry.length = 0;
    for (let i = 0; i < aiUnits.length; i += 1) {
      const unit = aiUnits[i];
      const raw = healthMap[unit.id] ?? COMBAT_CONFIG.MAX_HEALTH;
      const loadout = loadouts[unit.id] ?? DEFAULT_VEHICLE_LOADOUT;
      const weapon = WEAPONS[loadout.weapon];
      const platform = VEHICLE_PLATFORMS[loadout.platform];
      telemetry.push({
        id: unit.id,
        health: Math.max(0, raw / COMBAT_CONFIG.MAX_HEALTH),
        vehicle: platform,
        weapon,
        isRetreating: this.retreatingUnits.has(unit.id),
        position: { x: unit.position.x, y: unit.position.z },
        canManeuver: loadout.weapon !== "type63",
        fireRange: weapon.engagementRange,
        maneuverAptitude: Math.min(1, (platform.mobility ?? 0.5) + 0.2),
      });
    }
    return telemetry;
  }

  public getLastSplitAssignments(): MemberAssignment[] {
    return this.previousAssignments;
  }

  private evaluateMeso(
    telemetry: SquadMemberTelemetry[],
    aiUnits: ReturnType<UnitRegistry["aiByTeam"]>,
    enemyTargets: readonly PotentialTarget[],
    directive: SquadDirective,
    effectiveStrengthRatio?: number,
    state?: SquadTickState,
  ) {
    const avgHealth =
      telemetry.reduce((s, m) => s + m.health, 0) /
      Math.max(1, telemetry.length);

    let closestEnemyDist = Infinity;
    let localEnemiesCount = 0;
    for (const t of enemyTargets) {
      let nearby = false;
      for (const u of aiUnits) {
        const d = u.position.distanceTo(t.position);
        if (d < closestEnemyDist) closestEnemyDist = d;
        if (d <= MESO_CONFIG.localAwarenessRadius) nearby = true;
      }
      if (nearby) localEnemiesCount += 1;
    }

    let enemies: Point2D[] | undefined;
    if (state?.splitAllowed && enemyTargets.length > 0) {
      enemies = this.enemies2DScratch;
      enemies.length = 0;
      for (let i = 0; i < enemyTargets.length; i += 1) {
        const pos = enemyTargets[i].position;
        enemies.push({ x: pos.x, y: pos.z });
      }
    }
    let referencePoint: Point2D | undefined;
    if (state?.splitAllowed && state.referencePoint) {
      this.referencePointScratch.x = state.referencePoint.x;
      this.referencePointScratch.y = state.referencePoint.z;
      referencePoint = this.referencePointScratch;
    }
    return this.mesoEvaluator.evaluateTacticalAdaptation({
      fireteamId: `${this.team}-main-fireteam`,
      macroDirective: directive,
      members: telemetry,
      avgHealth,
      localAlliesCount: telemetry.length,
      localEnemiesCount,
      closestEnemyDistance: closestEnemyDist,
      effectiveStrengthRatio,
      splitAllowed: state?.splitAllowed === true,
      enemies,
      referencePoint,
      now: state?.splitAllowed ? performance.now() : undefined,
      previousAssignments:
        state?.splitAllowed && this.previousAssignments.length > 0
          ? this.previousAssignments
          : undefined,
    });
  }
}
