"use client";

import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import { useMission } from "@/store/missions/mission-selectors";
import { resetDroneSignal } from "@/store/drone-signal/drone-signal-store";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import {
  useCameraModeActions,
  useCameraModeValue,
} from "@/store/camera-mode/camera-mode-selectors";
import { SQUAD_DIRECTIVE } from "@/lib/squad/squad.types";
import type { FlowSnapshot } from "@/lib/mission-flow/mission-flow.types";
import {
  getMissionDebrief,
  getMissionFlow,
} from "@/lib/missions/missions.registry";
import { transmitRadio } from "@/lib/radio/radio.store";
import { enemyMovementTransmission } from "@/feature/radio/radio-copy";
import {
  FIRST_CONTACT_ENGAGEMENT_IDS,
  FIRST_CONTACT_OBJECTIVE_IDS,
} from "@/lib/missions/data/first-contact/ids";
import { MissionFlowRunner } from "./mission-flow.store";

const MissionFlowContext = createContext<MissionFlowRunner | null>(null);

export function MissionFlowProvider({ children }: { children: ReactNode }) {
  const combatApi = useCombatStoreApi();
  const [runner] = useState(
    () =>
      new MissionFlowRunner({
        onStepEnter: (step) => {
          if (step.id === FIRST_CONTACT_ENGAGEMENT_IDS.enemyApproach) {
            combatApi
              .getState()
              .setEnemySquadDirective("scouts", SQUAD_DIRECTIVE.ADVANCE);
            transmitRadio(enemyMovementTransmission());
          }
        },
      }),
  );

  useEffect(
    () => () => {
      runner.reset();
      resetDroneSignal();
    },
    [runner],
  );

  return (
    <MissionFlowContext.Provider value={runner}>
      <MissionFlowBridge runner={runner} />
      {children}
    </MissionFlowContext.Provider>
  );
}

function MissionFlowBridge({ runner }: { runner: MissionFlowRunner }) {
  const { mission, status, objectives } = useMission();
  const mode = useCameraModeValue();
  const { setMode } = useCameraModeActions();
  const combatApi = useCombatStoreApi();
  const missionId = mission?.id ?? null;
  const startedMissionId = useRef<string | null>(missionId);
  const startedDebriefFor = useRef<string | null>(null);

  useEffect(() => {
    if (!missionId) {
      startedMissionId.current = null;
      resetDroneSignal();
      return;
    }

    if (status === "idle" || status === "briefing") {
      startedMissionId.current = null;
      resetDroneSignal();
    }

    if (status !== "active" || startedMissionId.current === missionId) return;

    const script = getMissionFlow(missionId);
    if (!script) return;

    startedMissionId.current = missionId;
    resetDroneSignal();
    combatApi.getState().clearReconMarks();
    runner.start(script);
  }, [combatApi, missionId, runner, status]);

  useEffect(() => {
    if (status !== "success" && status !== "failed") {
      if (status === "idle" || status === "briefing") {
        startedDebriefFor.current = null;
      }
      return;
    }

    resetDroneSignal();
    combatApi.getState().clearReconMarks();

    if (status === "failed") {
      startedDebriefFor.current = null;
      runner.reset();
      return;
    }

    if (!missionId || startedDebriefFor.current === missionId) return;

    const debrief = getMissionDebrief(missionId);
    if (!debrief || debrief.steps.length === 0) {
      if (runner.getSnapshot().phase !== "gameplay") runner.reset();
      return;
    }

    startedDebriefFor.current = missionId;
    runner.startDebrief(debrief);
  }, [combatApi, missionId, runner, status]);

  // Post-combat debrief: once the scouts are wiped while the mission is still
  // active (e.g. a return-to-base objective remains), play the debrief
  // cutscene, then resume gameplay. The success path above remains as the
  // fallback for missions whose last goal also ends the fight.
  useEffect(() => {
    if (
      status !== "active" ||
      missionId !== "first-contact" ||
      startedDebriefFor.current === missionId
    ) {
      return;
    }

    const hostilesDown = objectives.some(
      (objective) =>
        objective.id === FIRST_CONTACT_OBJECTIVE_IDS.clearScouts &&
        objective.status === "complete",
    );
    if (!hostilesDown) return;

    const debrief = getMissionDebrief(missionId);
    if (!debrief || debrief.steps.length === 0) return;

    startedDebriefFor.current = missionId;
    combatApi.getState().clearReconMarks();
    runner.startDebrief(debrief);
  }, [combatApi, missionId, objectives, runner, status]);

  useEffect(() => {
    const sync = () => {
      const snap = runner.getSnapshot();
      const task = snap.task;
      if (snap.phase === "gameplay" && task && !task.completed) {
        if (task.kind === "exit-drone" && mode !== "drone") {
          runner.completeTask(task.id);
        }
        return;
      }
      if (snap.phase !== "gameplay" && mode === "drone") {
        setMode("chase");
      }
    };
    sync();
    return runner.subscribe(sync);
  }, [mode, runner, setMode]);

  return null;
}

export function useMissionFlowRunner(): MissionFlowRunner {
  const runner = useContext(MissionFlowContext);
  if (!runner) {
    throw new Error(
      "useMissionFlowRunner must be used inside <MissionFlowProvider>",
    );
  }
  return runner;
}

export function useMissionFlow(): FlowSnapshot {
  const runner = useMissionFlowRunner();
  return useSyncExternalStore(
    runner.subscribe,
    runner.getSnapshot,
    runner.getSnapshot,
  );
}
