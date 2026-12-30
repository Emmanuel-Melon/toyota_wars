"use client";

import { useEffect, useRef } from "react";
import { getNextMission } from "@toyota/missions";
import { useMission } from "@/store/missions/mission-selectors";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import {
  allOrderedMissions,
  getMissionOutro,
} from "@/lib/missions/missions.registry";
import type { GameState } from "../game.types";

/**
 * Auto-advance bridge: when a mission with an outro reaches "success" and its
 * end scene (debrief state -> "done") has played, restart the round on the
 * next mission in order — same path as MissionResultScreen's "Next" button.
 *
 * `sawEndScene` guards the commit where status flips to "success" while the
 * debrief state is still "done" from the mid-mission debrief: the outro must
 * observably go active -> done before we advance.
 */
export function MissionAdvanceBridge({ game }: { game: GameState }) {
  const { mission, status } = useMission();
  const flow = useMissionFlow();
  const sawEndSceneFor = useRef<string | null>(null);
  const advancedFor = useRef<string | null>(null);
  const recordedFor = useRef<string | null>(null);

  useEffect(() => {
    const missionId = mission?.id ?? null;
    if (status !== "success" || !mission || !missionId) {
      sawEndSceneFor.current = null;
      advancedFor.current = null;
      recordedFor.current = null;
      return;
    }

    const next = getNextMission(allOrderedMissions(), mission);

    if (!game.tutorialActive && recordedFor.current !== missionId) {
      recordedFor.current = missionId;
      game.recordMissionComplete(missionId, next?.id ?? null);
    }

    if ((getMissionOutro(missionId)?.steps.length ?? 0) === 0) return;

    if (flow.debrief === "active") {
      sawEndSceneFor.current = missionId;
      return;
    }

    if (
      flow.debrief !== "done" ||
      sawEndSceneFor.current !== missionId ||
      advancedFor.current === missionId
    ) {
      return;
    }

    if (!next) return;

    advancedFor.current = missionId;
    game.restartRound(next.id);
  }, [flow.debrief, game, mission, status]);

  return null;
}
