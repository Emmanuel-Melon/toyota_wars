// apps/toyota-wars/lib/vehicles/wreck-profile.ts
import { hashUnitId } from "@/lib/vehicle-identity";

export type WreckArchetype =
  | "rolled_side"
  | "turret_popped"
  | "nose_crater"
  | "flipped_belly"
  | "wheel_blown_list";

export type WreckWheelKey = "FL" | "FR" | "RL" | "RR";

export type WreckWeaponMode = "hidden" | "detached" | "crooked";

export interface WreckProfile {
  readonly archetype: WreckArchetype;
  readonly seed: number;
  /** Which lateral side the wreck rolls/tilts toward (-1 left, +1 right). */
  readonly sideSign: -1 | 1;
  /** Clear side opposite rollover/tumbled weapon for ammo/repair salvage drops. */
  readonly salvageSide: -1 | 1;
  /** Lateral distance (m) from wreck center to drop salvage clear of flames. */
  readonly salvageOffsetMeters: number;
  /** Longitudinal jitter (m) for salvage crate placement beside the wreck. */
  readonly salvageForwardMeters: number;
  /** Charred material tone index (0 = soot-black, 1 = charcoal, 2 = scorched-rust). */
  readonly wreckTone: 0 | 1 | 2;
  /** Whether the whole chassis + wheels roll together (rollovers/flips). */
  readonly rollWholeChassis: boolean;
  /** Final chassis pitch (rad). */
  readonly pitch: number;
  /** Final chassis roll (rad). */
  readonly roll: number;
  /** Final chassis yaw skid/spin offset (rad). */
  readonly yaw: number;
  /** Vertical offset (negative sinks into sand, positive lifts inverted roof). */
  readonly offsetY: number;
  /** Horizontal slide offset in local space during collapse. */
  readonly driftX: number;
  readonly driftZ: number;
  /** Peak vertical hop during the initial blast impulse. */
  readonly blastHop: number;
  readonly phase: number;
  /** Wheels blown off the axles during destruction. */
  readonly detachedWheels: readonly WreckWheelKey[];
  /** How the bed weapon behaves after destruction. */
  readonly weaponMode: WreckWeaponMode;
  /** Target local offset/rotation for detached weapon resting beside the truck. */
  readonly weaponDetachOffset: readonly [number, number, number];
  readonly weaponDetachRotation: readonly [number, number, number];
  /** Crooked resting turret angles when weapon stays on the bed. */
  readonly crookedTurretYaw: number;
  readonly crookedTurretPitch: number;
  /** Local-space [x, y, z] burn anchors emitting flames & towering black smoke. */
  readonly fireAnchors: readonly (readonly [number, number, number])[];
  /** Smoke plume intensity scale (0.9 - 1.25). */
  readonly smokeScale: number;
}

const ARCHETYPES: readonly WreckArchetype[] = [
  "rolled_side",
  "turret_popped",
  "nose_crater",
  "flipped_belly",
  "wheel_blown_list",
];

function fract(v: number): number {
  return v - Math.floor(v);
}

/**
 * Deterministic destruction variation derived from a vehicle's unitId so the
 * visual wreck, blown wheels, detached weapon, towering fire/smoke anchors,
 * and side-offset salvage drop all agree without shared mutable state.
 */
