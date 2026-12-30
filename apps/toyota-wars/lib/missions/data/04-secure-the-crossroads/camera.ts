import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import { atWorld } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  endOnChase,
  relativeShot,
  worldShot,
} from "@/lib/cutscenes/shot.builder";

export const secureTheCrossroadsShots = {
  briefing: endOnChase(CAMERA_PRESETS.reconHigh),
  junctionTaken: endOnChase(
    relativeShot([-16, -26, 12], [60, -170, 3], { fov: 52 }),
  ),
  missionComplete: endOnChase(CAMERA_PRESETS.junctionComplete),
  extraction: endOnChase(
    worldShot([20, 12, -60], atWorld([42, 3, -150]), { fov: 50 }),
  ),
} as const satisfies Record<string, CameraShotSpec>;
