// apps/toyota-wars/feature/combat/components/mission-wave-director.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  archetypeCost,
  SpawnResolver,
  WaveDirector,
  type ResolvedSpawn,
  type SpawnCollider,
  type SpawnPoint2D,
  type SpawnResolverQuery,
  type SquadTemplate,
} from "@toyota/ai";
import { COMBAT_CONFIG, isRockOccluded } from "@toyota/combat";
import { useGameFrame } from "@/render-loop";
import { MOVEMENT_CONFIG } from "@/lib/movement/movement.config";
import {
  UNIT_TEMPLATES,
  type UnitTemplateId,
} from "@/lib/missions/data/templates";
import type { VehicleSpawn } from "@/lib/map/map.types";
import type { RosterUnitSpawn } from "@/lib/squad/squad.roster";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useBattle } from "@/store/battle/battle-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { useFx } from "@/store/fx/fx-selectors";
import { useMission } from "@/store/missions/mission-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { directorDebug } from "@/feature/debug/director-debug";

const ARRIVAL_CUE_LEAD_SEC = 1.5;
const CONVOY_STAGGER_SEC = 0.8;
const CONVOY_REROUTE_RETRY_SEC = 0.5;
const STALE_DESPAWN_SEC = 6.5;
const NEARBY_PRESSURE_RADIUS = 130;
const NEARBY_PRESSURE_RADIUS_SQ =
  NEARBY_PRESSURE_RADIUS * NEARBY_PRESSURE_RADIUS;
const DEBUG_PUBLISH_INTERVAL_SEC = 0.2;
const ROAD_NODE_STRIDE = 12; // ~48 m along 4 m sampled road paths

type PendingConvoy = {
  squadId: string;
  waveNumber: number;
  template: SquadTemplate;
  anchor: ResolvedSpawn;
  nextIndex: number;
  timer: number;
};

const camForwardScratch = new THREE.Vector3();
const rayFromScratch = new THREE.Vector3();
const rayToScratch = new THREE.Vector3();
const arrivalPosScratch = new THREE.Vector3();

function isValidTemplateId(value: string): value is UnitTemplateId {
  return value in UNIT_TEMPLATES;
}

function makeUnitSpawn(
  vehicleType: string,
  anchor: ResolvedSpawn,
  index: number,
  isLeader: boolean,
): RosterUnitSpawn {
  const template: UnitTemplateId = isValidTemplateId(vehicleType)
    ? vehicleType
    : "light";
  const def = UNIT_TEMPLATES[template];
  const palettes = def.palettes.enemy;
  const spawn: VehicleSpawn = {
    position: [anchor.x, anchor.z],
    rotationY: anchor.heading,
    initialSpeed: anchor.initialSpeed,
    palette: palettes[index % palettes.length],
    model: def.model,
    formationOffset: undefined,
  };
  return {
    template,
    spawn,
    maxHealth: def.maxHealth,
    isLeader,
    threatCost: archetypeCost(template),
    spawnedByDirector: true,
  };
}

/**
 * Integrates `SpawnResolver` + `WaveDirector` into active missions.
 *
 * When the active mission enables `director`, this component:
 * 1. Drives the Build -> Peak -> Relax -> Wave Clear intensity & budget loop.
 * 2. Resolves out-of-LOS spawn anchors (curated road nodes + radial annulus).
 * 3. Emits a 1.5s diegetic arrival dust plume + radar ping + distant rumble,
 *    then spawns 3-vehicle squads staggered at 0s / 0.8s / 1.6s with live
 *    re-validation and rerouting if the player turns to look at the anchor.
 * 4. Silently recycles stale enemies (> despawnDist & out of view for 6.5s)
 *    and refunds their threat cost back into the director's wave budget.
 */
