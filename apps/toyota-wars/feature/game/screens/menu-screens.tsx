import { GameMenu, SurvivalMenu } from "@/feature/menu/components/game-menu";
import type { GameState } from "../game.types";

export function SurvivalScreen({ game }: { game: GameState }) {
  return <SurvivalMenu onBack={() => game.setMode("menu")} />;
}

export function MainMenuScreen({
  game,
  subMode,
  fadeIn,
}: {
  game: GameState;
  subMode: "menu" | "settings";
  fadeIn: boolean;
}) {
  return (
    <GameMenu
      mode={subMode}
      canResume={game.hasActiveRound}
      canContinue={game.savedCampaign !== null}
      fadeIn={fadeIn}
      onPlay={() => game.setMode("playing")}
      onContinue={game.continueCampaign}
      onNewGame={game.startNewCampaign}
      onSurvival={game.openSurvival}
      onHowToPlay={game.startTutorial}
      onOpenSettings={() => game.setMode("settings")}
      onBack={() => game.setMode("menu")}
    />
  );
}
