// apps/toyota-wars/feature/vehciles/hooks/use-squad-orchestration.ts
import { useMemo, useRef } from "react";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useBattle } from "@/store/battle/battle-selectors";
import {
  opposingTeam,
  type HealthMap,
  type PotentialTarget,
  type Team,
} from "@toyota/combat";
import type { Obstacle } from "@/lib/movement/movement.types";
import type { SquadDirectiveView, Vec2 } from "@toyota/missions";
import { SQUAD_CONFIG } from "@/lib/squad/squad.config";
import { adaptDirectiveView } from "@/lib/squad/squad.directive-adapter";
import {
  EnemySquadTactics,
  type EnemyTacticsMember,
} from "@/lib/squad/enemy-squad-tactics";
import { applyFireDesignation } from "@/lib/squad/squad.designation";
import { pickDirective } from "@/lib/squad/squad.directive-select";
import { applyForcedIntents } from "@/lib/squad/squad.forced-intents";
import { SquadOrchestrator } from "@/lib/squad/squad.orchestrator";
import type { Unit, UnitRegistry } from "@/lib/squad/squad.registry";
import type { RosterUnit } from "@/lib/squad/squad.roster";
import {
  updateSquadContacts,
  type SquadContact,
} from "@/lib/squad/squad.perception";
import { computeSquadSituational } from "@/lib/squad/squad.situational";
import { createTargetAllocator } from "@/lib/squad/squad.targets";
import {
  ALLY_ATTACK_MODE,
  SQUAD_DIRECTIVE,
  type SquadDirective,
  type SquadOrderContext,
} from "@/lib/squad/squad.types";
import { AgentIntent } from "@toyota/agents";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";
import type { SquadShared } from "../../squad/components/squad-vehicles";
import { applyAllySplitAssignments } from "@/lib/squad/squad.ally-assignments";

const RALLY_POINT = new THREE.Vector3();

type StrategicState = {
  directive: SquadDirective | null;
  objectiveTarget: Vec2 | null;
  targetStopDistance: number | undefined;
  targetIsObjective: boolean | undefined;
};

type UseSquadOrchestrationParams = {
  team: Team;
  units: readonly RosterUnit[];
  health: HealthMap;
  loadouts: Record<string, VehicleLoadout>;
  registry: UnitRegistry;
  registeredUnits: readonly Unit[];
  directiveView: SquadDirectiveView | null;
  shared: SquadShared | undefined;
  leaderId: string | null;
  getPlayerAggro: (id: string) => number;
  controlledUnitId: string;
};