export function MissionWaveDirector() {
  const { mission, status } = useMission();
  const arena = useArenaRuntime();
  const { registry, wrecks, engagementDirector } = useBattle();
  const combatApi = useCombatStoreApi();
  const playerStoreApi = usePlayerStoreApi();
  const fx = useFx();

  const directorCfg = mission?.director;
  const enabled = Boolean(
    status === "active" && directorCfg && directorCfg.enabled,
  );

  // Extract curated road lane nodes once per arena load
  const curatedNodes = useMemo<SpawnPoint2D[]>(() => {
    const nodes: SpawnPoint2D[] = [];
    for (const path of arena.roads.paths) {
      for (let i = 0; i < path.count; i += ROAD_NODE_STRIDE) {
        nodes.push({ x: path.x[i], z: path.z[i] });
      }
    }
    return nodes;
  }, [arena.roads]);

  const resolverRef = useRef<SpawnResolver | null>(null);
  const directorRef = useRef<WaveDirector | null>(null);
  const convoysRef = useRef<PendingConvoy[]>([]);
  const convoySeqRef = useRef(0);
  const outOfPlayTimersRef = useRef<Map<string, number>>(new Map());
  const lastPlayerHealthRef = useRef<number | null>(null);
  const debugAccumRef = useRef(0);
  const collidersScratchRef = useRef<SpawnCollider[]>([]);

  // Reset director and resolver whenever mission or enabled state changes
  useEffect(() => {
    convoysRef.current.length = 0;
    outOfPlayTimersRef.current.clear();
    lastPlayerHealthRef.current = null;
    debugAccumRef.current = 0;

    if (!enabled || !directorCfg) {
      resolverRef.current = null;
      directorRef.current = null;
      directorDebug.clear();
      return;
    }

    resolverRef.current = new SpawnResolver({
      minDist: directorCfg.minSpawnDist,
      maxDist: directorCfg.maxSpawnDist,
      defaultCruiseSpeed: MOVEMENT_CONFIG.body.maxSpeed,
    });
    directorRef.current = new WaveDirector({
      continuousWaves: directorCfg.continuousWaves,
      startDelaySeconds: directorCfg.startDelaySeconds,
      maxActiveEnemies: directorCfg.maxActiveEnemies,
      minActiveFloor: directorCfg.minActiveFloor,
      breatherSeconds: directorCfg.breatherSeconds,
      budgetScale: directorCfg.budgetScale,
      stragglerClearThreshold: directorCfg.stragglerClearThreshold,
      waves: directorCfg.waves,
    });

    const events = combatApi.getState().events;
    const offDestroy = events.on("unitDestroyed", (event) => {
      outOfPlayTimersRef.current.delete(event.unitId);
      if (event.victimTeam === "ally") {
        directorRef.current?.recordAllyDestroyed();
      }
    });

    return () => {
      offDestroy();
      convoysRef.current.length = 0;
      outOfPlayTimersRef.current.clear();
      directorDebug.clear();
    };
  }, [combatApi, directorCfg, enabled, mission?.id]);

  useGameFrame((state, rawDelta) => {
    if (!enabled || !directorCfg) return;
    const resolver = resolverRef.current;
    const director = directorRef.current;
    if (!resolver || !director) return;
    if (playerStoreApi.getState().paused) return;

    const dt = Math.min(Math.max(rawDelta, 0), 0.1);
    const nowMs = performance.now();

    const { controlledUnitId, health, dyingUnits, roster } =
      combatApi.getState();
    const player = registry.get(controlledUnitId);
    if (!player) return;

    const playerMaxHealth = playerStoreApi.getState().playerMaxHealth;
    const playerHealth = health[controlledUnitId] ?? playerMaxHealth;
    if (playerHealth <= 0) return;

    // Feed player damage into intensity curve
    const prevPlayerHealth = lastPlayerHealthRef.current;
    if (prevPlayerHealth !== null && playerHealth < prevPlayerHealth) {
      const damagePct =
        ((prevPlayerHealth - playerHealth) / Math.max(1, playerMaxHealth)) *
        100;
      director.recordPlayerDamage(damagePct);
    }
    lastPlayerHealthRef.current = playerHealth;

    const playerPos = player.position;
    const playerVelX = Math.sin(player.body.heading) * player.body.speed;
    const playerVelZ = Math.cos(player.body.heading) * player.body.speed;

    // Derive horizontal half-FOV from active perspective camera
    const cam = state.camera;
    cam.getWorldDirection(camForwardScratch);
    let halfFovRad = (45 * Math.PI) / 180;
    if ((cam as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const persp = cam as THREE.PerspectiveCamera;
      const vHalf = (persp.fov * Math.PI) / 360;
      halfFovRad = Math.atan(Math.tan(vHalf) * Math.max(0.5, persp.aspect));
    }

    const camFwdLen = Math.hypot(camForwardScratch.x, camForwardScratch.z) || 1;
    const camFwdX = camForwardScratch.x / camFwdLen;
    const camFwdZ = camForwardScratch.z / camFwdLen;
    const cosFovBuffer = Math.cos(halfFovRad + (20 * Math.PI) / 180);

    // 1. Count active/nearby enemies & recycle stale director-spawned enemies
    const despawnDist = directorCfg.despawnDist;
    const despawnDistSq = despawnDist * despawnDist;
    const enemies = registry.aiByTeam("enemy");
    const outTimers = outOfPlayTimersRef.current;
    let activeEnemies = 0;
    let nearbyEnemies = 0;

    for (let i = 0; i < enemies.length; i += 1) {
      const unit = enemies[i];
      const hp = health[unit.id] ?? COMBAT_CONFIG.MAX_HEALTH;
      if (hp <= 0 || dyingUnits[unit.id] === true) continue;

      const dxP = unit.position.x - playerPos.x;
      const dzP = unit.position.z - playerPos.z;
      const distSq = dxP * dxP + dzP * dzP;

      const rosterUnit = roster.getUnit(unit.id);
      if (rosterUnit?.spawnedByDirector && distSq > despawnDistSq) {
        const dxC = unit.position.x - cam.position.x;
        const dzC = unit.position.z - cam.position.z;
        const distC = Math.hypot(dxC, dzC) || 1;
        const inFrustum =
          (dxC * camFwdX + dzC * camFwdZ) / distC > cosFovBuffer;
        const occluded =
          !inFrustum ||
          isRockOccluded(
            rayFromScratch.copy(cam.position),
            rayToScratch.set(
              unit.position.x,
              unit.position.y + 2.2,
              unit.position.z,
            ),
            arena.obstacles,
          );
        if (occluded) {
          const nextTimer = (outTimers.get(unit.id) ?? 0) + dt;
          if (nextTimer >= STALE_DESPAWN_SEC) {
            outTimers.delete(unit.id);
            engagementDirector.returnToken(unit.id, "dead", nowMs);
            roster.removeUnit(unit.id);
            const refund =
              rosterUnit.threatCost ??
              archetypeCost(rosterUnit.template ?? "light");
            director.refundThreatCost(refund);
            continue;
          }
          outTimers.set(unit.id, nextTimer);
        } else {
          outTimers.set(unit.id, 0);
        }
      } else if (outTimers.has(unit.id)) {
        outTimers.set(unit.id, 0);
      }

      activeEnemies += 1;
      if (distSq <= NEARBY_PRESSURE_RADIUS_SQ) nearbyEnemies += 1;
    }

    let allyCount = 0;
    const allies = registry.aiByTeam("ally");
    for (let i = 0; i < allies.length; i += 1) {
      if ((health[allies[i].id] ?? COMBAT_CONFIG.MAX_HEALTH) > 0) {
        allyCount += 1;
      }
    }

    const convoys = convoysRef.current;
    let pendingSpawnUnits = 0;
    for (let i = 0; i < convoys.length; i += 1) {
      pendingSpawnUnits +=
        convoys[i].template.vehicleTypes.length - convoys[i].nextIndex;
    }

    // Helper to lazily populate colliders + SpawnResolverQuery only when resolving/validating
    let cachedQuery: SpawnResolverQuery | null = null;
    const getResolverQuery = (): SpawnResolverQuery => {
      if (cachedQuery) return cachedQuery;
      const colliders = collidersScratchRef.current;
      colliders.length = 0;

      for (let i = 0; i < arena.obstacles.length; i += 1) {
        const obs = arena.obstacles[i];
        if (obs.foliage) continue;
        if (obs.shape === "box" && obs.width && obs.depth) {
          colliders.push({
            x: obs.position.x,
            z: obs.position.z,
            radius: obs.radius,
            shape: "box",
            halfWidth: obs.width * 0.5,
            halfDepth: obs.depth * 0.5,
            yaw: obs.rotation ?? 0,
          });
        } else {
          colliders.push({
            x: obs.position.x,
            z: obs.position.z,
            radius: obs.radius,
            shape: "circle",
          });
        }
      }

      const allUnits = registry.all();
      for (let i = 0; i < allUnits.length; i += 1) {
        const u = allUnits[i];
        colliders.push({
          x: u.position.x,
          z: u.position.z,
          radius: u.radius + 2.5,
          shape: "circle",
        });
      }

      for (let i = 0; i < wrecks.length; i += 1) {
        const w = wrecks[i];
        colliders.push({
          x: w.position.x,
          z: w.position.z,
          radius: w.radius + 2,
          shape: "circle",
        });
      }

      cachedQuery = {
        playerPos: { x: playerPos.x, y: playerPos.y, z: playerPos.z },
        playerVel: { x: playerVelX, z: playerVelZ },
        cameraPos: {
          x: cam.position.x,
          y: cam.position.y,
          z: cam.position.z,
        },
        cameraForward: {
          x: camForwardScratch.x,
          y: camForwardScratch.y,
          z: camForwardScratch.z,
        },
        halfFovRad,
        bound: arena.bound,
        getHeight: (x, z) => arena.terrain.getHeight(x, z),
        isOccluded: (fx0, fy0, fz0, tx0, ty0, tz0) =>
          isRockOccluded(
            rayFromScratch.set(fx0, fy0, fz0),
            rayToScratch.set(tx0, ty0, tz0),
            arena.obstacles,
          ),
        colliders,
        curatedNodes,
        cruiseSpeed: MOVEMENT_CONFIG.body.maxSpeed,
      };
      return cachedQuery;
    };

    // 2. Step staggered convoy spawns (0s cue -> +1.5s V1 -> +2.3s V2 -> +3.1s V3)
    resolver.tick(dt);
    const recordDebug = directorDebug.isEnabled();

    for (let i = convoys.length - 1; i >= 0; i -= 1) {
      const convoy = convoys[i];
      convoy.timer -= dt;
      if (convoy.timer > 0) continue;

      const query = getResolverQuery();
      let anchor = convoy.anchor;
      if (!resolver.validatePoint(anchor, query)) {
        // Player turned to look directly at the anchor or a vehicle blocked it -> reroute
        const rerouted = resolver.resolve(query, {
          force: true,
          recordDebug,
        });
        if (!rerouted) {
          convoy.timer = CONVOY_REROUTE_RETRY_SEC;
          continue;
        }
        convoy.anchor = rerouted;
        anchor = rerouted;
      }

      const idx = convoy.nextIndex;
      const vehicleType = convoy.template.vehicleTypes[idx] ?? "light";
      const unitSpawn = makeUnitSpawn(vehicleType, anchor, idx, idx === 0);

      if (idx === 0 || !roster.getSquad(convoy.squadId)) {
        roster.addSquad({
          id: convoy.squadId,
          team: "enemy",
          initialOrder: "attack",
          formationType: "wedge",
          formationSpacing: 12,
          units: [unitSpawn],
        });
      } else {
        roster.addUnitToSquad(convoy.squadId, unitSpawn);
      }

      convoy.nextIndex += 1;
      if (convoy.nextIndex >= convoy.template.vehicleTypes.length) {
        convoys.splice(i, 1);
      } else {
        convoy.timer = CONVOY_STAGGER_SEC;
      }
    }

    // 3. Tick WaveDirector and resolve new spawn orders
    const order = director.update(
      {
        activeEnemies,
        nearbyEnemies,
        pendingSpawnUnits,
        playerHullFraction: playerHealth / Math.max(1, playerMaxHealth),
        allyCount,
      },
      dt,
    );

    if (order && resolver.isReady()) {
      const query = getResolverQuery();
      const resolved = resolver.resolve(query, { recordDebug });
      if (resolved) {
        director.commitSpawn(order.template.cost);
        convoySeqRef.current += 1;
        const squadId = `dir-w${order.waveNumber}-${convoySeqRef.current}`;

        convoys.push({
          squadId,
          waveNumber: order.waveNumber,
          template: order.template,
          anchor: resolved,
          nextIndex: 0,
          timer: ARRIVAL_CUE_LEAD_SEC,
        });

        // Diegetic arrival cue: tall dust plume + distant rumble + minimap ping 1.5s pre-spawn
        arrivalPosScratch.set(resolved.x, resolved.y, resolved.z);
        fx.emit("arrivalCue", {
          position: arrivalPosScratch.clone(),
          duration: ARRIVAL_CUE_LEAD_SEC,
          isAmbush: resolved.isAmbush,
        });
        directorDebug.addArrivalPing(
          resolved.x,
          resolved.z,
          3500,
          resolved.isAmbush,
        );
      }
    }

    // 4. Publish debug telemetry at ~5 Hz when overlay is open
    if (recordDebug) {
      debugAccumRef.current += dt;
      if (debugAccumRef.current >= DEBUG_PUBLISH_INTERVAL_SEC) {
        debugAccumRef.current = 0;
        // Refresh candidate visualization even between spawns when debug overlay is active
        if (!resolver.getLastSnapshot()) {
          resolver.resolve(getResolverQuery(), {
            force: true,
            recordDebug: true,
          });
        }
        directorDebug.publish({
          active: true,
          missionId: mission?.id ?? null,
          director: director.getSnapshot(),
          resolver: resolver.getLastSnapshot(),
          pendingConvoys: convoys.length,
          pendingVehicles: pendingSpawnUnits,
        });
      }
    }
  }, "missionClock");

  return null;
}
