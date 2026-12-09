"use client";

import type { RefObject } from "react";
import { useCameraModeValue } from "@/store/camera-mode/camera-mode-selectors";
import { useDroneSignal } from "@/store/drone-signal/drone-signal-store";
import { useViewport } from "@/context/viewport-context";
import { DroneRoamOverlay } from "@/feature/camera/components/drone-roam-overlay";
import { isRoamMode } from "@/feature/camera/camera.types";
import { CombatTelemetry } from "@/feature/combat/components/combat-telemetry";
import { DangerVignette } from "@/feature/combat/components/danger-vignette";
import { DamageIndicatorHud } from "@/feature/combat/components/damage-indicator-hud";
import { PlayerHealthBar } from "@/feature/combat/components/player-health-bar";
import type { GameState } from "@/feature/game/game.types";
import { TacticalDrawer } from "@/feature/game/components/tactical-drawer";
import { MissionMinimap } from "@/feature/missions/components/mission-minimap";
import { SceneReticle } from "@/feature/scene/components/scene-reticle";
import { Speedometer } from "@/feature/vehciles/components/speedometer";
import { VehicleStatusPanel } from "@/feature/vehciles/components/vehicle-status-panel";
import layout from "@/feature/hud/components/hud-layout.module.css";
import { HudPanel } from "@/feature/hud/components/hud-parts";

type Props = { game: GameState; shellRef: RefObject<HTMLElement | null> };

export function PlayingHud({ game, shellRef }: Props) {
  const { isMobile } = useViewport();
  const mode = useCameraModeValue();
  const jammingLevel = useDroneSignal((s) => s.jammingLevel);

  if (isRoamMode(mode)) return <DroneRoamOverlay jammingLevel={jammingLevel} />;

  return (
    <>
      <DangerVignette />
      {isMobile ? (
        <>
          <PlayerHealthBar compact />
          <Speedometer compact />
          <VehicleStatusPanel compact />
          <TacticalDrawer game={game} />
        </>
      ) : (
        <>
          <div className={layout.desktopMapCluster}>
            <div className={layout.desktopMap}>
              <MissionMinimap />
            </div>
            <Speedometer />
          </div>
          <PlayerHealthBar />
          <VehicleStatusPanel />
        </>
      )}
      <DamageIndicatorHud />
      <SceneReticle containerRef={shellRef} />
    </>
  );
}
