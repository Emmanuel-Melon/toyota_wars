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

export type WreckBurnArchetype =
  | "oil_inferno"
  | "smoldering_hulk"
  | "ammo_cookoff"
  | "engine_vent"
  | "ash_steamer"
  | "guttering_embers";

export interface WreckBurnProfile {
  readonly archetype: WreckBurnArchetype;
  /** Number of fire anchors from `fireAnchors` actively emitting (1 = primary only, 2 = all). */
  readonly activeAnchorCount: 1 | 2;
  /** Smoke plume behavior. */
  readonly smokeEmitIntervalSec: number;
  readonly smokeLifeSec: number;
  readonly smokeRiseSpeed: number;
  readonly smokeBuoyancy: number;
  readonly smokeBaseSize: number;
  readonly smokeExpand: number;
  readonly smokeWindMul: number;
  readonly smokeSway: number;
  /** 0 = pale dusty ash/steam, 0.5 = dark charcoal gray, 1.0 = soot-black oil. */
  readonly smokeDarkness: number;
  /** Peak opacity of smoke puffs (0..1). */
  readonly smokeOpacity: number;
  /** Strength of fiery underglow on lower smoke puffs (0..1). */
  readonly smokeUnderglow: number;
  /** Flame behavior (`fireIntensity === 0` disables flames). */
  readonly fireIntensity: number;
  readonly fireEmitIntervalSec: number;
  readonly fireSize: number;
  readonly fireRiseSpeed: number;
  readonly fireLifeSec: number;
  /** 0 = deep crimson, 0.5 = classic orange, 1.0 = hot yellow-white. */
  readonly fireHeat: number;
  /** Flame height-to-width stretch multiplier. */
  readonly fireAspect: number;
  readonly fireWindLean: number;
  /** Rising cinders/sparks (`emberEmitIntervalSec <= 0` disables embers). */
  readonly emberEmitIntervalSec: number;
  readonly emberSize: number;
  readonly emberSpeed: number;
  /** Burn lifecycle & dynamic modulation. */
  readonly roarDurationSec: number;
  /** Fire multiplier after `roarDurationSec` (0 = flames die out). */
  readonly smolderFireFactor: number;
  /** Smoke size/rate multiplier after `roarDurationSec`. */
  readonly smolderSmokeFactor: number;
  /** Slow guttering pulse modulation (0 = steady, >0 = pulsing waves). */
  readonly pulseDepth: number;
  readonly pulseRateHz: number;
  /** Periodic ammo/fuel flare-ups (`flareIntervalSec <= 0` disables flares). */
  readonly flareIntervalSec: number;
  readonly flareStrength: number;
  /** Dynamic fire PointLight (`lightIntensity <= 0` disables light). */
  readonly lightIntensity: number;
  readonly lightColor: string;
}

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
  /** Deterministic fire, smoke, ember, and lighting variation for this wreck. */
  readonly burn: WreckBurnProfile;
}

const ARCHETYPES: readonly WreckArchetype[] = [
  "rolled_side",
  "turret_popped",
  "nose_crater",
  "flipped_belly",
  "wheel_blown_list",
];

const BURN_ARCHETYPES: readonly WreckBurnArchetype[] = [
  "oil_inferno",
  "smoldering_hulk",
  "ammo_cookoff",
  "engine_vent",
  "ash_steamer",
  "guttering_embers",
];

function fract(v: number): number {
  return v - Math.floor(v);
}

/**
 * Deterministic fire & smoke burn variation decorrelated from the physical
 * wreck archetype so every destroyed vehicle can combine any pose with any
 * burn behavior (towering oil inferno, low smoldering hulk, ammo cook-off,
 * focused engine vent, pale ash steamer, or guttering embers).
 */
