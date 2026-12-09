"use client";

import { useCallback, useEffect, useRef } from "react";
import { useMission } from "@/store/missions/mission-selectors";
import {
  useCombatEvents,
  useSquadOrders,
} from "@/store/combat/combat-selectors";
import { usePlayerVitals } from "@/store/player/player-selectors";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { COMBAT_CONFIG } from "@toyota/combat";
import type { RadioTransmission } from "@/lib/radio/radio.types";
import {
  dismissRadio,
  resetRadio,
  transmitRadio,
} from "@/lib/radio/radio.store";
import type { SquadDirective } from "@/lib/squad/squad.types";
import type { ObjectiveStatus } from "@toyota/missions";
import {
  allyDownTransmission,
  directiveTransmission,
  enemyDownTransmission,
  flowOutcomeTransmission,
  flowStepTransmission,
  formationTransmission,
  hullCriticalTransmission,
  missionBriefingTransmission,
  missionNoticeTransmission,
  objectiveListTransmission,
  objectiveTransmission,
  playerDownTransmission,
  takingFireTransmission,
  tutorialStepTransmission,
} from "../radio-copy";

type Props = {
  active: boolean;
  round: number;
  tutorialActive: boolean;
  tutorialStep: number;
  canTransmitBriefing?: boolean;
};

const ROUTINE_CHATTER_COOLDOWN_MS = 4000;
const HEALTH_RESET_FRACTION = 0.45;
const BRIEFING_HIDE_MS = 30000;

