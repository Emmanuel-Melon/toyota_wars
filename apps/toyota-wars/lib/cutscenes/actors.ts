// apps/toyota-wars/lib/cutscenes/actors.ts
import type { FlowCutsceneActor } from "./cutscene.types";

export const relativeActor = (
  id: string,
  palette: FlowCutsceneActor["palette"],
  from: { side: number; forward: number },
  to: { side: number; forward: number },
): FlowCutsceneActor => ({
  id,
  from: { at: "relative", ...from },
  to: { at: "relative", ...to },
  palette,
});

export const allyRunner = (
  id: string,
  fromSide: number,
  fromForward: number,
  toSide: number,
  toForward: number,
): FlowCutsceneActor =>
  relativeActor(
    id,
    "ally",
    { side: fromSide, forward: fromForward },
    { side: toSide, forward: toForward },
  );

export const createStandbySquad = (): FlowCutsceneActor[] => [
  allyRunner("standby-1", -18, 18, -12, 6),
  allyRunner("standby-2", -22, 24, -16, 10),
  allyRunner("standby-3", 18, 20, 12, 8),
];
