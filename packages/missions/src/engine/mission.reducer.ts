import { FAIL_TYPE } from "../missions.config";
import type {
  Mission,
  MissionZone,
  Objective,
  Team,
  Vec2,
} from "../missions.types";
import { OBJECTIVE_EVALUATORS } from "./objectives/objective.evaluators";
import type {
  ObjectiveContext,
  ObjectiveEvaluator,
} from "./objectives/objective.types";
import { squadEffects, type MissionEffect } from "./mission.effects";
import {
  alivePositions,
  quantizeProgress,
  updateRoutes,
  updateZones,
  type MissionRun,
} from "./mission.run";
import {
  initialPendingSpawns,
  pendingSpawnsOnSquadDestroyed,
  takeDueSpawns,
} from "./mission.triggers";
import { finishRun } from "./mission.result";

export type MissionEvent =
  | { type: "tick"; dt: number }
  | { type: "unitDestroyed"; unitId: string; victimTeam?: Team }
  | { type: "playerDestroyed" };

export interface Reduction {
  effects: MissionEffect[];
  changed: boolean;
}

const unchanged: Reduction = { effects: [], changed: false };
const EMPTY_EFFECTS: MissionEffect[] = [];

function spawnEffects(squadIds: readonly string[]): MissionEffect[] {
  if (squadIds.length === 0) return EMPTY_EFFECTS;
  const effects: MissionEffect[] = [];
  for (let i = 0; i < squadIds.length; i += 1) {
    effects.push({ type: "spawnSquad", squadId: squadIds[i] });
  }
  return effects;
}

const zoneIndexCache = new WeakMap<Mission, ReadonlyMap<string, MissionZone>>();

function zoneIndexFor(mission: Mission): ReadonlyMap<string, MissionZone> {
  let index = zoneIndexCache.get(mission);
  if (!index) {
    index = new Map<string, MissionZone>();
    for (const zone of mission.zones) index.set(zone.id, zone);
    zoneIndexCache.set(mission, index);
  }
  return index;
}

let contextRun: MissionRun | null = null;
let contextZoneIndex: ReadonlyMap<string, MissionZone> | null = null;
const objectivePositionsScratch: Vec2[] = [];

const objectiveContext: ObjectiveContext = {
  elapsed: 0,
  kills: { ally: 0, enemy: 0 } as Record<Team, number>,
  squad: (id) => contextRun!.squads.get(id),
  positions: (squadId) => {
    const run = contextRun!;
    if (squadId === "player" || squadId === run.playerUnitId) {
      const position =
        run.unitPositions.get(run.playerUnitId) ??
        run.unitPositions.get("player");
      objectivePositionsScratch.length = 0;
      if (position) objectivePositionsScratch.push(position);
      return objectivePositionsScratch;
    }
    return alivePositions(run, squadId, objectivePositionsScratch);
  },
  zone: (zoneId) => contextZoneIndex!.get(zoneId),
  zoneState: (zoneId) => contextRun!.zoneStates.get(zoneId),
  route: (squadId) => contextRun!.routes.get(squadId),
  holdSeconds: (objectiveId) => contextRun!.objectiveHolds.get(objectiveId) ?? 0,
};

export function reduce(
  run: MissionRun,
  mission: Mission,
  event: MissionEvent,
): Reduction {
  switch (event.type) {
    case "tick":
      return tick(run, mission, event.dt);
    case "unitDestroyed":
      return onUnitDestroyed(run, mission, event.unitId, event.victimTeam);
    case "playerDestroyed":
      return onPlayerDestroyed(run, mission);
  }
}

export function beginMission(
  run: MissionRun,
  mission: Mission,
): MissionEffect[] {
  run.status = "active";
  run.pendingSpawns = initialPendingSpawns(mission);
  updateRoutes(run, mission);
  evaluateObjectives(run, mission);
  return spawnEffects(takeDueSpawns(run, 0));
}

function tick(run: MissionRun, mission: Mission, dt: number): Reduction {
  if (run.status !== "active") return unchanged;

  run.elapsed += dt;
  const effects = spawnEffects(takeDueSpawns(run, run.elapsed));

  let changed = false;
  if (run.notice && run.elapsed >= run.notice.expiresAt) {
    run.notice = null;
    changed = true;
  }
  if (updateZones(run, mission, dt)) changed = true;
  if (updateRoutes(run, mission)) changed = true;
  if (evaluateObjectives(run, mission)) changed = true;

  const limit = mission.failConditions.find(
    (f) => f.type === FAIL_TYPE.TIME_LIMIT,
  );
  if (run.status === "active" && limit && run.elapsed >= limit.seconds) {
    finishRun(run, mission, "failed");
    changed = true;
  }

  return { effects, changed };
}

