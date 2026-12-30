import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import { atWorld } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  endOnChase,
  relativeShot,
  worldShot,
} from "@/lib/cutscenes/shot.builder";

export const firstContactShots = {
  briefing: endOnChase(CAMERA_PRESETS.frontWindshieldPush),
  confirmation: endOnChase(CAMERA_PRESETS.sideDoorCloseup),
  enemyApproach: endOnChase(
    relativeShot([18, -28, 11], [0, -120, 3], { fov: 50 }),
  ),
  commandWarning: endOnChase(CAMERA_PRESETS.overShoulder),
  missionComplete: endOnChase(CAMERA_PRESETS.heroLow),
  extraction: endOnChase(
    worldShot([50, 14, 280], atWorld([28, 2, 230]), { fov: 50 }),
  ),
} as const satisfies Record<string, CameraShotSpec>;
