"use client";

import type { ReactNode } from "react";
import { CameraLookProvider } from "@/feature/camera/camera-look.context";
import {
  CombatStoreProvider,
  useCombatStore,
} from "@/store/combat/combat-store-provider";
import { useMission } from "@/store/missions/mission-selectors";
import { ArenaStoreProvider } from "@/store/arena/arena-store-provider";
import { CameraModeStoreProvider } from "@/store/camera-mode/camera-mode-store-provider";
import { BarkStoreProvider } from "@/store/barks/bark-store-provider";
import { PlayerStoreProvider } from "@/store/player/player-store-provider";
import { TargetsStoreProvider } from "@/store/targets/targets-store-provider";
import type { GameMode } from "@/feature/game/game.types";
import {
  MissionFlowProvider,
  useMissionFlow,
} from "@/feature/mission-flow/mission-flow.context";
import { MissionSessionProvider } from "@/feature/missions/components/mission-session";
import { DEFAULT_PLAYER_LOADOUT } from "@/lib/vehicles/vehicle.config";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";
import { DroneRoamProvider } from "@/feature/drone/components/drone-roam.context";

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
    <ArenaStoreProvider>
      <CombatStoreProvider>
        <MissionSessionProvider>
          <CameraModeStoreProvider>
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
          </CameraModeStoreProvider>
        </MissionSessionProvider>
      </CombatStoreProvider>
    </ArenaStoreProvider>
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
  const failing =
    mode === "playing" &&
    (status === "failed" || (winner === "enemy" && !missionActive));
  const missionSucceeded = status === "success";
  const basePaused =
    !graphicsReady ||
    uiBlocked ||
    mode !== "playing" ||
    missionSucceeded ||
    (winner === "ally" && !missionActive);
  const paused = basePaused || flowPhase === "cutscene";

  return (
    <TargetsStoreProvider playerModel={loadout.model}>
      <PlayerStoreProvider
        paused={paused}
        inputLocked={failing}
        loadout={loadout}
      >
        <BarkStoreProvider>
          <CameraLookProvider screenMode={mode}>{children}</CameraLookProvider>
        </BarkStoreProvider>
      </PlayerStoreProvider>
    </TargetsStoreProvider>
  );
}
