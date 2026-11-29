import { useMission } from "@/context/missions.context";
import { GameOverMenu } from "@/feature/menu/components/game-menu";
import { useMissionSession } from "@/feature/missions/components/mission-session";
import type { Team } from "@toyota/combat";
import { allOrderedMissions } from "@/lib/missions/missions.registry";
import { getNextMission } from "@toyota/missions";
import type { GameState } from "../game.types";
import { MissionResultMenu } from "../../missions/components/mission-overlay";

export function MissionResultScreen({ game }: { game: GameState }) {
  const { returnToSkirmish } = useMissionSession();
  const { mission, result } = useMission();
  const nextMission =
    result?.outcome === "success" && mission
      ? getNextMission(allOrderedMissions(), mission)
      : null;

  return (
    <MissionResultMenu
      onRetry={() => game.restartRound(mission?.id ?? null)}
      onNext={
        nextMission
          ? () => game.restartRound(nextMission.id)
          : undefined
      }
      onExit={() => {
        returnToSkirmish();
        game.clearPendingMission();
        game.setHasActiveRound(false);
        game.setMode("menu");
      }}
    />
  );
}

export function GameOverScreen({
  winner,
  game,
}: {
  winner: Team;
  game: GameState;
}) {
  return (
    <GameOverMenu winner={winner} onReplay={() => game.restartRound(null)} />
  );
}