function buildBurnProfile(seed: number): WreckBurnProfile {
  const r4 = fract(seed * 37.91 + 0.29);
  const r5 = fract(seed * 53.47 + 0.61);
  const r6 = fract(seed * 71.83 + 0.17);

  const burnIndex =
    Math.floor(r4 * BURN_ARCHETYPES.length) % BURN_ARCHETYPES.length;
  const archetype = BURN_ARCHETYPES[burnIndex];

  switch (archetype) {
    case "oil_inferno":
      return {
        archetype,
        activeAnchorCount: 2,
        smokeEmitIntervalSec: 0.17 + r5 * 0.04,
        smokeLifeSec: 7.8 + r6 * 2.6,
        smokeRiseSpeed: 3.8 + r5 * 1.0,
        smokeBuoyancy: 0.26 + r6 * 0.08,
        smokeBaseSize: 1.65 + r5 * 0.5,
        smokeExpand: 4.8 + r6 * 0.9,
        smokeWindMul: 0.85 + r5 * 0.25,
        smokeSway: 0.95 + r6 * 0.35,
        smokeDarkness: 0.92 + r5 * 0.08,
        smokeOpacity: 0.88 + r6 * 0.07,
        smokeUnderglow: 0.85 + r5 * 0.15,
        fireIntensity: 1.1 + r6 * 0.2,
        fireEmitIntervalSec: 0.08,
        fireSize: 2.0 + r5 * 0.6,
        fireRiseSpeed: 3.2 + r6 * 1.0,
        fireLifeSec: 0.5 + r5 * 0.2,
        fireHeat: 0.52 + r6 * 0.14,
        fireAspect: 1.15 + r5 * 0.25,
        fireWindLean: 0.6,
        emberEmitIntervalSec: 0.24,
        emberSize: 0.16,
        emberSpeed: 4.2,
        roarDurationSec: 68 + r5 * 28,
        smolderFireFactor: 0.58,
        smolderSmokeFactor: 0.82,
        pulseDepth: 0.12,
        pulseRateHz: 0.35,
        flareIntervalSec: 11 + r6 * 7,
        flareStrength: 0.45,
        lightIntensity: 17,
        lightColor: "#ff6a1a",
      };

    case "smoldering_hulk":
      return {
        archetype,
        activeAnchorCount: 2,
        smokeEmitIntervalSec: 0.28 + r5 * 0.08,
        smokeLifeSec: 5.6 + r6 * 2.0,
        smokeRiseSpeed: 1.9 + r5 * 0.6,
        smokeBuoyancy: 0.1 + r6 * 0.05,
        smokeBaseSize: 1.45 + r5 * 0.45,
        smokeExpand: 3.6 + r6 * 0.8,
        smokeWindMul: 1.25 + r5 * 0.3,
        smokeSway: 1.1 + r6 * 0.4,
        smokeDarkness: 0.48 + r5 * 0.18,
        smokeOpacity: 0.62 + r6 * 0.14,
        smokeUnderglow: 0.12 + r5 * 0.1,
        fireIntensity: 0.32 + r6 * 0.14,
        fireEmitIntervalSec: 0.28,
        fireSize: 0.95 + r5 * 0.35,
        fireRiseSpeed: 1.3 + r6 * 0.5,
        fireLifeSec: 0.38 + r5 * 0.15,
        fireHeat: 0.1 + r6 * 0.12,
        fireAspect: 0.72,
        fireWindLean: 0.45,
        emberEmitIntervalSec: 0.65,
        emberSize: 0.12,
        emberSpeed: 2.2,
        roarDurationSec: 32 + r5 * 20,
        smolderFireFactor: 0.25,
        smolderSmokeFactor: 0.75,
        pulseDepth: 0.25,
        pulseRateHz: 0.22,
        flareIntervalSec: 0,
        flareStrength: 0,
        lightIntensity: 4.5,
        lightColor: "#ff3b0a",
      };

    case "ammo_cookoff":
      return {
        archetype,
        activeAnchorCount: 1,
        smokeEmitIntervalSec: 0.22 + r5 * 0.05,
        smokeLifeSec: 6.0 + r6 * 2.2,
        smokeRiseSpeed: 4.2 + r5 * 1.1,
        smokeBuoyancy: 0.28 + r6 * 0.08,
        smokeBaseSize: 1.25 + r5 * 0.4,
        smokeExpand: 3.8 + r6 * 0.9,
        smokeWindMul: 0.9 + r5 * 0.2,
        smokeSway: 1.35 + r6 * 0.4,
        smokeDarkness: 0.32 + r5 * 0.16,
        smokeOpacity: 0.58 + r6 * 0.14,
        smokeUnderglow: 0.9 + r5 * 0.1,
        fireIntensity: 1.2 + r6 * 0.2,
        fireEmitIntervalSec: 0.075,
        fireSize: 1.55 + r5 * 0.45,
        fireRiseSpeed: 4.2 + r6 * 1.4,
        fireLifeSec: 0.34 + r5 * 0.14,
        fireHeat: 0.85 + r6 * 0.15,
        fireAspect: 1.35 + r5 * 0.25,
        fireWindLean: 0.35,
        emberEmitIntervalSec: 0.11,
        emberSize: 0.19,
        emberSpeed: 6.8,
        roarDurationSec: 34 + r5 * 16,
        smolderFireFactor: 0.35,
        smolderSmokeFactor: 0.65,
        pulseDepth: 0.2,
        pulseRateHz: 0.7,
        flareIntervalSec: 3.4 + r6 * 2.8,
        flareStrength: 1.0,
        lightIntensity: 16,
        lightColor: "#ff9e36",
      };

    case "engine_vent":
      return {
        archetype,
        activeAnchorCount: 1,
        smokeEmitIntervalSec: 0.19 + r5 * 0.04,
        smokeLifeSec: 6.6 + r6 * 2.2,
        smokeRiseSpeed: 3.5 + r5 * 0.9,
        smokeBuoyancy: 0.22 + r6 * 0.06,
        smokeBaseSize: 1.1 + r5 * 0.3,
        smokeExpand: 3.1 + r6 * 0.6,
        smokeWindMul: 0.95 + r5 * 0.2,
        smokeSway: 0.7 + r6 * 0.3,
        smokeDarkness: 0.78 + r5 * 0.14,
        smokeOpacity: 0.78 + r6 * 0.1,
        smokeUnderglow: 0.62 + r5 * 0.18,
        fireIntensity: 0.88 + r6 * 0.16,
        fireEmitIntervalSec: 0.1,
        fireSize: 1.3 + r5 * 0.35,
        fireRiseSpeed: 3.4 + r6 * 0.9,
        fireLifeSec: 0.42 + r5 * 0.14,
        fireHeat: 0.48 + r6 * 0.18,
        fireAspect: 1.28,
        fireWindLean: 0.5,
        emberEmitIntervalSec: 0.38,
        emberSize: 0.14,
        emberSpeed: 3.8,
        roarDurationSec: 55 + r5 * 22,
        smolderFireFactor: 0.45,
        smolderSmokeFactor: 0.78,
        pulseDepth: 0.1,
        pulseRateHz: 0.4,
        flareIntervalSec: 0,
        flareStrength: 0,
        lightIntensity: 11,
        lightColor: "#ff6d1f",
      };

    case "ash_steamer":
      return {
        archetype,
        activeAnchorCount: 1,
        smokeEmitIntervalSec: 0.3 + r5 * 0.08,
        smokeLifeSec: 5.0 + r6 * 1.8,
        smokeRiseSpeed: 1.7 + r5 * 0.55,
        smokeBuoyancy: 0.07 + r6 * 0.04,
        smokeBaseSize: 1.3 + r5 * 0.4,
        smokeExpand: 3.4 + r6 * 0.8,
        smokeWindMul: 1.45 + r5 * 0.3,
        smokeSway: 1.25 + r6 * 0.45,
        smokeDarkness: 0.06 + r5 * 0.14,
        smokeOpacity: 0.46 + r6 * 0.14,
        smokeUnderglow: 0,
        fireIntensity: 0,
        fireEmitIntervalSec: 999,
        fireSize: 0,
        fireRiseSpeed: 0,
        fireLifeSec: 0.1,
        fireHeat: 0,
        fireAspect: 1,
        fireWindLean: 0.5,
        emberEmitIntervalSec: 0,
        emberSize: 0.1,
        emberSpeed: 1.5,
        roarDurationSec: 15,
        smolderFireFactor: 0,
        smolderSmokeFactor: 0.85,
        pulseDepth: 0,
        pulseRateHz: 0,
        flareIntervalSec: 0,
        flareStrength: 0,
        lightIntensity: 0,
        lightColor: "#ff5a14",
      };

    case "guttering_embers":
    default:
      return {
        archetype: "guttering_embers",
        activeAnchorCount: 2,
        smokeEmitIntervalSec: 0.26 + r5 * 0.06,
        smokeLifeSec: 6.4 + r6 * 2.2,
        smokeRiseSpeed: 2.5 + r5 * 0.7,
        smokeBuoyancy: 0.15 + r6 * 0.06,
        smokeBaseSize: 1.8 + r5 * 0.55,
        smokeExpand: 4.3 + r6 * 0.8,
        smokeWindMul: 1.1 + r5 * 0.25,
        smokeSway: 1.45 + r6 * 0.45,
        smokeDarkness: 0.72 + r5 * 0.18,
        smokeOpacity: 0.8 + r6 * 0.1,
        smokeUnderglow: 0.55 + r5 * 0.2,
        fireIntensity: 0.78 + r6 * 0.18,
        fireEmitIntervalSec: 0.12,
        fireSize: 1.75 + r5 * 0.45,
        fireRiseSpeed: 2.0 + r6 * 0.7,
        fireLifeSec: 0.55 + r5 * 0.2,
        fireHeat: 0.24 + r6 * 0.16,
        fireAspect: 0.85 + r5 * 0.15,
        fireWindLean: 0.75,
        emberEmitIntervalSec: 0.3,
        emberSize: 0.15,
        emberSpeed: 3.0,
        roarDurationSec: 50 + r5 * 24,
        smolderFireFactor: 0.4,
        smolderSmokeFactor: 0.8,
        pulseDepth: 0.48,
        pulseRateHz: 0.32 + r6 * 0.18,
        flareIntervalSec: 0,
        flareStrength: 0,
        lightIntensity: 12,
        lightColor: "#ff4712",
      };
  }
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
  const burn = buildBurnProfile(seed);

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
        burn,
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
        burn,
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
        burn,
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
        burn,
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
        burn,
      };
  }
}
