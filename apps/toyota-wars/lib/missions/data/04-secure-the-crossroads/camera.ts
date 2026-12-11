import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import { atWorld } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  relativeShot,
  worldShot,
} from "@/lib/cutscenes/shot.builder";

export const secureTheCrossroadsShots = {
  briefing: CAMERA_PRESETS.reconHigh,
  junctionTaken: relativeShot([-16, -26, 12], [60, -170, 3], { fov: 52 }),
  missionComplete: CAMERA_PRESETS.junctionComplete,
  extraction: worldShot([20, 12, -60], atWorld([42, 3, -150]), { fov: 50 }),
} as const satisfies Record<string, CameraShotSpec>;