import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import {
  CAMERA_PRESETS,
  endOnChase,
  sweepShot,
} from "@/lib/cutscenes/shot.builder";
import { onPlayer, rel } from "@/lib/mission-flow/camera/camera.types";

export const holdTheLineShots = {
  briefing: endOnChase(CAMERA_PRESETS.reconHigh),
  flank: endOnChase(
    sweepShot({
      from: { position: rel(-24, -26, 12), target: onPlayer(2.4), fov: 52 },
      to: { position: rel(18, -14, 7), target: onPlayer(2.2), fov: 48 },
    }),
  ),
  missionComplete: endOnChase(CAMERA_PRESETS.junctionComplete),
} as const satisfies Record<string, CameraShotSpec>;
