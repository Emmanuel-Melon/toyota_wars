import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import { atWorld } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  playerShot,
  relativeShot,
  worldShot,
} from "@/lib/cutscenes/shot.builder";

export const cutTheHeadShots = {
  briefing: CAMERA_PRESETS.heroLow,
  confirmation: CAMERA_PRESETS.frontThreeQuarter,
  warbandAdvance: relativeShot([20, -30, 12], [0, -140, 3], { fov: 52 }),
  commandWarning: CAMERA_PRESETS.overShoulder,
  missionComplete: playerShot([24, -42, 22], 3, { fov: 58 }),
  extraction: worldShot([34, 14, 288], atWorld([0, 2, 232]), { fov: 50 }),
} as const satisfies Record<string, CameraShotSpec>;