// apps/toyota-wars/lib/mission-flow/mission-flow.types.ts
import type { QteSpec, QteState } from "./qte/qte.types";

export type FlowPhase = "gameplay" | "cutscene" | "qte";

/** Narrative grouping for organizing mission steps (distinct from runtime FlowPhase). */
export type MissionBeat =
  | "briefing"
  | "recon"
  | "engagement"
  | "debrief"
  | "outro";

export type FlowDebriefState = "idle" | "active" | "done";

export type FlowCameraMode = "player" | "scripted";

export type QteOutcome = "success" | "failure" | "skipped" | null;

export type FlowVec3 = readonly [number, number, number];

export type FlowCameraPose = {
  position: FlowVec3;
  target: FlowVec3;
  fov?: number;
};

export type FlowCameraShot = {
  from: FlowCameraPose;
  to: FlowCameraPose;
};

export type FlowCameraContext = {
  playerPosition: { x: number; y: number; z: number };
  playerHeading: number;
  terrainHeight: (x: number, z: number) => number;
};

export type FlowCameraResolver = (context: FlowCameraContext) => FlowCameraShot;

export type FlowDialogueLine = {
  id?: string;
  speaker: string;
  text: string;
  durationMs?: number;
  /** Public path to a voice-over file, e.g. "/audio/dialog/<folder>/<id>.mp3". */
  audio?: string;
};

export type FlowStepBase = {
  id: string;
  durationMs: number;
  title: string;
  caption: string;
  camera: FlowCameraResolver;
};

export interface FlowQteStep extends FlowStepBase {
  type: "qte";
  camera: FlowCameraResolver;
  qte: QteSpec; // replaces { prompt, detail, keys, labels, durationMs }
}

export type FlowTaskKind =
  | "drone-recon-confirm"
  | "exit-drone"
  | "reach-zone"
  | "capture-zone"
  | "hold-zone";

export type FlowTaskStep = {
  type: "task";
  id: string;
  title: string;
  caption: string;
  objective: string;
  hint?: string;
  task: {
    kind: FlowTaskKind;
    target?: { x: number; z: number };
    /** Optional enemy squad whose live unit positions satisfy a recon mark task. */
    targetSquadId?: string;
    radius?: number;
    /** hold-zone: how long the zone must be held. */
    seconds?: number;
    /** When true, combat/contact with enemies is blocked until this task completes. */
    locksContact?: boolean;
  };
};

export type FlowQteSnapshot = {
  id: string;
  spec: QteSpec;
  state: QteState;
  outcome: QteOutcome;
};

export type FlowTaskSnapshot = {
  id: string;
  kind: FlowTaskKind;
  title: string;
  objective: string;
  hint?: string;
  target?: { x: number; z: number };
  targetSquadId?: string;
  radius?: number;
  completed: boolean;
  locksContact: boolean;
};

export type FlowSnapshot = {
  phase: FlowPhase;
  beat: MissionBeat | null;
  sequenceId: string | null;
  stepId: string | null;
  title: string | null;
  caption?: string;
  speaker?: string | null;
  dialogueId?: string | null;
  dialogueAudio?: string | null;
  camera: FlowCameraMode;
  cameraEpoch: number;
  qte: FlowQteSnapshot | null;
  task: FlowTaskSnapshot | null;
  qteOutcomes: Readonly<Record<string, QteOutcome>>;
  debrief: FlowDebriefState;
};

export type FlowRuntime = {
  phase: FlowPhase;
  sequenceId: string | null;
  stepId: string | null;
  elapsedMs: number;
  stepDurationMs: number;
  camera: FlowCameraMode;
  cameraEpoch: number;
  qteOutcomes: Readonly<Record<string, QteOutcome>>;
};
