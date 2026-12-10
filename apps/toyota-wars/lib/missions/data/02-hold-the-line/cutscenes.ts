// hold-the-line/cutscenes.ts
import { createCutscene } from "@/lib/cutscenes/createCutscene";
import {
  rel,
  onPlayer,
  type CameraShotSpec,
} from "@/lib/mission-flow/camera/camera.types";
import { FLANK_CUTSCENE_ID } from "./ids";

// Opens on the gameplay chase camera, then sweeps out to the flank view.
const wideShot: CameraShotSpec = {
  from: {
    position: rel(0, -9, 5.5),
    target: rel(0, 6, 1.2),
    fov: 58,
  },
  to: { position: rel(-24, -26, 12), target: onPlayer(2.4), fov: 52 },
};

export const flankCutscene = createCutscene({
  id: FLANK_CUTSCENE_ID,
  title: "FLANKING FIRE",
  caption: "Type 63 support is opening fire from the left flank.",
  durationMs: 3600,
  shot: wideShot,
});

/** Canonical cutscene registration list. Add new cutscenes here so the flow
 * registry can assert they are sequenced. */
export const holdTheLineCutscenes = [flankCutscene] as const;
