// packages/models/src/vehicle/config/vehicle-visual.config.ts
import type { V3 } from "../types";

export const BED_EXTEND = 0.6;

export const HULL = {
  width: 2.6,
  height: 1.15,
  length: 4.2,
} as const;

export const WHEEL_VISUAL = {
  radius: 0.55,
  width: 0.45,
  trackHalfWidth: HULL.width / 2 + 0.45 / 2 - 0.1,
  axleY: -0.225,
  axles: [
    { z: 1.5, steers: true },
    { z: -1.5, steers: false },
  ],
} as const;

export const AXLE_Y = WHEEL_VISUAL.axleY;

export const GEOMETRY = {
  bevel: 0.03,
} as const;

export const PICKUP = {
  width: 1.85,
  baseY: AXLE_Y + 0.2,
  archR: WHEEL_VISUAL.radius + 0.14,
  frontZ: 2.65,
  rearZ: -2.65,
  cabRearZ: -0.9,
  bedFloorY: 0.5,
  bedSideH: 0.95,
  mountZ: -1.65,
} as const;

export const PICKUP_DERIVED = {
  archCy: AXLE_Y - PICKUP.baseY,
  frontAxleZ: WHEEL_VISUAL.axles[0].z,
  rearAxleZ: WHEEL_VISUAL.axles[1].z,
} as const;

const PICKUP_DOOR_HEIGHT = 0.48;
const PICKUP_SIDE_WINDOW_HEIGHT = 0.28;
const PICKUP_SIDE_WINDOW_LENGTH = 0.54;
const PICKUP_SIDE_WINDOW_BOTTOM_GAP = 0.01;

export const PICKUP_DOOR = {
  y: 0.76,
  thickness: 0.045,
  height: PICKUP_DOOR_HEIGHT,
  length: 0.86,
  xOffset: 0.025,
  z: 0.34,
} as const;

export const PICKUP_SIDE_WINDOW = {
  y:
    PICKUP_DOOR.y +
    PICKUP_DOOR.height / 2 +
    PICKUP_SIDE_WINDOW_BOTTOM_GAP +
    PICKUP_SIDE_WINDOW_HEIGHT / 2,
  thickness: 0.022,
  height: PICKUP_SIDE_WINDOW_HEIGHT,
  length: PICKUP_SIDE_WINDOW_LENGTH,
  xOffset: PICKUP_DOOR.xOffset,
  z: PICKUP_DOOR.z - PICKUP_DOOR.length / 2 + PICKUP_SIDE_WINDOW_LENGTH / 2,
} as const;

export const CAB_PILLARS = {
  cowl: { z: 0.95, y: 0.86 },
  aPillarTop: { z: 0.38, y: 1.4 },
} as const;

const cowl = CAB_PILLARS.cowl;
const aPillar = CAB_PILLARS.aPillarTop;
const slope = Math.hypot(cowl.z - aPillar.z, cowl.y - aPillar.y);
const windshieldOffset = GEOMETRY.bevel + 0.015;

export const WINDSHIELD = {
  position: [
    0,
    (cowl.y + aPillar.y) / 2 +
      ((cowl.z - aPillar.z) / slope) * windshieldOffset,
    (cowl.z + aPillar.z) / 2 +
      ((aPillar.y - cowl.y) / slope) * windshieldOffset,
  ] as V3,
  rotationX: -Math.atan2(cowl.z - aPillar.z, aPillar.y - cowl.y),
  length: slope * 0.82,
} as const;

export const BEVEL = GEOMETRY.bevel;
export const ARCH_CY = PICKUP_DERIVED.archCy;
export const FRONT_AXLE_Z = PICKUP_DERIVED.frontAxleZ;
export const REAR_AXLE_Z = PICKUP_DERIVED.rearAxleZ;

export const MOUNT_MUZZLE_Z = {
  heavyMg: 1.85,
  autocannon: 1.95,
  rocketPod: 1.65,
} as const;

export const MOUNT_PITCH_OFFSET = {
  heavyMg: 0,
  autocannon: 0,
  rocketPod: -0.18,
} as const;

export const BARREL_KICK = 0.22;

export const PICKUP_CUTAWAY = {
  cutY: 1.0, // door top (door centre 0.76 + half height 0.24)
  frontZ: 0.78, // cowl / dash line
  rearZ: -1.3, // cab back wall (rear window z)
  driverX: -0.4, // flip to 0.4 if the wheel ends up on the wrong side
} as const;
