"use client";

import type { ReactNode } from "react";
import { ArenaProvider } from "@/context/arena-context";
import { CameraModeProvider } from "@/context/camera-mode-context";
import { CameraLookProvider } from "@/feature/camera/camera-look.context";
import { DroneRoamProvider } from "@/feature/camera/drone-roam.context";
import {
  CombatStoreProvider,
  useCombatStore,
} from "@/store/combat-store-provider";
import { useMission } from "@/context/missions.context";
import { PlayerStoreProvider } from "@/store/player-store-provider";
import { RadarProvider } from "@/context/radar-context";
import { TargetsStoreProvider } from "@/store/targets-store-provider";
import type { GameMode } from "@/feature/game/game.types";
import {
  MissionFlowProvider,
  useMissionFlow,
} from "@/feature/mission-flow/mission-flow.context";
import { MissionSessionProvider } from "@/feature/missions/components/mission-session";
import { DEFAULT_PLAYER_LOADOUT } from "@/lib/vehicles/vehicle.config";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";

export function GameProviders({
  children,
  mode,
  loadout = DEFAULT_PLAYER_LOADOUT,
  graphicsReady,
  uiBlocked = false,
}: {
  children: ReactNode;
  mode: GameMode;
  loadout?: VehicleLoadout;
  graphicsReady: boolean;
  uiBlocked?: boolean;
}) {
  return (
    <ArenaProvider>
      <CombatStoreProvider>
        <MissionSessionProvider>
          <RadarProvider>
            <CameraModeProvider>
              <DroneRoamProvider>
                <MissionFlowProvider>
                  <GameRuntime
                    mode={mode}
                    loadout={loadout}
                    graphicsReady={graphicsReady}
                    uiBlocked={uiBlocked}
                  >
                    {children}
                  </GameRuntime>
                </MissionFlowProvider>
              </DroneRoamProvider>
            </CameraModeProvider>
          </RadarProvider>
        </MissionSessionProvider>
      </CombatStoreProvider>
    </ArenaProvider>
  );
}

function GameRuntime({
  children,
  mode,
  loadout,
  graphicsReady,
  uiBlocked,
}: {
  children: ReactNode;
  mode: GameMode;
  loadout: VehicleLoadout;
  graphicsReady: boolean;
  uiBlocked: boolean;
}) {
  const winner = useCombatStore((state) => state.winner);
  const { status } = useMission();
  const { phase: flowPhase } = useMissionFlow();
  const missionActive = status === "briefing" || status === "active";
  const missionFinished = status === "success" || status === "failed";
  const basePaused =
    !graphicsReady ||
    uiBlocked ||
    mode !== "playing" ||
    missionFinished ||
    (winner !== null && !missionActive);
  const paused = basePaused || flowPhase === "cutscene";

  return (
    <TargetsStoreProvider playerModel={loadout.model}>
      <PlayerStoreProvider paused={paused} loadout={loadout}>
        <CameraLookProvider screenMode={mode}>{children}</CameraLookProvider>
      </PlayerStoreProvider>
    </TargetsStoreProvider>
  );
}
