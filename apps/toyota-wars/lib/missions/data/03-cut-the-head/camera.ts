import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import { atWorld } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  endOnChase,
  relativeShot,
  worldShot,
} from "@/lib/cutscenes/shot.builder";

export const cutTheHeadShots = {
  briefing: endOnChase(CAMERA_PRESETS.heroLow),
  confirmation: endOnChase(CAMERA_PRESETS.frontThreeQuarter),
  warbandAdvance: endOnChase(
    relativeShot([20, -30, 12], [0, -140, 3], { fov: 52 }),
  ),
  commandWarning: endOnChase(CAMERA_PRESETS.overShoulder),
  missionComplete: endOnChase(CAMERA_PRESETS.heroLow),
  extraction: endOnChase(
    worldShot([34, 14, 288], atWorld([0, 2, 232]), { fov: 50 }),
  ),
} as const satisfies Record<string, CameraShotSpec>;
