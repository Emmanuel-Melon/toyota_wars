import * as THREE from "three";
import type { WeaponId } from "../weapons/weapon.types";
import { AimRequest, AimSolution } from "./ballistics.types";
import { ballisticsDispatcher, WEAPON_BALLISTICS } from "./weapon-profiles";

export * from "./ballistics.types";
export * from "./travel-time";
export * from "./spread";
export * from "./lead-intercept";
export * from "./aim-compensation";
export * from "./arc3d-solver";
export * from "./stepped3d-solver";
export * from "./ballistics-dispatcher";
export * from "./weapon-profiles";

export function solveWeaponAim(
  weaponId: WeaponId,
  origin: Readonly<THREE.Vector3>,
  targetPos: Readonly<THREE.Vector3>,
  targetVelocity?: Readonly<THREE.Vector3>,
): AimSolution | null {
  const config = WEAPON_BALLISTICS[weaponId];
  if (!config) return null;

  const request: AimRequest = {
    origin,
    targetPos,
    targetVelocity,
    config,
  };
  return ballisticsDispatcher.solveAim(request);
}

export function solveWeaponFiringDirection(
  weaponId: WeaponId,
  origin: Readonly<THREE.Vector3>,
  targetPos: Readonly<THREE.Vector3>,
  outDir: THREE.Vector3,
  targetVelocity?: Readonly<THREE.Vector3>,
  random: () => number = Math.random,
): THREE.Vector3 | null {
  const config = WEAPON_BALLISTICS[weaponId];
  if (!config) return null;

  return ballisticsDispatcher.solveFiringDirection(
    { origin, targetPos, targetVelocity, config },
    outDir,
    random,
  );
}