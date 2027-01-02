import type {
  FlowScript,
  FlowStep,
  MissionBeat,
} from "@/lib/cutscenes/cutscene.types";
import type { GameMissionBundle } from "@/lib/missions/missions.registry";

interface StepRegistryLike<TStep extends FlowStep = FlowStep> {
  all(): readonly TStep[];
}

interface MissionSequenceLike<TStep extends FlowStep = FlowStep> {
  getSteps(): readonly TStep[];
  getByBeat(beat: MissionBeat): ReadonlyArray<{ step: TStep }>;
}

interface BuildMissionFlowBundleOptions<
  TStep extends FlowStep,
  TMission extends GameMissionBundle["mission"],
> {
  missionKey: string;
  sequenceId: string;
  mission: TMission;
  steps: StepRegistryLike<TStep>;
  sequence: MissionSequenceLike<TStep>;
  cutscenes: ReadonlyArray<{ id: string }>;
}

export interface MissionFlowBundleResult {
  flow: FlowScript;
  debrief: FlowScript;
  outro: FlowScript;
  bundle: GameMissionBundle;
}

export function validateMissionSequence<TStep extends FlowStep>(
  missionKey: string,
  sequenceName: string,
  steps: StepRegistryLike<TStep>,
  sequence: MissionSequenceLike<TStep>,
  cutscenes: ReadonlyArray<{ id: string }>,
): void {
  const allSteps = steps.all();
  const registeredStepIds = new Set(allSteps.map((step) => step.id));
  const sequencedStepIds = new Set(sequence.getSteps().map((step) => step.id));

  for (const step of allSteps) {
    if (!sequencedStepIds.has(step.id)) {
      throw new Error(
        `[${missionKey}] Step "${step.id}" is registered but missing from ${sequenceName}`,
      );
    }
  }

  for (const cutscene of cutscenes) {
    if (!registeredStepIds.has(cutscene.id)) {
      throw new Error(
        `[${missionKey}] Cutscene "${cutscene.id}" is not in ${missionKey}Steps`,
      );
    }
  }
}

export function createMissionFlowBundle<
  TStep extends FlowStep,
  TMission extends GameMissionBundle["mission"],
>({
  missionKey,
  sequenceId,
  mission,
  steps,
  sequence,
  cutscenes,
}: BuildMissionFlowBundleOptions<TStep, TMission>): MissionFlowBundleResult {
  validateMissionSequence(
    missionKey,
    `${missionKey}Flow`,
    steps,
    sequence,
    cutscenes,
  );

  const debriefStepIds = new Set(
    sequence.getByBeat("debrief").map((entry) => entry.step.id),
  );
  const outroStepIds = new Set(
    sequence.getByBeat("outro").map((entry) => entry.step.id),
  );
  const endStepIds = new Set([...debriefStepIds, ...outroStepIds]);

  const allSequencedSteps = sequence.getSteps();

  const beats: readonly MissionBeat[] = [
    "briefing",
    "recon",
    "engagement",
    "debrief",
    "outro",
  ];
  const stepBeats: Record<string, MissionBeat> = {};
  for (const beat of beats) {
    for (const entry of sequence.getByBeat(beat)) {
      stepBeats[entry.step.id] = beat;
    }
  }

  const flow: FlowScript = {
    id: sequenceId,
    steps: allSequencedSteps.filter((step) => !endStepIds.has(step.id)),
    stepBeats,
  };

  const debrief: FlowScript = {
    id: `${sequenceId}-debrief`,
    steps: allSequencedSteps.filter((step) => debriefStepIds.has(step.id)),
    stepBeats,
  };

  const outro: FlowScript = {
    id: `${sequenceId}-outro`,
    steps: allSequencedSteps.filter((step) => outroStepIds.has(step.id)),
    stepBeats,
  };

  const bundle: GameMissionBundle = {
    mission,
    flow,
    ...(debrief.steps.length > 0 ? { debrief } : {}),
    ...(outro.steps.length > 0 ? { outro } : {}),
  };

  return { flow, debrief, outro, bundle };
}
