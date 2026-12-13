// apps/toyota-wars/feature/scene/scene-providers.tsx
"use client";

import type { ReactNode } from "react";
import { Physics } from "@react-three/rapier";
import { BarkStoreProvider } from "@/store/barks/bark-store-provider";
import { FxStoreProvider } from "@/store/fx/fx-store-provider";
import {
  MissionClock,
  MissionStoreProvider,
} from "@/store/missions/mission-store-provider";
import { BattleStoreProvider } from "@/store/battle/battle-store-provider";
import { QuarksStoreProvider } from "@/store/quarks/quarks-store-provider";
import { MissionFlowClock } from "@/feature/mission-flow/components/mission-flow-clock";
import type { MissionRunner } from "@toyota/missions";
import { FrameLoopProvider, GameLoopDriver } from "@/render-loop";
import { Mission2OpeningDirector } from "../missions/components/mission-2-opening-director";
import { PlainsEnvironment } from "../terrain/components/plains-environment";
import { VehicleTrackDecals } from "../terrain/components/vehicle-track-decals";
import { SceneReadyProbe } from "./components/scene-ready-probe";

type Props = {
  children: ReactNode;
  runner: MissionRunner;
  paused: boolean;
  onReady: () => void;
};

export function SceneProviders({ children, runner, paused, onReady }: Props) {
  return (
    <MissionStoreProvider runner={runner}>
      <FrameLoopProvider>
        <GameLoopDriver />
        <MissionFlowClock />
        <MissionClock paused={paused} />
        <Physics>
          <PlainsEnvironment />
          <QuarksStoreProvider paused={paused}>
            <FxStoreProvider>
              <BarkStoreProvider>
                <BattleStoreProvider>
                  <VehicleTrackDecals />
                  <Mission2OpeningDirector />
                  <SceneReadyProbe onReady={onReady} />
                  {children}
                </BattleStoreProvider>
              </BarkStoreProvider>
            </FxStoreProvider>
          </QuarksStoreProvider>
        </Physics>
      </FrameLoopProvider>
    </MissionStoreProvider>
  );
}