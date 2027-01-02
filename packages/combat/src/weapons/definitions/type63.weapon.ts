import type { WeaponConfig } from "../weapon.types";

/**
 * Type 63 107mm Multiple Rocket Launcher (12-tube, 3x4 bank).
 * Real-life salvo duration: 12 rockets in 7-9 seconds (~0.62s ripple cadence),
 * ~12.5m lethal HE-Frag blast radius.
 */
export const type63Weapon: WeaponConfig = {
  id: "type63",
  label: "Type 63",
  mechanism: "rocket",
  directSuppression: 0.35,
  indirectFirepower: 0.95,
  preferredRange: 2200,
  engagementRange: 2000,
  aimTargetHeight: 1.25,
  cooldown: 0.62,
  spread: 0.011,
  recoil: 3.8,
  ammoCost: 1,
  ammo: {
    // 12-tube rocket bank (1 salvo loaded) + 2 full reload salvos in reserve (36 total)
    magSize: 12,
    reserveCapacity: 24,
    reloadSeconds: 4.5,
    pickupRefill: 6,
    heatPerShot: 0.06,
    heatDecayPerSec: 0.32,
    overheatRecover: 0.5,
  },
  muzzle: {
    height: 1.0,
    forwardOffset: 2.8,
  },
  // 12 launch tubes arranged in 3 rows x 4 columns
  muzzles: [
    { right: 0.27, up: 0.26 },
    { right: 0.09, up: 0.26 },
    { right: -0.09, up: 0.26 },
    { right: -0.27, up: 0.26 },
    { right: 0.27, up: 0.08 },
    { right: 0.09, up: 0.08 },
    { right: -0.09, up: 0.08 },
    { right: -0.27, up: 0.08 },
    { right: 0.27, up: -0.1 },
    { right: 0.09, up: -0.1 },
    { right: -0.09, up: -0.1 },
    { right: -0.27, up: -0.1 },
  ],
  projectile: {
    speed: 700,
    life: 3.6,
    gravity: 4.5,
    drag: 0.01,
    hitRadius: 3.0,
    damage: 75,
  },
  audio: {
    kind: "sample",
    src: "/audio/type63.mp3",
    fallback: "rocket",
  },
  fx: {
    tracer: {
      every: 1,
      length: 11,
      width: 0.42,
      igniteDist: 0,
      burnTime: 6,
      color: "#ffb347",
    },
    casing: null,
    muzzleFlash: {
      size: 1.65,
      duration: 0.22,
      color: "#ff661f",
    },
    explosion: {
      scale: 2.1,
      color: "#ff8c2b",
      fireDuration: 1.15,
      smoke: {
        lifetime: 7.5,
        radius: 11,
        height: 18,
      },
    },
  },
  visual: {
    mount: "rocketPod",
    projectile: { size: 0.34, color: "#ff8a3d", emissive: "#ff3b00" },
  },
  explosion: {
    radius: 16,
    triggerRadius: 10,
    damage: 75,
    minDamageRatio: 0.32,
    friendlyFire: false,
  },
};
