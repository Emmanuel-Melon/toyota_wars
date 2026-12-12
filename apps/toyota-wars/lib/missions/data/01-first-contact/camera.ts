import type { CameraShotSpec } from "@/lib/mission-flow/camera/camera.types";
import { atWorld } from "@/lib/mission-flow/camera/camera.types";
import {
    CAMERA_PRESETS,
    CHASE_CAM_FROM,
    relativeShot,
    sweepShot,
    worldShot,
} from "@/lib/cutscenes/shot.builder";

export const firstContactShots = {
    briefing: CAMERA_PRESETS.frontWindshieldPush, // or CAMERA_PRESETS.frontCabinCloseup
    confirmation: CAMERA_PRESETS.sideDoorCloseup,
    enemyApproach: relativeShot([18, -28, 11], [0, -120, 3], { fov: 50 }),
    commandWarning: CAMERA_PRESETS.overShoulder,
    missionComplete: sweepShot({
        from: CAMERA_PRESETS.heroLow.to,
        to: { position: atWorld([24, 22, -42]), target: atWorld([0, 3, -130]), fov: 58 },
    }),
    extraction: worldShot([50, 14, 280], atWorld([28, 2, 230]), { fov: 50 }),
} as const satisfies Record<string, CameraShotSpec>;