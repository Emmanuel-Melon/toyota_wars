// packages/models/src/vehicle/components/pickup/pickup.config.ts
import {
  ARCH_CY,
  BED_EXTEND,
  BEVEL,
  FRONT_AXLE_Z,
  PICKUP,
  PICKUP_CUTAWAY,
  REAR_AXLE_Z,
} from "../../config/vehicle-visual.config";

const UNDERBODY_SHIFT = BED_EXTEND / 2;

export const PICKUP_BED = {
  width: PICKUP.width,
  centerZ: (PICKUP.cabRearZ + PICKUP.rearZ) / 2,
  length: PICKUP.cabRearZ - PICKUP.rearZ - 0.1,
  floorRibsX: [-0.6, -0.3, 0, 0.3, 0.6] as const,
} as const;

const CARGO_MIN_Z = PICKUP.rearZ + 0.4;

export const PICKUP_BED_CARGO = {
  canX: -0.76,
  canZs: [
    Math.max(-2.05 - BED_EXTEND, CARGO_MIN_Z),
    Math.max(-1.77 - BED_EXTEND, CARGO_MIN_Z + 0.28),
  ] as const,
  crateAZ: Math.max(-2.35 - BED_EXTEND, CARGO_MIN_Z),
  crateBZ: Math.max(-2.4 - BED_EXTEND, CARGO_MIN_Z),
} as const;

export const PICKUP_CAB_INTERIOR = {
  seatX: [-0.4, 0.4] as const,
  passengerY: 0.56,
  passengerZ: -0.22,
  driverX: PICKUP_CUTAWAY.driverX,
  frontZ: PICKUP_CUTAWAY.frontZ,
  dashZ: PICKUP_CUTAWAY.frontZ - 0.1,
  doorCardX: PICKUP.width / 2 - 0.1,
  // wheel plane leans ~26 degrees back toward the driver
  wheelTilt: -0.45,
} as const;

export const PICKUP_CAB = {
  width: PICKUP.width,
  cutY: PICKUP_CUTAWAY.cutY,
  frontZ: PICKUP_CUTAWAY.frontZ,
  rearZ: PICKUP_CUTAWAY.rearZ,
  railX: PICKUP.width / 2 - 0.04,
  railLen: PICKUP_CUTAWAY.frontZ - PICKUP_CUTAWAY.rearZ,
  railMidZ: (PICKUP_CUTAWAY.frontZ + PICKUP_CUTAWAY.rearZ) / 2,
  stepRibs: Array.from({ length: 12 }, (_, i) => -0.5 + i * 0.115),
  stepBrackets: [-0.5, 0.1, 0.7] as const,
} as const;

export const PICKUP_SHELL_FRONT = {
  /** Front brush guard. Set to false for a stock look. */
  bullBar: true,
  width: PICKUP.width,
  frontZ: PICKUP.frontZ + BEVEL,
  grilleSlats: [-0.4, -0.3, -0.2, -0.1, 0, 0.1, 0.2, 0.3, 0.4] as const,
  halfTurn: Math.PI / 2,
} as const;

export const PICKUP_SHELL_CHASSIS = {
  width: PICKUP.width,
  archCy: ARCH_CY,
  frontAxleZ: FRONT_AXLE_Z,
  rearAxleZ: REAR_AXLE_Z,
  axles: [FRONT_AXLE_Z, REAR_AXLE_Z] as const,
  crossmemberZs: [-0.65, 0.75] as const,
  // Underbody parts that run under the bed shift back by half the extension
  // (long parts grow and recentre) or by the full extension (parts at the very rear).
  shift: UNDERBODY_SHIFT,
  tankZ: -1.75 - UNDERBODY_SHIFT,
  tankStrapZs: [-1.25 - UNDERBODY_SHIFT, -2.25 - UNDERBODY_SHIFT] as const,
  frameLength: 4.9 + BED_EXTEND,
  leafSpringLengths: [0.9, 0.72, 0.54] as const,
  exhaustPipeZ: -1.4 - UNDERBODY_SHIFT,
  exhaustPipeLen: 2.2 + BED_EXTEND,
  mufflerZ: -2.35 - BED_EXTEND,
  halfTurn: Math.PI / 2,
} as const;
