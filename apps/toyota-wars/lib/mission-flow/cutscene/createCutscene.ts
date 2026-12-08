import type {
  FlowCutsceneActor,
  FlowCutsceneStep,
  FlowDialogueLine,
} from "../mission-flow.types";
import type { CameraShotSpec } from "../camera/camera.types";
import { createCameraResolver } from "../camera/camera.resolve";

export interface CutsceneSpec {
  id: string;
  title: string;
  caption?: string;
  durationMs: number;
  shot: CameraShotSpec;
  actors?: readonly FlowCutsceneActor[];
  dialogue?: readonly FlowDialogueLine[];
}

export function createCutscene({
  shot,
  caption = "",
  dialogue,
  ...rest
}: CutsceneSpec): FlowCutsceneStep {
  const dialogueDuration = dialogue?.reduce(
    (total, line) => total + (line.durationMs ?? 3600),
    0,
  );
  return {
    type: "cutscene",
    ...rest,
    caption,
    durationMs:
      dialogueDuration && dialogueDuration > 0
        ? dialogueDuration
        : rest.durationMs,
    camera: createCameraResolver(shot),
    ...(dialogue && dialogue.length > 0 ? { dialogue } : {}),
  };
}