function onUnitDestroyed(
  run: MissionRun,
  mission: Mission,
  unitId: string,
  victimTeam?: Team,
): Reduction {
  if (run.status !== "active") return unchanged;
  const unit = run.units.get(unitId);
  if (!unit) {
    // Dynamic director-spawned units still contribute to team kill objectives.
    if (!victimTeam) return unchanged;
    run.kills[victimTeam] += 1;
    evaluateObjectives(run, mission);
    return { effects: [], changed: true };
  }
  if (!unit.alive) return unchanged;

  unit.alive = false;
  run.kills[unit.team] += 1;
  const effects: MissionEffect[] = [];

  const squad = run.squads.get(unit.squadId);
  if (squad) {
    squad.alive -= 1;
    if (unit.isLeader) squad.leadersAlive -= 1;

    if (squad.alive === 0) {
      const definition = mission.squads.find((s) => s.id === unit.squadId);
      if (definition)
        effects.push(...squadEffects(run, mission, definition, "destroyed"));

      for (const spawn of pendingSpawnsOnSquadDestroyed(
        mission,
        unit.squadId,
        run.elapsed,
      )) {
        run.pendingSpawns.push(spawn);
      }
      for (const squadId of takeDueSpawns(run, run.elapsed)) {
        effects.push({ type: "spawnSquad", squadId });
      }
    }
  }

  updateRoutes(run, mission);
  evaluateObjectives(run, mission);
  return { effects, changed: true };
}

function onPlayerDestroyed(run: MissionRun, mission: Mission): Reduction {
  if (run.status !== "active") return unchanged;
  if (
    !mission.failConditions.some((f) => f.type === FAIL_TYPE.PLAYER_DESTROYED)
  )
    return unchanged;
  finishRun(run, mission, "failed");
  return { effects: [], changed: true };
}

function evaluatorFor(o: Objective) {
  return OBJECTIVE_EVALUATORS[
    o.type
  ] as unknown as ObjectiveEvaluator<Objective>;
}

function evaluateObjectives(run: MissionRun, mission: Mission): boolean {
  const dt = Math.max(0, run.elapsed - run.lastEvaluatedElapsed);
  run.lastEvaluatedElapsed = run.elapsed;

  contextRun = run;
  contextZoneIndex = zoneIndexFor(mission);
  objectiveContext.elapsed = run.elapsed;
  objectiveContext.kills = run.kills;
  const ctx = objectiveContext;

  let changed = false;
  mission.objectives.forEach((o, i) => {
    const prev = run.objectives[i];
    if (prev.status !== "pending") return;
    const evaluator = evaluatorFor(o);
    if (evaluator.isHolding) {
      const seconds = evaluator.isHolding(o, ctx)
        ? (run.objectiveHolds.get(o.id) ?? 0) + dt
        : 0;
      run.objectiveHolds.set(o.id, seconds);
    }
    const next = evaluator.evaluate(o, ctx);
    if (
      next.status !== prev.status ||
      next.current !== prev.current ||
      next.target !== prev.target ||
      quantizeProgress(next.progress) !== prev.progress
    ) {
      run.objectives[i] = {
        ...prev,
        ...next,
        progress: quantizeProgress(next.progress),
      };
      changed = true;
    }
  });

  if (run.status === "active") {
    let failed = false;
    let hasGoal = false;
    let goalsComplete = true;
    for (let i = 0; i < run.objectives.length; i += 1) {
      const progress = run.objectives[i];
      if (!progress.required) continue;
      if (progress.status === "failed") {
        failed = true;
        break;
      }
      if (progress.kind === "goal") {
        hasGoal = true;
        if (progress.status !== "complete") goalsComplete = false;
      }
    }
    if (failed) {
      finishRun(run, mission, "failed");
      return true;
    }
    if (hasGoal && goalsComplete) {
      finishRun(run, mission, "success");
      return true;
    }
  }
  return changed;
}
