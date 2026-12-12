// apps/toyota-wars/lib/mission-flow/camera/shot.builder.ts

import { rel, CameraShotSpec, onPlayer, atWorld, CameraPoint, CameraKeyframeSpec } from "../mission-flow/camera/camera.types";
import { FlowVec3 } from "../mission-flow/mission-flow.types";

/** Default starting camera matching the live gameplay chase view. */
export const CHASE_CAM_FROM = {
  position: rel(0, -9, 5.5),
  target: rel(0, 6, 1.2),
  fov: 58,
} as const;

/** Chase-view keyframe. Use as a cutscene `to` so handoff into gameplay is seamless. */
export const CHASE_CAM_TO = CHASE_CAM_FROM;

type ShotOptions = {
  from?: CameraKeyframeSpec;
  fov: number;
};

type SweepOptions = {
  from: CameraKeyframeSpec;
  to: CameraKeyframeSpec;
};

/** Camera sweep aiming at a height offset above the player. */
export function playerShot(
  offset: FlowVec3,
  targetHeight: number,
  options: ShotOptions,
): CameraShotSpec {
  const [x, y, z] = offset;
  return {
    from: options.from ?? CHASE_CAM_FROM,
    to: {
      position: rel(x, y, z),
      target: onPlayer(targetHeight),
      fov: options.fov,
    },
  };
}

/** Camera sweep using player-relative coordinates for both camera and look target. */
export function relativeShot(
  positionOffset: FlowVec3,
  targetOffset: FlowVec3,
  options: ShotOptions,
): CameraShotSpec {
  const [px, py, pz] = positionOffset;
  const [tx, ty, tz] = targetOffset;
  return {
    from: options.from ?? CHASE_CAM_FROM,
    to: {
      position: rel(px, py, pz),
      target: rel(tx, ty, tz),
      fov: options.fov,
    },
  };
}

/** Camera sweep positioned at world coordinates aiming at a CameraPoint. */
export function worldShot(
  position: FlowVec3,
  target: CameraPoint,
  options: ShotOptions,
): CameraShotSpec {
  return {
    from: options.from ?? CHASE_CAM_FROM,
    to: {
      position: atWorld(position),
      target,
      fov: options.fov,
    },
  };
}

/** Custom from/to keyframe sweep for multi-angle or flanking moves. */
export function sweepShot(options: SweepOptions): CameraShotSpec {
  return {
    from: options.from,
    to: options.to,
  };
}

/** Ends a cinematic move on the live chase camera for a seamless gameplay handoff. */
export function endOnChase(shot: CameraShotSpec): CameraShotSpec {
  return {
    from: shot.from,
    to: CHASE_CAM_TO,
  };
}

/** Shared presets reused across multiple missions. */
export const CAMERA_PRESETS = {
  briefing: playerShot([-14, -16, 9], 2.2, { fov: 48 }),
  confirmation: playerShot([10, -14, 8], 2.2, { fov: 48 }),
  commandWarning: playerShot([-10, -14, 7], 2.2, { fov: 46 }),
  junctionComplete: relativeShot([24, -30, 16], [40, -100, 3], { fov: 54 }),

  // Front & side close-ups for briefings and character beats
  frontCabinCloseup: playerShot([0.6, 5.8, 2.2], 1.8, { fov: 38 }),
  frontWindshieldPush: sweepShot({
    from: { position: rel(1.6, 9.2, 2.6), target: onPlayer(1.85), fov: 42 },
    to: { position: rel(-0.4, 5.2, 2.1), target: onPlayer(1.75), fov: 36 },
  }),
  sideDoorCloseup: playerShot([4.2, 0.4, 2.0], 1.75, { fov: 36 }),
  sideDoorCloseupLeft: playerShot([-4.2, 0.4, 2.0], 1.75, { fov: 36 }),
  sideDoorPan: sweepShot({
    from: { position: rel(4.4, -1.6, 2.0), target: onPlayer(1.75), fov: 36 },
    to: { position: rel(4.2, 1.8, 2.0), target: onPlayer(1.75), fov: 35 },
  }),

  // Existing reusable angles
  heroLow: playerShot([-6, -11, 1.8], 2.0, { fov: 45 }),
  frontThreeQuarter: playerShot([9, 12, 3.8], 1.8, { fov: 48 }),
  overShoulder: relativeShot([2.6, -5.5, 3.2], [0, 18, 2.2], { fov: 44 }),
  reconHigh: relativeShot([14, -24, 22], [0, 45, 2.0], { fov: 54 }),
  flankSweep: sweepShot({
    from: { position: rel(-16, 4, 3.0), target: onPlayer(1.8), fov: 50 },
    to: { position: rel(14, -10, 4.5), target: rel(0, 8, 1.6), fov: 52 },
  }),
} as const satisfies Record<string, CameraShotSpec>;
