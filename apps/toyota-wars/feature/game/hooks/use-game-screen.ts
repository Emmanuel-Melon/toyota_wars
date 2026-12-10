"use client";

import { useMission } from "@/store/missions/mission-selectors";
import { useCombatOutcome } from "@/store/combat/combat-selectors";
import type { FlowSnapshot } from "@/lib/mission-flow/mission-flow.types";
import {
  allOrderedMissions,
  getMissionDebrief,
  getMissionOutro,
} from "@/lib/missions/missions.registry";
import { getNextMission } from "@toyota/missions";
import type { GameMode, GameScreen } from "../game.types";

/**
 * Resolves the single screen to render. Encodes the precedence rules that
 * were previously a nested ternary:
 *
 *   mission-finished > game-over > playing > mission-select > vehicle-select > menu
 */
export function useGameScreen(
  mode: GameMode,
  flow: FlowSnapshot,
): GameScreen {
  const { winner } = useCombatOutcome();
  const { mission, status } = useMission();

  const missionFinished = status === "success" || status === "failed";
  if (missionFinished) {
    const debriefPending =
      status === "success" &&
      mission !== null &&
      getMissionDebrief(mission.id) !== undefined &&
      flow.debrief !== "done";
    // Missions with an outro auto-advance to the next mission once the end
    // scene finishes — stay on "playing" until MissionAdvanceBridge restarts.
    const advancePending =
      status === "success" &&
      mission !== null &&
      (getMissionOutro(mission.id)?.steps.length ?? 0) > 0 &&
      getNextMission(allOrderedMissions(), mission) !== null;

    return {
      kind: debriefPending || advancePending ? "playing" : "mission-result",
    };
  }

  const missionActive = status === "briefing" || status === "active";
  if (
    winner &&
    !missionActive &&
    mode !== "vehicle-select" &&
    mode !== "mission-select" &&
    mode !== "new-game" &&
    mode !== "survival"
  ) {
    return { kind: "game-over", winner };
  }

  if (mode === "playing") return { kind: "playing" };
  if (mode === "new-game") return { kind: "new-game" };
  if (mode === "survival") return { kind: "survival" };
  if (mode === "mission-select") return { kind: "mission-select" };
  if (mode === "vehicle-select") return { kind: "vehicle-select" };
  return {
    kind: "main-menu",
    subMode: mode === "settings" ? "settings" : "menu",
  };
}
