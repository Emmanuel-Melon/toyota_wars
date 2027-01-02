import type {
  FlowCameraMode,
  FlowDebriefState,
  FlowPhase,
  FlowQteSnapshot,
  FlowRuntime,
  FlowSnapshot,
  FlowTaskSnapshot,
  QteOutcome,
} from "@/lib/mission-flow/mission-flow.types";
import type { FlowEffect } from "@/lib/mission-flow/flow.effects";
import { perfMetrics } from "@/feature/debug/perf-metrics";
import { createQteMachine } from "@/lib/mission-flow/qte/qte.machine";
import type {
  QteEvent,
  QteOutcome as MachineQteOutcome,
  QteState,
} from "@/lib/mission-flow/qte/qte.types";
import type { FlowScript, FlowStep } from "@/lib/cutscenes/cutscene.types";

const QTE_RESOLVE_HOLD_MS = 420;
const MAX_FRAME_MS = 100;
const DEFAULT_DIALOGUE_LINE_MS = 3600;

const FLOW_OUTCOME: Record<MachineQteOutcome, Exclude<QteOutcome, null>> = {
  succeeded: "success",
  failed: "failure",
  skipped: "skipped",
};

type LiveQte = {
  id: string;
  outcome: QteOutcome;
};

type LiveTask = {
  id: string;
  completed: boolean;
};

type MissionFlowHooks = {
  onEffect?: (effect: FlowEffect) => void;
  onTaskComplete?: (taskId: string) => void;
  onStepEnter?: (step: FlowStep) => void;
};

export class MissionFlowRunner {
  private script: FlowScript | null = null;
  private stepIndex = -1;
  private elapsedMs = 0;
  private qteResolvedMs = 0;
  private phase: FlowPhase = "gameplay";
  private sequenceId: string | null = null;
  private camera: FlowCameraMode = "player";
  private cameraEpoch = 0;
  private qte: LiveQte | null = null;
  private qteMachine: ReturnType<typeof createQteMachine> | null = null;
  private qteState: QteState | null = null;
  private task: LiveTask | null = null;
  private debrief: FlowDebriefState = "idle";
  private outcomes: Record<string, QteOutcome> = {};
  private listeners = new Set<() => void>();
  private snapshot = this.createSnapshot();

  constructor(private hooks: MissionFlowHooks = {}) {}

  subscribe = (listener: () => void) => {
    this.listeners.add(listener);
    return () => {
      this.listeners.delete(listener);
    };
  };

  getSnapshot = () => this.snapshot;

  getRuntime(): FlowRuntime {
    const step = this.currentStep();
    return {
      phase: this.phase,
      sequenceId: this.sequenceId,
      stepId: step?.id ?? null,
      elapsedMs: this.elapsedMs,
      stepDurationMs: this.stepDurationMs(step),
      camera: this.camera,
      cameraEpoch: this.cameraEpoch,
      qteOutcomes: this.outcomes,
    };
  }

  getCurrentStep(): FlowStep | null {
    return this.currentStep();
  }

  start(script: FlowScript) {
    if (this.phase !== "gameplay" || script.steps.length === 0) return;
    this.beginScript(script);
  }

  startDebrief(script: FlowScript) {
    // "done" is allowed so a mission can chain end scenes (debrief → outro).
    if (this.debrief === "active" || script.steps.length === 0) return;
    this.clearScriptState();
    this.debrief = "active";
    this.beginScript(script);
  }

  private beginScript(script: FlowScript) {
    this.script = script;
    this.stepIndex = 0;
    this.sequenceId = script.id;
    this.outcomes = {};
    this.camera = "scripted";
    this.enterStep(script.steps[0]);
  }

