// apps/toyota-wars/feature/weapons/components/player-weapon.tsx
"use client";

import { useThree } from "@react-three/fiber";
import { useEffect, useRef } from "react";
import { useGameFrame } from "@/render-loop";
import * as THREE from "three";
import {
  AutoAimingStrategy,
  aimHeading,
  calculateBallisticPitch,
  calculatePredictedIntercept,
  createFireRequest,
  hasLineOfSight,
  solveWeaponAim,
  DefaultWeaponExecutor,
  readMuzzleTransform,
  Weapon,
  WeaponBloomSystem,
  type EnemyTarget,
} from "@toyota/combat";
import { AGENT_CONFIG } from "@/lib/agents/agent-runtime.config";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import type { Obstacle } from "@/lib/movement/movement.types";

import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import {
  usePlayerActions,
  usePlayerAim,
  usePlayerDamage,
  usePlayerFrameRefs,
  usePlayerGates,
  usePlayerIdentity,
} from "@/store/player/player-selectors";
import { useEnemies } from "@/store/targets/targets-selectors";
import {
  useBattle,
  useProjectileSystem,
} from "@/store/battle/battle-selectors";
import { kickRecoil } from "@/feature/vehciles/hooks/use-wreck-visual";
import { FIRE_KEY_CODE } from "@/feature/controls/keyboard-bindings";
import { useTutorialFireGate } from "@/store/tutorial/tutorial-gates-selectors";
import { useRoamActive } from "@/store/camera-mode/camera-mode-selectors";

/** Brief hold after destroying a locked target so the turret centers forward before switching. */
const TARGET_SWITCH_COOLDOWN_SEC = 0.75;

