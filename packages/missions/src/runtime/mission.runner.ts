import type { Mission, Vec2 } from "../missions.types";
import { onSquadSpawned, type MissionEffect } from "../engine/mission.effects";
import {
  beginMission,
  reduce,
  type MissionEvent,
} from "../engine/mission.reducer";
import { applySpawn, createRun, type MissionRun } from "../engine/mission.run";
import type { EventBus } from "../events/event-bus";
import type { GameEvents } from "../events/game.events";
import type { MissionHost } from "../host/mission.host";
import {
  buildSnapshot,
  createEmptySnapshot,
  type MissionSnapshot,
  type MissionZoneSnapshot,
  type ObjectiveProgressSnapshot,
} from "../direction/mission.snapshot";
import type { MissionObjective } from "../direction/mission.hud";
import { directivesEqual } from "../direction/squad.director";
import { clearMissionUnitPositions } from "../helpers/mission-unit-positions";

export interface MissionRunnerOptions {
  playerUnitId?: string;
  onProfile?: (phase: string, durationMs: number) => void;
}

const SNAPSHOT_INTERVAL = 0.1;
const TICK_EVENT: MissionEvent = { type: "tick", dt: 0 };

function zoneClearancePoints(zone: Mission["zones"][number]): Vec2[] {
  const { x, z } = zone.position;
  const diagonal = zone.radius / Math.SQRT2;
  return [
    zone.position,
    { x: x + zone.radius, z },
    { x: x - zone.radius, z },
    { x, z: z + zone.radius },
    { x, z: z - zone.radius },
    { x: x + diagonal, z: z + diagonal },
    { x: x + diagonal, z: z - diagonal },
    { x: x - diagonal, z: z + diagonal },
    { x: x - diagonal, z: z - diagonal },
  ];
}

function routeClearancePoints(route: readonly Vec2[]): Vec2[] {
  if (route.length <= 1) return [...route];
  const points: Vec2[] = [];
  for (let index = 1; index < route.length; index += 1) {
    const start = route[index - 1];
    const end = route[index];
    const steps = Math.max(
      1,
      Math.ceil(Math.hypot(end.x - start.x, end.z - start.z) / 24),
    );
    for (let step = 0; step <= steps; step += 1) {
      const fraction = step / steps;
      points.push({
        x: start.x + (end.x - start.x) * fraction,
        z: start.z + (end.z - start.z) * fraction,
      });
    }
  }
  return points;
}

function clearancePointsFor(mission: Mission): Vec2[] {
  return [
    ...mission.zones.flatMap(zoneClearancePoints),
    ...mission.squads.flatMap((squad) =>
      squad.route ? routeClearancePoints(squad.route) : [],
    ),
  ];
}

export class MissionRunner {
  private mission: Mission | null = null;
  private run: MissionRun | null = null;

  private listeners = new Set<() => void>();
  private snapshot: MissionSnapshot = createEmptySnapshot();
  private snapshotAccumulator = 0;

  constructor(
    private host: MissionHost,
    private options: MissionRunnerOptions = {},
  ) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  setUnitPositions(positions: ReadonlyMap<string, Vec2>) {
    if (!this.run) return;
    this.run.unitPositions = positions;
  }

  setPlayerUnitId(playerUnitId: string) {
    this.options = { ...this.options, playerUnitId };
    if (!this.run || this.run.playerUnitId === playerUnitId) return;
    this.run.playerUnitId = playerUnitId;
    this.evaluateNow();
  }

  evaluateNow() {
    if (!this.mission || !this.run || this.run.status !== "active") return;
    this.syncPositions();
    TICK_EVENT.dt = 0;
    const { effects, changed } = this.reduceWithProfile(TICK_EVENT);
    const performed = this.perform(effects);
    if (changed || performed || this.run.status !== "active") {
      this.snapshotAccumulator = 0;
      this.run.lastSecond = Math.floor(this.run.elapsed);
      this.publish(this.buildProfiledSnapshot());
    }
  }

  attach(bus: EventBus<GameEvents>) {
    const offs = [
      bus.on("unitDestroyed", (event) =>
        this.dispatch({
          type: "unitDestroyed",
          unitId: event.unitId,
          victimTeam: event.victimTeam,
        }),
      ),
      bus.on("playerDestroyed", () =>
        this.dispatch({ type: "playerDestroyed" }),
      ),
    ];
    return () => offs.forEach((off) => off());
  }

  load(mission: Mission) {
    clearMissionUnitPositions();
    this.host.cleanup?.();
    this.mission = mission;
    this.run = createRun(mission, this.options.playerUnitId);
    this.snapshotAccumulator = 0;
    this.emit();
  }

  start() {
    if (!this.mission || !this.run || this.run.status !== "briefing") return;
    this.host.setupArena(
      this.mission.arena,
      this.mission.squads,
      clearancePointsFor(this.mission),
      this.mission.crew,
    );
    this.perform(beginMission(this.run, this.mission));
    this.snapshotAccumulator = 0;
    this.emit();
  }

