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
import { getMissionFlow } from "@/lib/missions/missions.registry";
import { transmitRadio } from "@/lib/radio/radio.store";
import { enemyMovementTransmission } from "@/feature/radio/radio-copy";
import { FIRST_CONTACT_ENEMY_APPROACH_ID } from "@/lib/missions/data/first-contact/ids";
import { MissionFlowRunner } from "./mission-flow.store";

const MissionFlowContext = createContext<MissionFlowRunner | null>(null);

export function MissionFlowProvider({ children }: { children: ReactNode }) {
  const combatApi = useCombatStoreApi();
  const [runner] = useState(
    () =>
      new MissionFlowRunner({
        onStepEnter: (step) => {
          if (step.id === FIRST_CONTACT_ENEMY_APPROACH_ID) {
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
  const { mission, status } = useMission();
  const mode = useCameraModeValue();
  const { setMode } = useCameraModeActions();
  const combatApi = useCombatStoreApi();
  const missionId = mission?.id ?? null;
  const startedMissionId = useRef<string | null>(missionId);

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
    if (status !== "success" && status !== "failed") return;
    if (runner.getSnapshot().phase !== "gameplay") runner.reset();
    resetDroneSignal();
    combatApi.getState().clearReconMarks();
  }, [combatApi, runner, status]);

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
