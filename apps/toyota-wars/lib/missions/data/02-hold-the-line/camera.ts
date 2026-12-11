import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  playerShot,
  sweepShot,
} from "@/lib/cutscenes/shot.builder";
import { onPlayer, rel } from "@/lib/mission-flow/camera/camera.types";

export const holdTheLineShots = {
  briefing: CAMERA_PRESETS.reconHigh,
  flank: sweepShot({
    from: { position: rel(-24, -26, 12), target: onPlayer(2.4), fov: 52 },
    to: { position: rel(18, -14, 7), target: onPlayer(2.2), fov: 48 },
  }),
  missionComplete: CAMERA_PRESETS.junctionComplete,
} as const satisfies Record<string, CameraShotSpec>;