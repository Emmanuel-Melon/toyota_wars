// apps/toyota-wars/feature/weapons/components/projectile-system.tsx
"use client";

import { useImperativeHandle, useRef, type RefObject } from "react";
import { useGameFrame } from "@/render-loop";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import * as THREE from "three";
import { useFx } from "@/store/fx/fx-selectors";
import { EffectsHost } from "@/feature/effects/components/effects-host";
import {
  createProjectilePool,
  DEFAULT_MUZZLES,
  markCombatActivity,
  spawnProjectile,
  stepProjectiles,
  WEAPONS,
  type EnemyTarget,
  type FireRequest,
  type HealthMap,
  type ProjectileStepContext,
  type ProjectileSystemHandle,
  type Team,
  type VehiclePart,
} from "@toyota/combat";
const MUZZLE_UP = new THREE.Vector3(0, 1, 0);
const muzzleRight = new THREE.Vector3();
const EMPTY_TARGETS: readonly EnemyTarget[] = [];

export function ProjectileSystem({
  targets,
  health,
  getHealth,
  onHit, // (unitId, part, damage, source) => void
  onKill, // (killerTeam, unitId) => void
  listener,
  paused,
  systemRef,
}: {
  targets: RefObject<readonly EnemyTarget[]>; // live list, owned by BattleStoreProvider/PositionTracker
  health: HealthMap;
  getHealth: (id: string) => number;
  onHit: (
    id: string,
    part: VehiclePart,
    damage: number,
    source: FireRequest["source"],
  ) => void;
  onKill: (team: Team, id: string) => void;
  listener: Readonly<THREE.Vector3>;
  paused: boolean;
  systemRef: RefObject<ProjectileSystemHandle | null>;
}) {
  const projectiles = useRef(createProjectilePool());
  const arena = useArenaRuntime();
  const fx = useFx();
  const propsRef = useRef({
    targets,
    health,
    getHealth,
    onHit,
    onKill,
    listener,
    paused,
  });
  propsRef.current = {
    targets,
    health,
    getHealth,
    onHit,
    onKill,
    listener,
    paused,
  };
  const arenaRef = useRef(arena);
  arenaRef.current = arena;
  const stepContext = useRef<ProjectileStepContext>({
    targets: EMPTY_TARGETS,
    health,
    getHealth,
    getGroundHeight: (x, z) => arenaRef.current.terrain.getHeight(x, z),
    obstacles: arena.obstacles,
    onHit: (id, part, damage, source) =>
      propsRef.current.onHit(id, part, damage, source),
    onKill: (team, id) => propsRef.current.onKill(team, id),
    onExplode: (event) => {
      fx.emit("explosion", event);
    },
    listener,
    onWhizz: (point) => fx.emit("whizz", { point }),
    onObstacleHit: (point) => fx.emit("obstacleHit", { point }),
    onImpact: (event) => {
      fx.emit("impact", event);
    },
  });

  useImperativeHandle(systemRef, () => ({
    fire(request) {
      const configuredMuzzles = WEAPONS[request.weapon].muzzles;
      const muzzleOffsets = configuredMuzzles?.length
        ? configuredMuzzles
        : DEFAULT_MUZZLES;
      const barrel = THREE.MathUtils.clamp(
        request.barrel ?? 0,
        0,
        muzzleOffsets.length - 1,
      );
      const projectile = spawnProjectile(projectiles.current, request);
      if (!projectile) return;

      markCombatActivity();

      const offset = muzzleOffsets[barrel];
      muzzleRight.crossVectors(projectile.velocity, MUZZLE_UP);
      if (muzzleRight.lengthSq() < 1e-6) {
        muzzleRight.set(1, 0, 0);
      } else {
        muzzleRight.normalize();
      }
      projectile.position.addScaledVector(muzzleRight, offset.right);
      if (offset.up) projectile.position.y += offset.up;

      fx.emit("shot", {
        slot: projectiles.current.indexOf(projectile),
        barrel,
        weapon: request.weapon,
        team: request.team,
        source: request.source,
        fireRole: request.fireRole,
        origin: projectile.position.clone(),
        direction: projectile.velocity.clone().normalize(),
      });
    },
    clear() {
      for (const projectile of projectiles.current) {
        projectile.active = false;
      }
      fx.emit("clear", {});
    },
  }));

  useGameFrame((_, delta) => {
    const props = propsRef.current;
    if (props.paused) return;
    const currentArena = arenaRef.current;
    const context = stepContext.current;
    context.targets = props.targets.current ?? EMPTY_TARGETS;
    context.health = props.health;
    context.getHealth = props.getHealth;
    context.obstacles = currentArena.obstacles;
    context.listener = props.listener;

    stepProjectiles(projectiles.current, delta, context, currentArena.bound);
  }, "projectiles");

  return (
    <group name="projectiles">
      <EffectsHost projectiles={projectiles.current} paused={paused} />
    </group>
  );
}