  update(deltaMs: number) {
    if (!this.script || this.phase === "gameplay") return;

    const step = this.currentStep();
    if (!step) {
      this.finish();
      return;
    }

    const frameMs = Math.min(Math.max(deltaMs, 0), MAX_FRAME_MS);
    this.elapsedMs += frameMs;

    if (step.type === "qte") {
      if (this.qte?.outcome) {
        this.qteResolvedMs += frameMs;
        if (this.qteResolvedMs >= QTE_RESOLVE_HOLD_MS) this.advance();
        return;
      }

      perfMetrics.recordEvent("flow.qteTick");
      this.dispatchQte({ type: "tick", deltaMs: frameMs });
      return;
    }

    if (this.elapsedMs >= this.stepDurationMs(step)) this.advance();
  }

  resolveQte(key: string) {
    if (this.phase !== "qte" || !this.qte || this.qte.outcome) return;
    this.dispatchQte({ type: "input", key });
  }

  completeTask(stepId?: string) {
    const step = this.currentStep();
    if (
      !step ||
      step.type !== "task" ||
      !this.task ||
      this.task.completed ||
      (stepId && step.id !== stepId)
    ) {
      return;
    }
    this.task.completed = true;
    this.emit();
    this.hooks.onTaskComplete?.(step.id);
    this.advance();
  }

  skip() {
    if (this.phase === "gameplay") return;

    const step = this.currentStep();
    if (step?.type === "qte" && this.qte && !this.qte.outcome) {
      this.dispatchQte({ type: "skip" });
      if (!this.qte.outcome) this.setQteOutcome("failure");
    }

    if (step?.type === "qte") {
      this.advance();
      return;
    }

    if (step?.type === "cutscene") {
      let next = this.script?.steps[this.stepIndex + 1] ?? null;
      while (next?.type === "cutscene") {
        this.stepIndex += 1;
        next = this.script?.steps[this.stepIndex + 1] ?? null;
      }
      this.advance();
      return;
    }

    this.finish();
  }

  reset() {
    this.clearScriptState();
    this.debrief = "idle";
    this.outcomes = {};
    this.emit();
  }

  private advance() {
    if (!this.script) return;

    const next = this.script.steps[this.stepIndex + 1];
    if (!next) {
      this.finish();
      return;
    }

    this.stepIndex += 1;
    this.enterStep(next);
  }

  private enterStep(step: FlowStep) {
    this.elapsedMs = 0;
    this.qteResolvedMs = 0;
    this.phase = step.type === "task" ? "gameplay" : step.type;
    this.camera = step.type === "task" ? "player" : "scripted";
    if (step.type !== "task") this.cameraEpoch += 1;

    if (step.type === "qte") {
      this.qte = { id: step.id, outcome: null };
      this.qteMachine = createQteMachine(step.qte);
      this.qteState = this.qteMachine.initial();
      this.task = null;
      this.emit();
      this.hooks.onStepEnter?.(step);
      this.dispatchQte({ type: "start" });
      return;
    }

    this.qte = null;
    this.qteMachine = null;
    this.qteState = null;
    this.task = step.type === "task" ? { id: step.id, completed: false } : null;
    this.emit();
    this.hooks.onStepEnter?.(step);
  }

  private finish() {
    if (this.debrief === "active") this.debrief = "done";
    this.clearScriptState();
    this.emit();
  }

  private clearScriptState() {
    this.script = null;
    this.stepIndex = -1;
    this.elapsedMs = 0;
    this.qteResolvedMs = 0;
    this.phase = "gameplay";
    this.sequenceId = null;
    this.camera = "player";
    this.cameraEpoch += 1;
    this.qte = null;
    this.qteMachine = null;
    this.qteState = null;
    this.task = null;
  }

  private dispatchQte(event: QteEvent) {
    const step = this.currentStep();
    if (
      step?.type !== "qte" ||
      !this.qte ||
      !this.qteMachine ||
      !this.qteState ||
      this.qte.outcome
    ) {
      return;
    }

    const { state: next, effects } = this.qteMachine.reduce(
      this.qteState,
      event,
    );
    if (next === this.qteState) return;

    this.qteState = next;
    for (const effect of effects) this.hooks.onEffect?.(effect);
    if (next.outcome && !this.qte.outcome) {
      this.setQteOutcome(FLOW_OUTCOME[next.outcome]);
    }
    this.emit();
  }

