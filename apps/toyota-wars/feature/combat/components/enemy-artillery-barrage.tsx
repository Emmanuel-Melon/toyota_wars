// apps/toyota-wars/feature/combat/components/enemy-artillery-barrage.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import {
  calculateBallisticPitch,
  COMBAT_CONFIG,
  createFireRequest,
  solveWeaponAim,
  WEAPONS,
} from "@toyota/combat";
import { TEAM } from "@toyota/missions";
import { useGameFrame } from "@/render-loop";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import {
  useBattle,
  useProjectileSystem,
} from "@/store/battle/battle-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { useFxEvent } from "@/store/fx/fx-selectors";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import {
  ARTILLERY_BARRAGE_CONFIG,
  createArtilleryStrikePool,
  createPlayerDwellTracker,
  resetPlayerDwellTracker,
  scheduleType63Barrage,
  updatePlayerDwellTracker,
} from "@/lib/combat/artillery-barrage";

const MAX_SLOTS = ARTILLERY_BARRAGE_CONFIG.maxSlots;
const NORMAL_EPS = 0.6;
const WORLD_UP = new THREE.Vector3(0, 1, 0);
const _terrainNormal = new THREE.Vector3();
const _origin = new THREE.Vector3();
const _target = new THREE.Vector3();
const _quat = new THREE.Quaternion();

type WarningZoneRefs = {
  root: THREE.Group | null;
  outerRing: THREE.Mesh | null;
  fillDisc: THREE.Mesh | null;
  countdownDisc: THREE.Mesh | null;
  centerPip: THREE.Mesh | null;
};

/**
 * Orchestrates enemy Type 63 anti-camp artillery barrages against stationary or
 * lingering players and renders terrain-conforming red landing warning circles
 * with expanding impact countdown fills so the player can dodge before shells land.
 */
