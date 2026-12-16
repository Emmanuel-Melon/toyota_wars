import { TEAM, TRIGGER_TYPE } from "../missions.config";
import type { Mission } from "../missions.types";
import type { MissionRun } from "./mission.run";
import type { ScheduledSpawn } from "./mission.run.types";

export function initialPendingSpawns(mission: Mission): ScheduledSpawn[] {
  return mission.squads
    .filter(
      (s) =>
        s.trigger.type === TRIGGER_TYPE.START ||
        s.trigger.type === TRIGGER_TYPE.TIME,
    )
    .map((s) => ({
      squadId: s.id,
      at: s.trigger.type === TRIGGER_TYPE.TIME ? s.trigger.atSeconds : 0,
    }));
}

export function pendingSpawnsOnSquadDestroyed(
  mission: Mission,
  destroyedSquadId: string,
  elapsed: number,
): ScheduledSpawn[] {
  return mission.squads
    .filter(
      (s) =>
        s.trigger.type === TRIGGER_TYPE.SQUAD_DESTROYED &&
        s.trigger.squadId === destroyedSquadId,
    )
    .map((s) => ({
      squadId: s.id,
      at: elapsed + squadDestroyedDelay(mission, s.id),
    }));
}

function squadDestroyedDelay(mission: Mission, squadId: string): number {
  const squad = mission.squads.find((s) => s.id === squadId);
  return squad?.trigger.type === TRIGGER_TYPE.SQUAD_DESTROYED
    ? squad.trigger.delaySeconds
    : 0;
}

const NO_DUE_SPAWNS: string[] = [];

export function takeDueSpawns(run: MissionRun, elapsed: number): string[] {
  let dueCount = 0;
  for (let i = 0; i < run.pendingSpawns.length; i += 1) {
    if (run.pendingSpawns[i].at <= elapsed) dueCount += 1;
  }
  if (dueCount === 0) return NO_DUE_SPAWNS;

  const due: string[] = [];
  const remaining: ScheduledSpawn[] = [];
  for (let i = 0; i < run.pendingSpawns.length; i += 1) {
    const spawn = run.pendingSpawns[i];
    if (spawn.at <= elapsed) due.push(spawn.squadId);
    else remaining.push(spawn);
  }
  run.pendingSpawns = remaining;
  return due;
}

export function nextUnspawnedEnemySquad(
  run: MissionRun,
  mission: Mission,
  afterSquadId: string,
) {
  return mission.squads.find(
    (candidate) =>
      candidate.team === TEAM.ENEMY &&
      candidate.id !== afterSquadId &&
      !run.squads.get(candidate.id)?.spawned,
  );
}