  private setQteOutcome(outcome: Exclude<QteOutcome, null>) {
    if (!this.qte || this.qte.outcome) return;

    this.qte.outcome = outcome;
    this.outcomes[this.qte.id] = outcome;
    this.qteResolvedMs = 0;
    this.emit();
  }

  private currentStep(): FlowStep | null {
    return this.script?.steps[this.stepIndex] ?? null;
  }

  private stepDurationMs(step: FlowStep | null): number {
    if (!step) return 0;
    if (step.type === "cutscene") {
      if (step.dialogue && step.dialogue.length > 0) {
        return step.dialogue.reduce(
          (total, line) =>
            total + (line.durationMs ?? DEFAULT_DIALOGUE_LINE_MS),
          0,
        );
      }
      return step.durationMs;
    }
    if (step.type === "qte") return step.durationMs;
    return 0;
  }

  private currentDialogue(step: FlowStep | null): {
    speaker: string | null;
    caption: string | undefined;
    dialogueId: string | null;
    dialogueAudio: string | null;
  } {
    if (!step || step.type !== "cutscene" || !step.dialogue?.length) {
      return {
        speaker: null,
        caption: step?.caption ?? undefined,
        dialogueId: null,
        dialogueAudio: null,
      };
    }

    let cursor = 0;
    for (const line of step.dialogue) {
      const duration = line.durationMs ?? DEFAULT_DIALOGUE_LINE_MS;
      if (this.elapsedMs < cursor + duration || duration <= 0) {
        return {
          speaker: line.speaker,
          caption: line.text,
          dialogueId: line.id ?? null,
          dialogueAudio: line.audio ?? null,
        };
      }
      cursor += duration;
    }
    const last = step.dialogue[step.dialogue.length - 1];
    return {
      speaker: last?.speaker ?? null,
      caption: last?.text ?? step.caption,
      dialogueId: last?.id ?? null,
      dialogueAudio: last?.audio ?? null,
    };
  }

  private createSnapshot(): FlowSnapshot {
    const step = this.currentStep();
    const dialogue = this.currentDialogue(step);
    const qteStep = step?.type === "qte" ? step : null;
    let qte: FlowQteSnapshot | null = null;

    if (qteStep && this.qte && this.qteState) {
      qte = {
        id: this.qte.id,
        spec: qteStep.qte,
        state: this.qteState,
        outcome: this.qte.outcome,
      };
    }

    let task: FlowTaskSnapshot | null = null;
    if (step?.type === "task") {
      task = {
        id: step.id,
        kind: step.task.kind,
        title: step.title,
        objective: step.objective,
        hint: step.hint,
        target: step.task.target,
        targetSquadId: step.task.targetSquadId,
        radius: step.task.radius,
        completed: this.task?.completed ?? false,
        locksContact: step.task.locksContact === true,
      };
    }

    const beat = (step && this.script?.stepBeats?.[step.id]) ?? null;

    return {
      phase: this.phase,
      beat,
      sequenceId: this.sequenceId,
      stepId: step?.id ?? null,
      title: step?.title ?? null,
      caption: dialogue.caption,
      speaker: dialogue.speaker,
      dialogueId: dialogue.dialogueId,
      dialogueAudio: dialogue.dialogueAudio,
      camera: this.camera,
      cameraEpoch: this.cameraEpoch,
      qte,
      task,
      qteOutcomes: { ...this.outcomes },
      debrief: this.debrief,
    };
  }

  private emit() {
    perfMetrics.recordEvent("flow.emit");
    this.snapshot = this.createSnapshot();
    this.listeners.forEach((listener) => listener());
  }
}
