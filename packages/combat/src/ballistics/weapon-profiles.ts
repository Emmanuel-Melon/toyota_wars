import * as THREE from "three";
import { WEAPONS } from "../weapons/weapon.config";
import type { WeaponId } from "../weapons/weapon.types";
import { BallisticsDispatcher } from "./ballistics-dispatcher";
import type { WeaponBallisticsConfig } from "./ballistics.types";

function directFireProfile(id: "dshk" | "zu23"): WeaponBallisticsConfig {
  const weapon = WEAPONS[id];
  return {
    mode: "flat-iterative",
    muzzleSpeed: weapon.projectile.speed,
    gravity: weapon.projectile.gravity,
    drag: weapon.projectile.drag,
    spreadAngle: weapon.spread,
    maxFlightTime: weapon.projectile.life,
  };
}

export const WEAPON_BALLISTICS: Record<WeaponId, WeaponBallisticsConfig> = {
  dshk: directFireProfile("dshk"),
  zu23: directFireProfile("zu23"),
  type63: {
    mode: "stepped-3d",
    muzzleSpeed: WEAPONS.type63.projectile.speed,
    gravity: WEAPONS.type63.projectile.gravity,
    drag: WEAPONS.type63.projectile.drag,
    spreadAngle: WEAPONS.type63.spread,
    maxFlightTime: WEAPONS.type63.projectile.life,
    arcBranch: "high",
    minPitch: 0,
    maxPitch: THREE.MathUtils.degToRad(57),
    stepped: {
      timeStep: 0.025,
      maxSimTime: WEAPONS.type63.projectile.life,
      hitTolerance: WEAPONS.type63.projectile.hitRadius,
    },
  },
};

export const ballisticsDispatcher = new BallisticsDispatcher();