export function useSquadOrchestration({
  team,
  units,
  health,
  loadouts,
  registry,
  registeredUnits,
  directiveView,
  shared,
  leaderId,
  getPlayerAggro,
  controlledUnitId,
}: UseSquadOrchestrationParams) {
  const arena = useArenaRuntime();
  const { engagementDirector } = useBattle();
  const targetPositionsRef = useRef<Map<string, THREE.Vector3>>(new Map());
  const targetIdsRef = useRef<Map<string, string>>(new Map());
  const contactsRef = useRef<Map<string, SquadContact>>(new Map());
  const squadOrdersRef = useRef<Map<string, SquadOrderContext>>(new Map());
  const orderedTargetPositionRef = useRef(new THREE.Vector3());
  const perceivedTargetsRef = useRef<PotentialTarget[]>([]);
  const orchestrationTargetsRef = useRef<PotentialTarget[]>([]);
  const referencePointRef = useRef({ x: 0, z: 0 });
  const playerTargetPointRef = useRef<Vec2>({ x: 0, z: 0 });
  const strategicRef = useRef<StrategicState>({
    directive: null,
    objectiveTarget: null,
    targetStopDistance: undefined,
    targetIsObjective: undefined,
  });
  const tacticalElapsedMsRef = useRef(0);

  const tactics = useMemo(() => new EnemySquadTactics(), []);
  const allocateTargets = useMemo(() => createTargetAllocator(), []);
  const orchestrator = useMemo(
    () => new SquadOrchestrator(registry, team, allocateTargets),
    [registry, team, allocateTargets],
  );

  const opposing = opposingTeam(team);
  const squadUnitIds = useMemo(
    () => new Set(units.map((unit) => unit.id)),
    [units],
  );
  const observerUnits = useMemo(
    () =>
      registeredUnits.filter(
        (unit) => unit.team === team && unit.ai && squadUnitIds.has(unit.id),
      ),
    [registeredUnits, team, squadUnitIds],
  );
  const opposingUnits = useMemo(
    () => registeredUnits.filter((unit) => unit.team === opposing),
    [registeredUnits, opposing],
  );

  useGameFrame((_state, delta) => {
    const profiled = perfMetrics.isEnabled();
    const obstacles: readonly Obstacle[] = shared?.obstacles ?? [];
    const perceptionStart = profiled ? performance.now() : 0;
    const perceivedTargets = updateSquadContacts({
      observers: observerUnits,
      targets: opposingUnits,
      health,
      contacts: contactsRef.current,
      obstacles,
      now: performance.now(),
      out: perceivedTargetsRef.current,
    });
    if (profiled) {
      perfMetrics.recordPhase(
        "squad.perception",
        performance.now() - perceptionStart,
      );
    }

    if (team === "enemy") {
      const elapsedMs =
        tacticalElapsedMsRef.current + Math.max(0, delta) * 1000;
      if (elapsedMs >= SQUAD_CONFIG.enemyTactics.intervalMs) {
        tacticalElapsedMsRef.current =
          elapsedMs % SQUAD_CONFIG.enemyTactics.intervalMs;
        const members: EnemyTacticsMember[] = [];
        for (const unit of units) {
          const currentHealth = health[unit.id] ?? unit.maxHealth;
          if (currentHealth <= 0) continue;
          const position = registry.get(unit.id)?.position;
          if (!position) continue;
          members.push({
            id: unit.id,
            position,
            health: currentHealth / Math.max(1, unit.maxHealth),
          });
        }
        tactics.evaluate({
          members,
          targetPositions: targetPositionsRef.current,
          obstacles,
          bound: shared?.bound ?? 0,
        });
      } else {
        tacticalElapsedMsRef.current = elapsedMs;
      }
    }

    const rallySource =
      shared?.leader?.position ??
      (leaderId !== null ? registry.get(leaderId)?.position : undefined);
    if (rallySource) {
      RALLY_POINT.set(rallySource.x, rallySource.y, rallySource.z);
    } else {
      const spawn = units[0]?.spawn;
      RALLY_POINT.set(spawn?.position[0] ?? 0, 0, spawn?.position[1] ?? 0);
    }

    const situationalStart = profiled ? performance.now() : 0;
    const situational = computeSquadSituational({
      team,
      opposing,
      units,
      health,
      registry,
      enemyTargets: perceivedTargets,
      rallyPoint: RALLY_POINT,
      getPlayerAggro,
      playerUnitId: controlledUnitId,
    });
    if (profiled) {
      perfMetrics.recordPhase(
        "squad.situational",
        performance.now() - situationalStart,
      );
    }

    const adapted = adaptDirectiveView(directiveView, situational.squadCenter);
    const strategic = strategicRef.current;
    strategic.directive = adapted.directive;
    strategic.objectiveTarget = adapted.objectiveTarget;
    strategic.targetStopDistance = adapted.targetStopDistance;
    strategic.targetIsObjective = adapted.targetIsObjective;
    if (
      team === "enemy" &&
      strategic.directive === null &&
      situational.threatPoint
    ) {
      strategic.directive = SQUAD_DIRECTIVE.ADVANCE;
      strategic.objectiveTarget = situational.threatPoint;
      strategic.targetStopDistance = 0;
      strategic.targetIsObjective = false;
    }
    const moveOrder = shared?.moveOrder ?? null;
    if (
      team === "enemy" &&
      strategic.directive === null &&
      shared?.directive === SQUAD_DIRECTIVE.ADVANCE &&
      !moveOrder &&
      !strategic.objectiveTarget
    ) {
      const playerPos = registry.get(controlledUnitId)?.position;
      if (playerPos) {
        const point = playerTargetPointRef.current;
        point.x = playerPos.x;
        point.z = playerPos.z;
        strategic.directive = SQUAD_DIRECTIVE.ADVANCE;
        strategic.objectiveTarget = point;
        strategic.targetStopDistance = 0;
        strategic.targetIsObjective = false;
      }
    }
    const holdingPosition = team === "ally" && shared?.holdPosition === true;
    if (holdingPosition) {
      strategic.directive = null;
      strategic.objectiveTarget = null;
      strategic.targetStopDistance = undefined;
      strategic.targetIsObjective = undefined;
    }
    if (moveOrder && !shared?.attackOrder) {
      strategic.directive = SQUAD_DIRECTIVE.ADVANCE;
      strategic.objectiveTarget = moveOrder.point;
      strategic.targetStopDistance = 4;
      strategic.targetIsObjective = true;
    }
    const hasMissionDirective = holdingPosition
      ? false
      : strategic.directive !== null;

    const directive = pickDirective({
      team,
      shared,
      strategic: strategic.directive,
      hasMissionDirective,
    });
    const effectiveDirective =
      team === "enemy" &&
      !situational.retreatAllowed &&
      (directive === SQUAD_DIRECTIVE.GENERAL_RETREAT ||
        directive === SQUAD_DIRECTIVE.FIGHTING_RETREAT)
        ? (strategic.directive ?? SQUAD_DIRECTIVE.HOLD)
        : directive;
    const attackOrder = shared?.attackOrder ?? null;
    const focusTargetId =
      attackOrder?.mode === ALLY_ATTACK_MODE.FOCUS
        ? attackOrder.targetId
        : undefined;
    const attackOrderActive =
      attackOrder !== null &&
      effectiveDirective !== SQUAD_DIRECTIVE.GENERAL_RETREAT;
    let orchestrationTargets = perceivedTargets;
    if (
      team === "ally" &&
      attackOrderActive &&
      focusTargetId &&
      attackOrder?.point
    ) {
      let hasFocusTarget = false;
      for (let i = 0; i < perceivedTargets.length; i += 1) {
        if (perceivedTargets[i].id === focusTargetId) {
          hasFocusTarget = true;
          break;
        }
      }
      if (!hasFocusTarget) {
        orderedTargetPositionRef.current.set(
          attackOrder.point.x,
          arena.terrain.getHeight(attackOrder.point.x, attackOrder.point.z),
          attackOrder.point.z,
        );
        const list = orchestrationTargetsRef.current;
        list.length = 0;
        for (let i = 0; i < perceivedTargets.length; i += 1) {
          list.push(perceivedTargets[i]);
        }
        list.push({
          id: focusTargetId,
          position: orderedTargetPositionRef.current,
        });
        orchestrationTargets = list;
      }
    }
    const activeFireDesignation =
      attackOrderActive || effectiveDirective === SQUAD_DIRECTIVE.ADVANCE
        ? shared?.fireDesignation
        : undefined;
    const priorityMemberIds =
      team === "enemy"
        ? engagementDirector.getAssignedIds()
        : team === "ally" && focusTargetId
          ? squadUnitIds
          : situational.priorityMemberIds;

    const moveOrderActive = Boolean(moveOrder && !attackOrder);
    const pressActive = team === "ally" && situational.pressPosture === true;
    const splitAllowed =
      team === "ally" &&
      effectiveDirective === SQUAD_DIRECTIVE.ADVANCE &&
      !holdingPosition &&
      !moveOrderActive &&
      !attackOrderActive &&
      !pressActive &&
      shared?.holdFormation !== true;
    const controlledPos = registry.get(controlledUnitId)?.position ?? null;
    let referencePoint: { x: number; z: number } | null = null;
    if (team === "ally" && splitAllowed) {
      if (controlledPos) {
        referencePointRef.current.x = controlledPos.x;
        referencePointRef.current.z = controlledPos.z;
      } else {
        referencePointRef.current.x = situational.squadCenter.x;
        referencePointRef.current.z = situational.squadCenter.z;
      }
      referencePoint = referencePointRef.current;
    }

    let enemyPriorityTargetId: string | undefined;
    if (team === "enemy") {
      for (let i = 0; i < perceivedTargets.length; i += 1) {
        if (perceivedTargets[i].id === controlledUnitId) {
          enemyPriorityTargetId = controlledUnitId;
          break;
        }
      }
    }

    orchestrator.update(
      orchestrationTargets,
      health,
      loadouts,
      targetPositionsRef.current,
      targetIdsRef.current,
      squadOrdersRef.current,
      {
        directive: effectiveDirective,
        retreatAllowed: situational.retreatAllowed,
        isExplicitOrder: shared?.isExplicitOrder ?? false,
        rallyPoint: RALLY_POINT,
        objectiveTarget: attackOrderActive ? null : strategic.objectiveTarget,
        targetStopDistance: attackOrderActive
          ? undefined
          : strategic.targetStopDistance,
        targetIsObjective: attackOrderActive
          ? false
          : strategic.targetIsObjective,
        holdPosition: holdingPosition && attackOrder === null,
        forcedIntent: attackOrderActive ? AgentIntent.Attack : undefined,
        attackOrder: attackOrderActive ? attackOrder : null,
        priorityTargetId:
          team === "enemy" ? enemyPriorityTargetId : focusTargetId,
        priorityMemberIds,
        excludedTargetIdForNonPriority:
          team === "enemy" ? controlledUnitId : undefined,
        effectiveStrengthRatio: situational.effectiveStrengthRatio,
        pressPosture: team === "ally" ? situational.pressPosture : false,
        splitAllowed,
        referencePoint,
      },
    );

    if (team === "ally" && splitAllowed) {
      const assignments = orchestrator.getLastSplitAssignments();
      if (assignments.length > 0) {
        applyAllySplitAssignments(squadOrdersRef.current, assignments);
      }
    } else if (team === "ally") {
      orchestrator.clearSplitMemory();
    }

    if (team === "enemy" && !shared?.holdFormation) {
      tactics.apply(squadOrdersRef.current);
      // Align squad tactical role with each unit's assigned attack token.
      for (const [id, order] of squadOrdersRef.current) {
        const tokenRole = engagementDirector.getRole(id);
        if (tokenRole === "primary") {
          order.assignedRole = "assault";
        } else if (tokenRole === "flank") {
          order.assignedRole = "flank";
          order.useOrbitTactic = true;
        } else if (tokenRole === "suppression") {
          order.assignedRole = "support";
          order.useOrbitTactic = false;
        }
      }
    }

    applyFireDesignation({
      designation: activeFireDesignation,
      team,
      units,
      health,
      loadouts,
      registry,
      orders: squadOrdersRef.current,
      leaderPosition: shared?.leader?.position,
      attackIntent: AgentIntent.Attack,
    });

    applyForcedIntents(squadOrdersRef.current, situational, {
      retreat: AgentIntent.Retreat,
      attack: AgentIntent.Attack,
    });

    if (shared?.holdFormation && leaderId) {
      for (const [id, order] of squadOrdersRef.current) {
        if (id !== leaderId) order.forcedIntent = AgentIntent.FollowLeader;
      }
    }
  }, "squadCommand");

  return {
    targetPositionsRef,
    targetIdsRef,
    contactsRef,
    squadOrdersRef,
  };
}
