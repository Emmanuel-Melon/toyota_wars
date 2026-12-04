import type { WeaponId } from "@toyota/combat";

export type VisionProfile = {
  range: number;
  halfFovRad: number;
  closeRange: number;
  memoryMs: number;
};

const DEGREES = Math.PI / 180;

export const VISION_PROFILES: Record<WeaponId, VisionProfile> = {
  dshk: {
    range: 450,
    halfFovRad: 60 * DEGREES,
    closeRange: 80,
    memoryMs: 6000,
  },
  zu23: {
    range: 550,
    halfFovRad: 60 * DEGREES,
    closeRange: 80,
    memoryMs: 6000,
  },
  type63: {
    range: 700,
    halfFovRad: 50 * DEGREES,
    closeRange: 80,
    memoryMs: 6000,
  },
};

export const DEFAULT_VISION_PROFILE = VISION_PROFILES.dshk;

export function visionProfileForWeapon(
  weaponId: WeaponId | undefined,
): VisionProfile {
  return weaponId ? VISION_PROFILES[weaponId] : DEFAULT_VISION_PROFILE;
}
