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
  getMissionOutro,
} from "@/lib/missions/missions.registry";
import { transmitRadio } from "@/lib/radio/radio.store";
import { enemyMovementTransmission } from "@/feature/radio/radio-copy";
import {
  FIRST_CONTACT_ENGAGEMENT_IDS,
  FIRST_CONTACT_OBJECTIVE_IDS,
} from "@/lib/missions/data/01-first-contact/ids";
import { CUT_THE_HEAD_OBJECTIVE_IDS } from "@/lib/missions/data/03-cut-the-head/ids";
import { MissionFlowRunner } from "./mission-flow.store";

const MissionFlowContext = createContext<MissionFlowRunner | null>(null);

const MID_MISSION_DEBRIEF_OBJECTIVE: Record<string, string> = {
  "first-contact": FIRST_CONTACT_OBJECTIVE_IDS.clearScouts,
  "cut-the-head": CUT_THE_HEAD_OBJECTIVE_IDS.killLeader,
};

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
  const { mission, status, objectives, activeObjective } = useMission();
  const mode = useCameraModeValue();
  const { setMode } = useCameraModeActions();
  const combatApi = useCombatStoreApi();
  const missionId = mission?.id ?? null;
  const startedMissionId = useRef<string | null>(missionId);
  const startedDebriefFor = useRef<string | null>(null);
  const startedFinishFor = useRef<string | null>(null);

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

  // Mission-success end scene: play the debrief (unless the mid-mission
  // trigger already ran it) followed by the mission's outro, if any. Missions
  // with an outro auto-advance to the next mission once it finishes.
  useEffect(() => {
    if (status !== "success" && status !== "failed") {
      if (status === "idle" || status === "briefing") {
        startedDebriefFor.current = null;
        startedFinishFor.current = null;
      }
      return;
    }

    resetDroneSignal();
    combatApi.getState().clearReconMarks();

    if (status === "failed") {
      startedDebriefFor.current = null;
      startedFinishFor.current = null;
      runner.reset();
      return;
    }

    if (!missionId || startedFinishFor.current === missionId) return;

    const snapshot = runner.getSnapshot();
    if (snapshot.debrief === "active") return;

    const debrief = getMissionDebrief(missionId);
    const outro = getMissionOutro(missionId);
    const steps = [
      ...(snapshot.debrief === "done" ? [] : (debrief?.steps ?? [])),
      ...(outro?.steps ?? []),
    ];

    if (steps.length === 0) {
      if (snapshot.phase !== "gameplay") runner.reset();
      return;
    }

    startedFinishFor.current = missionId;
    runner.startDebrief({ id: `${missionId}-end`, steps });
  }, [combatApi, missionId, runner, status]);

  // Post-combat debrief: once the mission's combat goal is complete while the
  // mission is still active (e.g. a regroup/return-to-base objective remains),
  // play the debrief cutscene, then resume gameplay. The success path above
  // remains as the fallback for missions whose last goal also ends the fight.
  useEffect(() => {
    if (
      status !== "active" ||
      !missionId ||
      startedDebriefFor.current === missionId
    ) {
      return;
    }

    const triggerObjectiveId = MID_MISSION_DEBRIEF_OBJECTIVE[missionId];
    if (!triggerObjectiveId) return;

    const combatGoalDown = objectives.some(
      (objective) =>
        objective.id === triggerObjectiveId && objective.status === "complete",
    );
    if (!combatGoalDown) return;

    const debrief = getMissionDebrief(missionId);
    if (!debrief || debrief.steps.length === 0) return;

    startedDebriefFor.current = missionId;
    runner.startDebrief(debrief);
  }, [missionId, objectives, runner, status]);

  useEffect(() => {
    if (status !== "active") return;
    combatApi
      .getState()
      .setAutoReconMark(activeObjective?.targetPoint ?? null);
  }, [activeObjective, combatApi, status]);

  useEffect(() => {
    const sync = () => {
      const snap = runner.getSnapshot();
      const task = snap.task;
      const contactLocked =
        status === "active" &&
        snap.phase === "gameplay" &&
        !!task &&
        !task.completed &&
        task.locksContact;
      combatApi.getState().setContactLocked(contactLocked);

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
  }, [combatApi, mode, runner, setMode, status]);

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
