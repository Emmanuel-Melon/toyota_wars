// apps/toyota-wars/lib/cutscenes/cutscene.types.ts
import type {
  FlowActorAnchor,
  FlowActorPalette,
  FlowDialogueLine,
  FlowQteStep,
  FlowStepBase,
  FlowTaskStep,
} from "../mission-flow/mission-flow.types";
import type { CameraShotSpec } from "../mission-flow/camera/camera.types";
import type { QteOutcome } from "../mission-flow/mission-flow.types";

export type DialogueLine = FlowDialogueLine;

export type DialogueFile = {
  speakers: Record<string, string>;
  lines: Record<string, { speakerId: string; text: string }>;
};

export type FlowCutsceneActor = {
  id: string;
  from: FlowActorAnchor;
  to: FlowActorAnchor;
  palette: FlowActorPalette;
};

export type FlowCutsceneStep = FlowStepBase & {
  type: "cutscene";
  actors?: readonly FlowCutsceneActor[];
  dialogue?: readonly DialogueLine[];
};

export type FlowStep = FlowCutsceneStep | FlowQteStep | FlowTaskStep;

export type FlowScript = {
  id: string;
  steps: readonly FlowStep[];
};

export interface CutsceneSpec {
  id: string;
  title: string;
  caption?: string;
  durationMs: number;
  shot: CameraShotSpec;
  actors?: readonly FlowCutsceneActor[];
  dialogue?: readonly DialogueLine[];
}

/** Narrative grouping for organizing mission steps (distinct from runtime FlowPhase) */
export type MissionBeat = "briefing" | "recon" | "engagement" | "debrief";

export type FlowTransition =
  | { type: "auto"; nextStepId?: string }
  | { type: "event"; event: string; nextStepId?: string }
  | {
      type: "qte";
      branches: Partial<Record<Exclude<QteOutcome, null>, string>>;
      fallbackStepId?: string;
    };

export type FlowNode = {
  beat: MissionBeat;
  step: FlowStep;
  transition: FlowTransition;
};

export type MissionSequenceDefinition = {
  sequenceId: string;
  initialStepId: string;
  nodes: Record<string, FlowNode>;
};