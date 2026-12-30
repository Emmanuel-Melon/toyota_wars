"use client";

import "@/lib/missions/missions.init";

import { ViewportProvider, useViewport } from "@/context/viewport-context";
import { PerfOverlay } from "@/feature/debug/components/perf-overlay";
import { DirectorDebugOverlay } from "@/feature/debug/components/director-debug-overlay";
import { LoadingScreen } from "@/feature/game/components/loading-screen";
import { GameView } from "@/feature/game/components/game-view";
import { RotateDeviceOverlay } from "@/feature/game/components/rotate-device-overlay";
import { useGameState } from "@/feature/game/hooks/use-game-state";
import { GameProviders } from "@/game/game-providers";
import { TutorialGatesStoreProvider } from "./store/tutorial/tutorial-gates-store-provider";

export function Game() {
  return (
    <ViewportProvider>
      <GameShell />
    </ViewportProvider>
  );
}

function GameShell() {
  const game = useGameState();
  const { isMobile, isPortrait } = useViewport();
  const rotateGateActive =
    isMobile && isPortrait && game.mode === "playing" && game.graphicsReady;

  return (
    <main
      ref={game.shellRef}
      className="game-shell relative overflow-hidden bg-[#c7b18b]"
    >
      <TutorialGatesStoreProvider
        active={game.tutorialActive}
        step={game.tutorialStep}
        onAdvance={game.advanceTutorial}
      >
        <GameProviders
          key={game.round}
          mode={game.mode}
          loadout={game.playerLoadout}
          graphicsReady={game.graphicsReady}
          uiBlocked={rotateGateActive}
        >
          <GameView game={game} onSceneReady={game.markGraphicsReady} />
        </GameProviders>
      </TutorialGatesStoreProvider>
      {!game.graphicsReady && <LoadingScreen />}
      {rotateGateActive && <RotateDeviceOverlay />}
      <PerfOverlay />
      <DirectorDebugOverlay />
    </main>
  );
}
