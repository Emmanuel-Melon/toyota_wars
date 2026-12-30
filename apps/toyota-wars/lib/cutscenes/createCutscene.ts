// apps/toyota-wars/lib/cutscenes/createCutscene.ts
import { createCameraResolver } from "../mission-flow/camera/camera.resolve";
import type { CutsceneSpec, FlowCutsceneStep } from "./cutscene.types";
import { sumDialogueDuration } from "./cutscenes.core";

const DEFAULT_CUTSCENE_MS = 3600;

export function createCutscene({
  shot,
  caption = "",
  dialogue,
  ...rest
}: CutsceneSpec): FlowCutsceneStep {
  const dialogueDuration = sumDialogueDuration(dialogue);

  return {
    type: "cutscene",
    ...rest,
    caption,
    durationMs:
      dialogueDuration > 0
        ? dialogueDuration
        : (rest.durationMs ?? DEFAULT_CUTSCENE_MS),
    camera: createCameraResolver(shot),
    ...(dialogue && dialogue.length > 0 ? { dialogue } : {}),
  };
}