export function getWreckProfile(unitId: string): WreckProfile {
  const seed = hashUnitId(unitId);
  const r1 = fract(seed * 7.31 + 0.13);
  const r2 = fract(seed * 13.73 + 0.41);
  const r3 = fract(seed * 23.17 + 0.79);

  const archetypeIndex = Math.floor(seed * ARCHETYPES.length) % ARCHETYPES.length;
  const archetype = ARCHETYPES[archetypeIndex];
  const sideSign: -1 | 1 = r1 < 0.5 ? -1 : 1;
  const salvageSide: -1 | 1 = sideSign === 1 ? -1 : 1;
  const wreckTone = (Math.floor(r2 * 3) % 3) as 0 | 1 | 2;
  const phase = seed * Math.PI * 2;
  const salvageForwardMeters = (r3 - 0.5) * 2.4;

  switch (archetype) {
    case "rolled_side":
      return {
        archetype,
        seed,
        sideSign,
        salvageSide,
        salvageOffsetMeters: 5.4,
        salvageForwardMeters,
        wreckTone,
        rollWholeChassis: true,
        pitch: (r2 - 0.5) * 0.14,
        roll: sideSign * (1.38 + r3 * 0.18), // ~79-89 deg onto side
        yaw: sideSign * (0.28 + r2 * 0.35),
        offsetY: 0.36,
        driftX: sideSign * (0.65 + r3 * 0.45),
        driftZ: (r2 - 0.5) * 0.5,
        blastHop: 0.55,
        phase,
        detachedWheels: sideSign > 0 ? ["FR"] : ["FL"],
        weaponMode: "hidden",
        weaponDetachOffset: [0, 0, 0],
        weaponDetachRotation: [0, 0, 0],
        crookedTurretYaw: 0,
        crookedTurretPitch: 0,
        fireAnchors: [
          [sideSign * 0.35, 0.85, 0.8],
          [sideSign * 0.2, 0.75, -0.75],
        ],
        smokeScale: 1.05 + r3 * 0.2,
      };

    case "turret_popped":
      return {
        archetype,
        seed,
        sideSign,
        salvageSide,
        salvageOffsetMeters: 5.6,
        salvageForwardMeters,
        wreckTone,
        rollWholeChassis: false,
        pitch: -0.06 + r2 * 0.18,
        roll: sideSign * (0.14 + r3 * 0.16),
        yaw: sideSign * (0.12 + r1 * 0.24),
        offsetY: -0.26,
        driftX: (r2 - 0.5) * 0.35,
        driftZ: -0.35,
        blastHop: 0.32,
        phase,
        detachedWheels: r3 > 0.5 ? ["RL"] : ["RR"],
        weaponMode: "detached",
        // Thrown off the truck bed onto the sand on `sideSign` (opposite salvageSide)
        weaponDetachOffset: [sideSign * (2.5 + r2 * 0.8), -0.62, -0.9 - r3 * 0.9],
        weaponDetachRotation: [0.55 + r2 * 0.4, sideSign * (0.9 + r3 * 1.1), sideSign * 1.15],
        crookedTurretYaw: 0,
        crookedTurretPitch: 0,
        fireAnchors: [
          [0, 1.05, -1.05], // Roaring bed ammo cook-off
          [0, 0.9, 0.65],
        ],
        smokeScale: 1.12 + r2 * 0.18,
      };

    case "nose_crater":
      return {
        archetype,
        seed,
        sideSign,
        salvageSide,
        salvageOffsetMeters: 5.2,
        salvageForwardMeters,
        wreckTone,
        rollWholeChassis: false,
        pitch: 0.34 + r2 * 0.14, // Nose buried into sand, rear kicked up
        roll: sideSign * (0.18 + r3 * 0.16),
        yaw: sideSign * (0.2 + r1 * 0.3),
        offsetY: -0.34,
        driftX: sideSign * 0.25,
        driftZ: 0.45,
        blastHop: 0.42,
        phase,
        detachedWheels: ["FL", "FR"],
        weaponMode: "crooked",
        weaponDetachOffset: [0, 0, 0],
        weaponDetachRotation: [0, 0, 0],
        crookedTurretYaw: sideSign * (0.7 + r2 * 1.2),
        crookedTurretPitch: 0.38,
        fireAnchors: [
          [0, 0.72, 1.55], // Raging engine-bay blaze
          [0, 0.95, 0.3],
        ],
        smokeScale: 1.0 + r3 * 0.18,
      };

    case "flipped_belly":
      return {
        archetype,
        seed,
        sideSign,
        salvageSide,
        salvageOffsetMeters: 5.6,
        salvageForwardMeters,
        wreckTone,
        rollWholeChassis: true,
        pitch: (r2 - 0.5) * 0.16,
        roll: sideSign * (2.78 + r3 * 0.22), // ~160-172 deg inverted turtle
        yaw: sideSign * (0.45 + r2 * 0.55),
        offsetY: 0.88,
        driftX: sideSign * (0.85 + r2 * 0.5),
        driftZ: (r3 - 0.5) * 0.7,
        blastHop: 1.1,
        phase,
        detachedWheels: r2 > 0.5 ? ["FL", "RR"] : ["FR"],
        weaponMode: "hidden",
        weaponDetachOffset: [0, 0, 0],
        weaponDetachRotation: [0, 0, 0],
        crookedTurretYaw: 0,
        crookedTurretPitch: 0,
        fireAnchors: [
          [0, 0.65, 0.55],
          [sideSign * 0.3, 0.65, -0.85],
        ],
        smokeScale: 1.15 + r2 * 0.15,
      };

    case "wheel_blown_list":
    default:
      return {
        archetype: "wheel_blown_list",
        seed,
        sideSign,
        salvageSide,
        salvageOffsetMeters: 5.2,
        salvageForwardMeters,
        wreckTone,
        rollWholeChassis: false,
        pitch: -0.14 + r3 * 0.24,
        roll: sideSign * (0.42 + r2 * 0.18), // Slumped hard onto blown axle side
        yaw: sideSign * (0.42 + r1 * 0.45), // Skidded sideways
        offsetY: -0.28,
        driftX: sideSign * 0.4,
        driftZ: (r2 - 0.5) * 0.4,
        blastHop: 0.28,
        phase,
        detachedWheels: sideSign > 0 ? ["FR", "RR"] : ["FL", "RL"],
        weaponMode: "crooked",
        weaponDetachOffset: [0, 0, 0],
        weaponDetachRotation: [0, 0, 0],
        crookedTurretYaw: sideSign * (1.1 + r3 * 1.4),
        crookedTurretPitch: -0.28,
        fireAnchors: [
          [sideSign * 0.25, 0.85, 1.15],
          [-sideSign * 0.15, 0.95, -0.8],
        ],
        smokeScale: 0.95 + r2 * 0.22,
      };
  }
}