export function RadioBridge({
  active,
  round,
  tutorialActive,
  tutorialStep,
  canTransmitBriefing = true,
}: Props) {
  const { mission, notice, objectives } = useMission();
  const flow = useMissionFlow();
  const { allyDirective, allyFormation } = useSquadOrders();
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();

  const lastNoticeRef = useRef<string | null>(null);
  const lastTutorialRef = useRef<string | null>(null);
  const lastFlowStepRef = useRef<string | null>(null);
  const flowRoundRef = useRef(round);
  const flowOutcomesRef = useRef<
    Record<string, "success" | "failure" | "skipped">
  >({});
  const objectiveRoundRef = useRef(round);
  const objectiveStatusesRef = useRef<Record<string, ObjectiveStatus>>({});
  const directiveStateRef = useRef<{
    round: number;
    directive: SquadDirective;
  } | null>(null);
  const formationStateRef = useRef<{
    round: number;
    formation: string;
  } | null>(null);
  const lowHealthRoundRef = useRef(round);
  const lowHealthRef = useRef(false);
  const lastRoutineChatterAtRef = useRef(0);
  const briefingSentRef = useRef(false);

  const sendAllyChatter = useCallback((transmission: RadioTransmission) => {
    const now = Date.now();
    if (
      transmission.priority === "routine" &&
      now - lastRoutineChatterAtRef.current < ROUTINE_CHATTER_COOLDOWN_MS
    )
      return;

    lastRoutineChatterAtRef.current = now;
    transmitRadio(transmission);
  }, []);

  useEffect(() => {
    lastNoticeRef.current = null;
    lastTutorialRef.current = null;
    lastFlowStepRef.current = null;
    flowRoundRef.current = round;
    flowOutcomesRef.current = {};
    objectiveRoundRef.current = round;
    objectiveStatusesRef.current = {};
    directiveStateRef.current = null;
    formationStateRef.current = null;
    lowHealthRoundRef.current = round;
    lowHealthRef.current = false;
    briefingSentRef.current = false;
    resetRadio();
  }, [round]);

  useEffect(() => {
    if (!active || !canTransmitBriefing || briefingSentRef.current || !mission)
      return;

    briefingSentRef.current = true;
    const briefing = missionBriefingTransmission(round, mission);
    const objectiveTransmissions = objectives
      .filter((objective) => !objective.hidden)
      .map((objective) => objectiveListTransmission(round, objective));

    transmitRadio(briefing);
    for (const transmission of objectiveTransmissions) {
      transmitRadio(transmission);
    }

    const ids = [briefing.id, ...objectiveTransmissions.map((t) => t.id)];
    const timer = setTimeout(() => dismissRadio(ids), BRIEFING_HIDE_MS);
    return () => clearTimeout(timer);
  }, [active, canTransmitBriefing, mission, objectives, round]);

  useEffect(() => {
    if (!active) return;
    if (!notice) return;

    const key = `${round}:${notice.id}`;
    if (lastNoticeRef.current === key) return;

    lastNoticeRef.current = key;
    transmitRadio(missionNoticeTransmission(round, notice));
  }, [active, notice, round]);

  useEffect(() => {
    if (!active) return;
    if (!tutorialActive) {
      lastTutorialRef.current = null;
      return;
    }

    const transmission = tutorialStepTransmission(round, tutorialStep);
    if (!transmission || lastTutorialRef.current === transmission.id) return;

    lastTutorialRef.current = transmission.id;
    transmitRadio(transmission);
  }, [active, round, tutorialActive, tutorialStep]);

  useEffect(() => {
    if (!active) return;
    if (flowRoundRef.current !== round) {
      flowRoundRef.current = round;
      flowOutcomesRef.current = {};
      lastFlowStepRef.current = null;
    }

    const key =
      flow.sequenceId && flow.stepId
        ? `${flow.sequenceId}:${flow.stepId}`
        : null;

    if (key && key !== lastFlowStepRef.current) {
      lastFlowStepRef.current = key;
      const transmission = flowStepTransmission(round, flow);
      if (transmission) transmitRadio(transmission);
    }

    const outcome = flow.qte?.outcome;
    if (!key || !outcome || flowOutcomesRef.current[key] === outcome) return;

    flowOutcomesRef.current[key] = outcome;
    sendAllyChatter(flowOutcomeTransmission(round, flow, outcome));
  }, [active, flow, round, sendAllyChatter]);

  useEffect(() => {
    if (!active) return;
    if (objectiveRoundRef.current !== round) {
      objectiveRoundRef.current = round;
      objectiveStatusesRef.current = {};
    }

    for (const objective of objectives) {
      const previous = objectiveStatusesRef.current[objective.id];
      objectiveStatusesRef.current[objective.id] = objective.status;
      if (
        previous &&
        previous !== objective.status &&
        (objective.status === "complete" || objective.status === "failed")
      ) {
        sendAllyChatter(objectiveTransmission(round, objective));
      }
    }
  }, [active, objectives, round, sendAllyChatter]);

  useEffect(() => {
    if (!active) return;

    const state = directiveStateRef.current;
    if (!state || state.round !== round) {
      directiveStateRef.current = { round, directive: allyDirective };
      return;
    }
    if (state.directive === allyDirective) return;

    directiveStateRef.current = { round, directive: allyDirective };
    sendAllyChatter(directiveTransmission(round, allyDirective, Date.now()));
  }, [active, allyDirective, round, sendAllyChatter]);

  useEffect(() => {
    if (!active) return;

    const state = formationStateRef.current;
    if (!state || state.round !== round) {
      formationStateRef.current = { round, formation: allyFormation };
      return;
    }
    if (state.formation === allyFormation) return;

    formationStateRef.current = { round, formation: allyFormation };
    sendAllyChatter(formationTransmission(round, allyFormation, Date.now()));
  }, [active, allyFormation, round, sendAllyChatter]);

  useEffect(() => {
    if (!active) return;

    const unsubscribe = [
      events.on("unitDestroyed", ({ unitId, killerTeam, victimTeam }) => {
        if (victimTeam === "ally") {
          sendAllyChatter(allyDownTransmission(round, unitId));
        } else if (victimTeam === "enemy" && killerTeam === "ally") {
          sendAllyChatter(enemyDownTransmission(round, unitId));
        }
      }),
      events.on("playerDestroyed", () => {
        sendAllyChatter(playerDownTransmission(round));
      }),
      events.on("takingFire", () => {
        sendAllyChatter(takingFireTransmission(round));
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, sendAllyChatter]);

  useEffect(() => {
    if (!active) return;
    if (lowHealthRoundRef.current !== round) {
      lowHealthRoundRef.current = round;
      lowHealthRef.current = false;
    }

    const ratio = playerHealth / playerMaxHealth;

    if (
      ratio <= COMBAT_CONFIG.PLAYER_DANGER_HEALTH_FRACTION &&
      !lowHealthRef.current
    ) {
      lowHealthRef.current = true;
      sendAllyChatter(hullCriticalTransmission(round));
    } else if (ratio >= HEALTH_RESET_FRACTION) {
      lowHealthRef.current = false;
    }
  }, [active, playerHealth, playerMaxHealth, round, sendAllyChatter]);

  return null;
}