export function EnemyArtilleryBarrage() {
  const { phase } = useMissionFlow();
  const arena = useArenaRuntime();
  const { registry } = useBattle();
  const projectiles = useProjectileSystem();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();

  const phaseRef = useRef(phase);
  phaseRef.current = phase;

  const simTimeRef = useRef(0);
  const nextBarrageAllowedAtRef = useRef(4.0);
  const recentBarrageTimesRef = useRef<number[]>([]);
  const barrelCursorRef = useRef(0);
  const dwellRef = useRef(createPlayerDwellTracker());
  const slotsRef = useRef(createArtilleryStrikePool(MAX_SLOTS));
  const zoneRefs = useRef<WarningZoneRefs[]>(
    Array.from({ length: MAX_SLOTS }, () => ({
      root: null,
      outerRing: null,
      fillDisc: null,
      countdownDisc: null,
      centerPip: null,
    })),
  );

  // Shared unit geometries (horizontal XZ plane, scaled per slot radius)
  const geometries = useMemo(() => {
    const outerRing = new THREE.RingGeometry(0.92, 1.0, 48);
    outerRing.rotateX(-Math.PI / 2);

    const fillDisc = new THREE.CircleGeometry(1.0, 48);
    fillDisc.rotateX(-Math.PI / 2);

    const centerPip = new THREE.RingGeometry(0.055, 0.105, 24);
    centerPip.rotateX(-Math.PI / 2);

    return { outerRing, fillDisc, centerPip };
  }, []);

  // Per-slot lightweight materials for independent opacity/urgency pulsing
  const slotMaterials = useMemo(
    () =>
      Array.from({ length: MAX_SLOTS }, () => ({
        outerRing: new THREE.MeshBasicMaterial({
          color: "#ff2a1f",
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
        fillDisc: new THREE.MeshBasicMaterial({
          color: "#cc1414",
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        countdownDisc: new THREE.MeshBasicMaterial({
          color: "#ff441f",
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
        }),
        centerPip: new THREE.MeshBasicMaterial({
          color: "#ff7a33",
          transparent: true,
          opacity: 0,
          depthWrite: false,
          side: THREE.DoubleSide,
          toneMapped: false,
        }),
      })),
    [],
  );

  const clearAllSlots = () => {
    const slots = slotsRef.current;
    for (let i = 0; i < slots.length; i += 1) {
      slots[i].active = false;
      const refs = zoneRefs.current[i];
      if (refs?.root) refs.root.visible = false;
    }
    resetPlayerDwellTracker(dwellRef.current);
  };

  useEffect(() => {
    clearAllSlots();
    simTimeRef.current = 0;
    nextBarrageAllowedAtRef.current = 4.0;
    recentBarrageTimesRef.current.length = 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [arena]);

  useEffect(
    () => () => {
      geometries.outerRing.dispose();
      geometries.fillDisc.dispose();
      geometries.centerPip.dispose();
      for (let i = 0; i < slotMaterials.length; i += 1) {
        const m = slotMaterials[i];
        m.outerRing.dispose();
        m.fillDisc.dispose();
        m.countdownDisc.dispose();
        m.centerPip.dispose();
      }
    },
    [geometries, slotMaterials],
  );

  useFxEvent("clear", () => {
    clearAllSlots();
  });

  // 1. Weapons phase: monitor player camp/dwell, schedule salvos, fire real Type 63 shells
  useGameFrame((_, delta) => {
    const playerState = playerApi.getState();
    const { paused, destroyed, vehicleHalted, playerBody } = playerState;
    if (paused || phaseRef.current !== "gameplay") return;

    simTimeRef.current += delta;
    const now = simTimeRef.current;
    const slots = slotsRef.current;
    const { health, dyingUnits, contactLocked } = combatApi.getState();
    const weapon = WEAPONS.type63;

    // A. Detect stationary / lingering player and trigger an enemy Type 63 barrage
    if (!destroyed && !vehicleHalted && !contactLocked) {
      const camped = updatePlayerDwellTracker(
        dwellRef.current,
        playerBody.position.x,
        playerBody.position.z,
        delta,
      );

      // Prune barrage timestamps older than 60s to enforce max 2-3 barrages/min
      const recent = recentBarrageTimesRef.current;
      while (recent.length > 0 && now - recent[0] > 60) {
        recent.shift();
      }
      const underMinuteCap =
        recent.length < ARTILLERY_BARRAGE_CONFIG.maxBarragesPerMinute;

      if (camped && underMinuteCap && now >= nextBarrageAllowedAtRef.current) {
        // Find nearest living enemy Type 63 launcher within engagement range
        const enemies = registry.aiByTeam(TEAM.ENEMY);
        let bestUnit = null as (typeof enemies)[number] | null;
        let bestDistSq = weapon.engagementRange * weapon.engagementRange;

        for (let i = 0; i < enemies.length; i += 1) {
          const unit = enemies[i];
          if (unit.loadout?.weapon !== "type63") continue;
          const hp = health[unit.id] ?? COMBAT_CONFIG.MAX_HEALTH;
          if (hp <= 0 || dyingUnits[unit.id] === true) continue;
          const dx = unit.position.x - playerBody.position.x;
          const dz = unit.position.z - playerBody.position.z;
          const dSq = dx * dx + dz * dz;
          // Avoid point-blank artillery (must be at least 35m away)
          if (dSq < 35 * 35 || dSq > bestDistSq) continue;
          bestDistSq = dSq;
          bestUnit = unit;
        }

        if (bestUnit) {
          const { scheduledCount, finalImpactAt } = scheduleType63Barrage({
            slots,
            shooterId: bestUnit.id,
            shooterPos: bestUnit.position,
            centerX: playerBody.position.x,
            centerZ: playerBody.position.z,
            rocketSpeed: weapon.projectile.speed,
            nowSec: now,
            bound: arena.bound,
            terrain: arena.terrain,
            startBarrel: barrelCursorRef.current,
          });
          if (scheduledCount > 0) {
            barrelCursorRef.current =
              (barrelCursorRef.current + scheduledCount) % 12;
            dwellRef.current.dwellSeconds = 0;
            recentBarrageTimesRef.current.push(now);
            nextBarrageAllowedAtRef.current =
              finalImpactAt + ARTILLERY_BARRAGE_CONFIG.barrageCooldownSec;
          }
        }
      }
    } else if (destroyed) {
      resetPlayerDwellTracker(dwellRef.current);
    }

    // B. Step active barrage slots: play whistle, launch timed rockets, retire after impact
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (!slot.active) continue;

      if (!slot.fired) {
        const shooter = registry.get(slot.shooterId);
        const shooterHp = shooter
          ? (health[slot.shooterId] ?? COMBAT_CONFIG.MAX_HEALTH)
          : 0;
        // Cancel un-fired rockets if the player kills the Type 63 launcher in time!
        if (!shooter || shooterHp <= 0 || dyingUnits[slot.shooterId] === true) {
          slot.active = false;
          continue;
        }

        if (now >= slot.fireAt) {
          slot.fired = true;
          _origin.set(
            shooter.position.x,
            shooter.position.y + weapon.muzzle.height,
            shooter.position.z,
          );
          _target.set(slot.x, slot.y + 0.1, slot.z);

          const solution = solveWeaponAim("type63", _origin, _target);
          const pitch =
            solution?.pitch ??
            calculateBallisticPitch(
              _origin,
              _target,
              weapon.projectile.speed,
              weapon.projectile.gravity,
              weapon.projectile.drag,
            );
          const angle = solution
            ? Math.atan2(solution.launchDir.x, solution.launchDir.z)
            : Math.atan2(_target.x - _origin.x, _target.z - _origin.z);

          projectiles.current?.fire(
            createFireRequest(
              _origin,
              angle,
              TEAM.ENEMY,
              "type63",
              0.002, // tight accuracy so each rocket lands inside its warning circle
              pitch,
              1.0,
              undefined,
              "ai",
              slot.barrel,
              "primary",
            ),
          );
          combatApi.getState().recordEnemyFire(slot.shooterId);
        }
      } else if (now >= slot.impactAt + 0.22) {
        slot.active = false;
      }
    }
  }, "weapons");

  // 2. VFX phase: update terrain-conforming red landing warning circles (zero allocations)
  useGameFrame(() => {
    const now = simTimeRef.current;
    const slots = slotsRef.current;
    const terrain = arena.terrain;

    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      const refs = zoneRefs.current[i];
      const mats = slotMaterials[i];
      if (!refs?.root) continue;

      if (!slot.active) {
        refs.root.visible = false;
        continue;
      }

      const totalLead = Math.max(0.1, slot.impactAt - slot.createdAt);
      const progress = THREE.MathUtils.clamp(
        (now - slot.createdAt) / totalLead,
        0,
        1,
      );
      const timeLeft = Math.max(0, slot.impactAt - now);
      const postImpact = now > slot.impactAt;

      refs.root.visible = true;
      refs.root.position.set(slot.x, slot.y + 0.18, slot.z);

      // Align warning circle to local dune slope
      const hL = terrain.getHeight(slot.x - NORMAL_EPS, slot.z);
      const hR = terrain.getHeight(slot.x + NORMAL_EPS, slot.z);
      const hD = terrain.getHeight(slot.x, slot.z - NORMAL_EPS);
      const hU = terrain.getHeight(slot.x, slot.z + NORMAL_EPS);
      const invSpan = 1 / (2 * NORMAL_EPS);
      _terrainNormal
        .set(-(hR - hL) * invSpan, 1, -(hU - hD) * invSpan)
        .normalize();
      _quat.setFromUnitVectors(WORLD_UP, _terrainNormal);
      refs.root.quaternion.copy(_quat);

      // Fade in quickly on spawn, pulse urgently in the final 0.75s, flash out on impact
      const fadeIn = Math.min(1, (now - slot.createdAt) / 0.18);
      const fadeOut = postImpact
        ? Math.max(0, 1 - (now - slot.impactAt) / 0.22)
        : 1;
      const urgencyFreq = timeLeft < 0.75 ? 18 : 6;
      const pulse = 0.78 + 0.22 * Math.sin(now * urgencyFreq);
      const r = slot.radius;

      if (refs.outerRing) {
        refs.outerRing.scale.setScalar(r);
        mats.outerRing.opacity = 0.88 * fadeIn * fadeOut * pulse;
      }
      if (refs.fillDisc) {
        refs.fillDisc.scale.setScalar(r);
        mats.fillDisc.opacity = (0.14 + progress * 0.14) * fadeIn * fadeOut;
      }
      if (refs.countdownDisc) {
        // Inner ring grows smoothly from center -> outer border to show exact impact timing
        const innerScale = r * (0.04 + progress * 0.96);
        refs.countdownDisc.scale.setScalar(innerScale);
        mats.countdownDisc.opacity =
          (0.18 + progress * 0.28) * fadeIn * fadeOut * pulse;
      }
      if (refs.centerPip) {
        refs.centerPip.scale.setScalar(r);
        mats.centerPip.opacity = 0.9 * fadeIn * fadeOut * pulse;
      }
    }
  }, "vfx");

  return (
    <group name="fx:enemy-artillery-barrage">
      {slotMaterials.map((mats, index) => (
        <group
          key={`artillery-zone-${index}`}
          ref={(el) => {
            zoneRefs.current[index].root = el;
          }}
          visible={false}
        >
          <mesh
            ref={(el) => {
              zoneRefs.current[index].fillDisc = el;
            }}
            geometry={geometries.fillDisc}
            material={mats.fillDisc}
            frustumCulled={false}
            renderOrder={2}
          />
          <mesh
            ref={(el) => {
              zoneRefs.current[index].countdownDisc = el;
            }}
            geometry={geometries.fillDisc}
            material={mats.countdownDisc}
            position={[0, 0.02, 0]}
            frustumCulled={false}
            renderOrder={2}
          />
          <mesh
            ref={(el) => {
              zoneRefs.current[index].outerRing = el;
            }}
            geometry={geometries.outerRing}
            material={mats.outerRing}
            position={[0, 0.04, 0]}
            frustumCulled={false}
            renderOrder={3}
          />
          <mesh
            ref={(el) => {
              zoneRefs.current[index].centerPip = el;
            }}
            geometry={geometries.centerPip}
            material={mats.centerPip}
            position={[0, 0.05, 0]}
            frustumCulled={false}
            renderOrder={3}
          />
        </group>
      ))}
    </group>
  );
}