  update(dt: number) {
    if (!this.mission || !this.run || this.run.status !== "active") return;
    this.syncPositions();

    TICK_EVENT.dt = dt;
    const { effects, changed } = this.reduceWithProfile(TICK_EVENT);
    const performed = this.perform(effects);

    const second = Math.floor(this.run.elapsed);
    this.snapshotAccumulator += dt;
    const urgent =
      changed ||
      performed ||
      second !== this.run.lastSecond ||
      this.run.status !== "active";

    if (!urgent && this.snapshotAccumulator < SNAPSHOT_INTERVAL) return;

    this.snapshotAccumulator = 0;
    this.run.lastSecond = second;
    this.publish(this.buildProfiledSnapshot());
  }

  reset() {
    clearMissionUnitPositions();
    this.host.cleanup?.();
    this.mission = null;
    this.run = null;
    this.snapshotAccumulator = 0;
    this.emit();
  }

  private dispatch(event: MissionEvent) {
    if (!this.mission || !this.run) return;
    this.syncPositions();
    const { effects, changed } = reduce(this.run, this.mission, event);
    const performed = this.perform(effects);
    const nextSnapshot = buildSnapshot(this.mission, this.run);
    if (
      changed ||
      performed ||
      !directivesEqual(this.snapshot.directives, nextSnapshot.directives) ||
      nextSnapshot.status !== this.snapshot.status
    )
      this.publish(nextSnapshot);
  }

  private syncPositions() {
    const positions = this.host.getUnitPositions?.();
    if (positions && this.run) this.run.unitPositions = positions;
  }

  private perform(effects: MissionEffect[]): boolean {
    const { mission, run } = this;
    if (!mission || !run) return false;

    let performed = false;
    for (const effect of effects) {
      switch (effect.type) {
        case "resetPlayerHealth":
          this.host.resetPlayerHealth?.();
          break;
        case "spawnSquad": {
          const squad = mission.squads.find((s) => s.id === effect.squadId);
          if (!squad) break;
          const spawned = this.host.spawnSquad(squad);
          applySpawn(run, mission, squad.id, spawned);
          this.perform(onSquadSpawned(run, mission, squad.id));
          performed = true;
          break;
        }
      }
    }
    return performed;
  }

  private reduceWithProfile(event: MissionEvent) {
    const onProfile = this.options.onProfile;
    if (!onProfile) return reduce(this.run!, this.mission!, event);
    const start = performance.now();
    const result = reduce(this.run!, this.mission!, event);
    onProfile("mission.reduce", performance.now() - start);
    return result;
  }

  private buildProfiledSnapshot(): MissionSnapshot {
    const onProfile = this.options.onProfile;
    if (!onProfile) return buildSnapshot(this.mission, this.run);
    const start = performance.now();
    const snapshot = buildSnapshot(this.mission, this.run, onProfile);
    onProfile("mission.buildSnapshot", performance.now() - start);
    return snapshot;
  }

  private emit() {
    this.publish(this.buildProfiledSnapshot());
  }

  private publish(next: MissionSnapshot) {
    const prev = this.snapshot;
    const zones = zonesEqual(prev.zones, next.zones) ? prev.zones : next.zones;
    const objectives = objectivesEqual(prev.objectives, next.objectives)
      ? prev.objectives
      : next.objectives;
    const activeObjective = activeObjectiveEqual(
      prev.activeObjective,
      next.activeObjective,
    )
      ? prev.activeObjective
      : next.activeObjective;
    const directives = directivesEqual(prev.directives, next.directives)
      ? prev.directives
      : next.directives;

    if (
      prev.status === next.status &&
      prev.mission === next.mission &&
      prev.elapsed === next.elapsed &&
      prev.zones === zones &&
      prev.objectives === objectives &&
      prev.activeObjective === activeObjective &&
      prev.directives === directives &&
      prev.result === next.result &&
      prev.notice === next.notice
    ) {
      return;
    }

    this.snapshot = {
      ...next,
      zones,
      objectives,
      activeObjective,
      directives,
    };
    this.listeners.forEach((listener) => listener());
  }
}

function zonesEqual(
  a: readonly MissionZoneSnapshot[],
  b: readonly MissionZoneSnapshot[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const za = a[i];
    const zb = b[i];
    if (
      za.id !== zb.id ||
      za.controllingTeam !== zb.controllingTeam ||
      za.capturingTeam !== zb.capturingTeam ||
      za.contested !== zb.contested ||
      za.captureProgress !== zb.captureProgress
    ) {
      return false;
    }
  }
  return true;
}

function objectivesEqual(
  a: readonly ObjectiveProgressSnapshot[],
  b: readonly ObjectiveProgressSnapshot[],
): boolean {
  if (a === b) return true;
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const oa = a[i];
    const ob = b[i];
    if (
      oa.id !== ob.id ||
      oa.status !== ob.status ||
      oa.current !== ob.current ||
      oa.target !== ob.target ||
      oa.progress !== ob.progress ||
      oa.required !== ob.required ||
      oa.kind !== ob.kind ||
      oa.hidden !== ob.hidden ||
      oa.title !== ob.title
    ) {
      return false;
    }
  }
  return true;
}

function activeObjectiveEqual(
  a: MissionObjective | null,
  b: MissionObjective | null,
): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return (
    a.id === b.id &&
    a.kind === b.kind &&
    a.targetKind === b.targetKind &&
    a.team === b.team &&
    a.radius === b.radius &&
    a.stopDistance === b.stopDistance &&
    a.squadId === b.squadId &&
    a.targetPoint?.x === b.targetPoint?.x &&
    a.targetPoint?.z === b.targetPoint?.z
  );
}