export function PlayerWeapon() {
  const { playerWeapon } = usePlayerIdentity();
  const {
    aimRef,
    aimTargetRef,
    playerAimController,
    celebrationRef,
    recoilRef,
    muzzleRef,
    firingRef,
    playerAmmo,
  } = usePlayerFrameRefs();
  const { playerControlsLocked, destroyed } = usePlayerGates();
  const { playerDamageEffects } = usePlayerDamage();
  const { aimMode, setAimMode } = usePlayerAim();
  const { spendAmmo, startReload } = usePlayerActions();
  const playerApi = usePlayerStoreApi();

  const { phase } = useMissionFlow();
  const combatApi = useCombatStoreApi();
  const enemies = useEnemies();
  const arena = useArenaRuntime();
  const { camera } = useThree();
  const projectiles = useProjectileSystem();
  const { registry } = useBattle();
  const { canFire, reportShot } = useTutorialFireGate();
  const roamActive = useRoamActive();
  const controlsLockedRef = useRef(playerControlsLocked);
  const destroyedRef = useRef(destroyed);
  const weaponDisabledRef = useRef(playerDamageEffects.weaponDisabled);
  const roamActiveRef = useRef(roamActive);
  const weapon = useRef(new Weapon(playerWeapon.cooldown));
  const bloom = useRef(new WeaponBloomSystem());
  const executor = useRef(
    new DefaultWeaponExecutor(
      weapon.current,
      {
        range: playerWeapon.engagementRange,
        alignmentToleranceRad: AGENT_CONFIG.defaultMaxAngleOffsetRad,
      },
      new AutoAimingStrategy(),
    ),
  );
  const targetPoint = useRef(new THREE.Vector3());
  const aimPoint = useRef(new THREE.Vector3());
  const targetVelocity = useRef(new THREE.Vector3());
  const designatedPoint = useRef(new THREE.Vector3());
  const shotOrigin = useRef(new THREE.Vector3());
  const muzzlePosition = useRef(new THREE.Vector3());
  const muzzleDirection = useRef(new THREE.Vector3());
  const enemyProbe = useRef(new THREE.Vector3());
  const visibleEnemiesRef = useRef<EnemyTarget[]>([]);
  const lastLockedTargetIdRef = useRef<string | null>(null);
  const targetSwitchCooldownRef = useRef(0);
  const nextBarrelRef = useRef(0);

  useEffect(() => {
    controlsLockedRef.current = playerControlsLocked;
    if (playerControlsLocked) firingRef.current = false;
  }, [playerControlsLocked]);

  useEffect(() => {
    destroyedRef.current = destroyed;
    if (destroyed) firingRef.current = false;
  }, [destroyed]);

  useEffect(() => {
    weaponDisabledRef.current = playerDamageEffects.weaponDisabled;
    if (playerDamageEffects.weaponDisabled) firingRef.current = false;
  }, [playerDamageEffects.weaponDisabled]);

  useEffect(() => {
    roamActiveRef.current = roamActive;
    if (roamActive) firingRef.current = false;
  }, [firingRef, roamActive]);

  useEffect(() => {
    weapon.current = new Weapon(playerWeapon.cooldown);
    bloom.current = new WeaponBloomSystem();
    executor.current = new DefaultWeaponExecutor(
      weapon.current,
      {
        range: playerWeapon.engagementRange,
        alignmentToleranceRad: AGENT_CONFIG.defaultMaxAngleOffsetRad,
      },
      new AutoAimingStrategy(),
    );
    nextBarrelRef.current = 0;
    lastLockedTargetIdRef.current = null;
    targetSwitchCooldownRef.current = 0;
    celebrationRef.current.reset();
  }, [
    arena,
    celebrationRef,
    playerWeapon.cooldown,
    playerWeapon.engagementRange,
    playerWeapon.id,
  ]);

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.code === FIRE_KEY_CODE) {
        if (roamActiveRef.current) return;
        event.preventDefault();
        if (
          !canFire ||
          controlsLockedRef.current ||
          destroyedRef.current ||
          weaponDisabledRef.current
        ) {
          return;
        }
        firingRef.current = true;
      }
      if (
        event.code === "KeyM" &&
        phase === "gameplay" &&
        !roamActiveRef.current
      ) {
        setAimMode(aimMode === "auto" ? "manual" : "auto");
      }
      if (
        event.code === "KeyR" &&
        phase === "gameplay" &&
        !roamActiveRef.current
      ) {
        startReload();
      }
    };
    const handleKeyUp = (event: KeyboardEvent) => {
      if (event.code === FIRE_KEY_CODE) firingRef.current = false;
    };
    const handleBlur = () => {
      firingRef.current = false;
    };
    const handleVisibility = () => {
      if (document.hidden) firingRef.current = false;
    };
    window.addEventListener("keydown", handleKeyDown);
    window.addEventListener("keyup", handleKeyUp);
    window.addEventListener("blur", handleBlur);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("keydown", handleKeyDown);
      window.removeEventListener("keyup", handleKeyUp);
      window.removeEventListener("blur", handleBlur);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [aimMode, canFire, phase, setAimMode, startReload]);

  useGameFrame((_, delta) => {
    weapon.current.tick(delta);
    const state = playerApi.getState();
    const { playerBody: body } = state;
    const contactLocked = combatApi.getState().contactLocked;
    const canAct =
      canFire &&
      !playerControlsLocked &&
      !playerDamageEffects.weaponDisabled &&
      !contactLocked;

    if (!canAct) {
      firingRef.current = false;
      state.tickWeaponState(delta, false);
      if (contactLocked) {
        playerAimController.current.clearTarget();
        aimTargetRef.current = null;
        lastLockedTargetIdRef.current = null;
        targetSwitchCooldownRef.current = 0;
      }
      return;
    }

    // Detect when the currently locked target is destroyed: drop lock, return
    // turret smoothly toward the front, and pause briefly before switching.
    if (aimMode === "auto") {
      const prevLockedId = lastLockedTargetIdRef.current;
      if (prevLockedId !== null) {
        const stillAlive =
          registry.get(prevLockedId) !== undefined &&
          enemies.some((enemy) => enemy.id === prevLockedId);
        if (!stillAlive) {
          lastLockedTargetIdRef.current = null;
          targetSwitchCooldownRef.current = TARGET_SWITCH_COOLDOWN_SEC;
          playerAimController.current.clearTarget();
          aimTargetRef.current = null;
        }
      }

      if (targetSwitchCooldownRef.current > 0) {
        targetSwitchCooldownRef.current = Math.max(
          0,
          targetSwitchCooldownRef.current - delta,
        );
        state.tickWeaponState(delta, false);
        const ws = playerApi.getState();
        if (playerAmmo.current <= 0 && !ws.reloading) {
          state.startReload();
        }
        bloom.current.update(delta, false);
        playerAimController.current.clearTarget();
        aimTargetRef.current = null;
        return;
      }
    } else {
      lastLockedTargetIdRef.current = null;
      targetSwitchCooldownRef.current = 0;
    }

    state.tickWeaponState(delta, firingRef.current);
    const weaponState = playerApi.getState();
    if (weaponState.reloading || weaponState.overheated) {
      firingRef.current = false;
    }
    if (playerAmmo.current <= 0 && !weaponState.reloading) {
      state.startReload();
    }

    bloom.current.update(delta, firingRef.current);

    const origin = shotOrigin.current.copy(body.position);
    const takeBarrel = () => {
      const count = playerWeapon.muzzles?.length ?? 1;
      const barrel = nextBarrelRef.current % count;
      nextBarrelRef.current = (barrel + 1) % count;
      return barrel;
    };
    const spreadFor = (
      fireOrigin: Readonly<THREE.Vector3>,
      speed: number,
      spreadScale: number,
    ): number => {
      const shotDistance = Math.max(1, fireOrigin.distanceTo(aimPoint.current));
      const precisionSpread = Math.max(
        0.0004,
        (playerWeapon.projectile.hitRadius * 0.75) / shotDistance,
      );
      const rawSpread = bloom.current.getSpreadAngle(
        speed,
        playerWeapon.spread * spreadScale,
      );
      return Math.min(rawSpread, precisionSpread);
    };
    const fireAtTarget = (
      speed: number,
      spreadScale: number,
      barrel: number,
    ): boolean => {
      if (!projectiles.current) return false;
      if (origin.distanceTo(aimPoint.current) > executor.current.getRange()) {
        return false;
      }
      const horizontal = Math.hypot(
        aimPoint.current.x - origin.x,
        aimPoint.current.z - origin.z,
      );
      const solution = solveWeaponAim(
        playerWeapon.id,
        origin,
        targetPoint.current,
        targetVelocity.current,
      );
      const pitch =
        solution?.pitch ??
        (horizontal > 1e-6
          ? calculateBallisticPitch(
              origin,
              aimPoint.current,
              playerWeapon.projectile.speed,
              playerWeapon.projectile.gravity,
              playerWeapon.projectile.drag ?? 0,
            )
          : 0);
      const angle = solution
        ? Math.atan2(solution.launchDir.x, solution.launchDir.z)
        : aimHeading(origin, aimPoint.current);
      projectiles.current.fire(
        createFireRequest(
          origin,
          angle,
          "ally",
          playerWeapon.id,
          spreadFor(origin, speed, spreadScale),
          pitch,
          undefined,
          undefined,
          "player",
          barrel,
        ),
      );
      kickRecoil(recoilRef, playerWeapon.recoil, barrel);
      return true;
    };

    const fireFromMuzzle = (
      speed: number,
      spreadScale: number,
      barrel: number,
    ): boolean => {
      if (
        !projectiles.current ||
        !readMuzzleTransform(
          muzzleRef.current,
          muzzlePosition.current,
          muzzleDirection.current,
        )
      ) {
        return false;
      }
      const origin = muzzlePosition.current;
      if (origin.distanceTo(aimPoint.current) > executor.current.getRange()) {
        return false;
      }
      const solution = solveWeaponAim(
        playerWeapon.id,
        origin,
        targetPoint.current,
        targetVelocity.current,
      );
      const direction = solution?.launchDir ?? muzzleDirection.current;
      const pitch =
        solution?.pitch ?? Math.asin(THREE.MathUtils.clamp(direction.y, -1, 1));
      const spread = spreadFor(origin, speed, spreadScale);
      projectiles.current.fire(
        createFireRequest(
          origin,
          Math.atan2(direction.x, direction.z),
          "ally",
          playerWeapon.id,
          spread,
          pitch,
          undefined,
          { position: origin, direction },
          "player",
          barrel,
        ),
      );
      kickRecoil(recoilRef, playerWeapon.recoil, barrel);
      return true;
    };

    const { fireDesignation } = combatApi.getState();
    const range = executor.current.getRange();
    const canSeePoint = (point: THREE.Vector3): boolean => {
      if (origin.distanceTo(point) > range) return false;
      return hasLineOfSight(
        origin,
        point,
        arena.obstacles as readonly Obstacle[],
      );
    };

    const designatedTargetId = (() => {
      if (!fireDesignation?.targetId) return null;
      const unit = registry.get(fireDesignation.targetId);
      if (!unit) return null;
      return canSeePoint(unit.position) ? fireDesignation.targetId : null;
    })();

    const aiTargetPosition =
      fireDesignation && !fireDesignation.targetId
        ? designatedPoint.current.set(
            fireDesignation.point.x,
            arena.terrain.getHeight(
              fireDesignation.point.x,
              fireDesignation.point.z,
            ) + playerWeapon.aimTargetHeight,
            fireDesignation.point.z,
          )
        : null;
    const visibleAiTarget =
      aiTargetPosition && canSeePoint(aiTargetPosition)
        ? aiTargetPosition
        : null;

    const visibleEnemies = visibleEnemiesRef.current;
    visibleEnemies.length = 0;
    if (aimMode === "auto") {
      const probe = enemyProbe.current;
      for (let i = 0; i < enemies.length; i += 1) {
        const enemy = enemies[i];
        probe.set(enemy.position[0], enemy.position[1], enemy.position[2]);
        if (canSeePoint(probe)) {
          visibleEnemies.push(enemy);
        }
      }
    }

    playerAimController.current.updateTarget(
      camera,
      aimRef.current,
      origin,
      body.heading,
      aimMode === "auto" ? visibleAiTarget : aiTargetPosition,
      playerWeapon.aimTargetHeight,
      targetPoint.current,
      visibleEnemies,
      designatedTargetId,
      playerWeapon,
      executor.current,
    );

    const targetId =
      playerAimController.current.getTargetId() ?? designatedTargetId;
    const targetUnit = targetId ? registry.get(targetId) : undefined;
    lastLockedTargetIdRef.current =
      aimMode === "auto" && targetUnit ? targetId : null;
    if (targetUnit) {
      targetVelocity.current.set(
        Math.sin(targetUnit.body.heading) * targetUnit.body.speed,
        0,
        Math.cos(targetUnit.body.heading) * targetUnit.body.speed,
      );
    } else {
      targetVelocity.current.set(0, 0, 0);
    }

    const hasAimTarget =
      aimMode === "manual" ||
      targetUnit !== undefined ||
      visibleAiTarget !== null;

    if (hasAimTarget) {
      calculatePredictedIntercept(
        origin,
        targetPoint.current,
        targetVelocity.current,
        playerWeapon.projectile.speed,
        aimPoint.current,
        playerWeapon.projectile.gravity,
        3,
      );
      aimTargetRef.current = aimPoint.current;
    } else {
      aimTargetRef.current = null;
    }

    const ws = playerApi.getState();
    if (
      firingRef.current &&
      !ws.reloading &&
      !ws.overheated &&
      playerAmmo.current >= playerWeapon.ammoCost &&
      weapon.current.tryFire()
    ) {
      bloom.current.registerShot();
      const barrel = takeBarrel();
      const fired =
        fireFromMuzzle(body.speed, 1, barrel) ||
        fireAtTarget(body.speed, 1, barrel);
      if (fired && spendAmmo(playerWeapon.ammoCost)) {
        reportShot();
      }
    }
  }, "weapons");

  return null;
}
