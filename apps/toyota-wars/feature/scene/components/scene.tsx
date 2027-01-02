"use client";

import { useCallback, useEffect, useRef } from "react";
import type * as THREE from "three";

// local scene components
import { PlayerPresenter, PlayerUnit } from "./player-unit";
import { PositionTracker } from "./position-tracker";
import { ReticleUpdater } from "./scene-reticle";

// shared libs
import { PLAYER_PALETTE } from "@/lib/palettes";

// contexts
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import {
  usePlayerBody,
  usePlayerFrameRefs,
  usePlayerIdentity,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import type { GlbWheelMountLike } from "@/lib/vehicles/raycast-vehicle.body";
import { useViewport } from "@/context/viewport-context";
import { VehicleStoreProvider } from "@/store/vehicle/vehicle-store-provider";

// features
import { PlayerCamera } from "@/feature/camera";
import { DroneRoamController } from "@/feature/drone/components/drone-roam-controller";
import { DamageWarningBridge } from "@/feature/combat/components/damage-warning-bridge";
import { EnemyArtilleryBarrage } from "@/feature/combat/components/enemy-artillery-barrage";
import { EnemyEngagementDirector } from "@/feature/combat/components/enemy-engagement-director";
import { MissionWaveDirector } from "@/feature/combat/components/mission-wave-director";
import { MusicDirector } from "@/feature/fx/components/music-director";
import { PerfScope } from "@/feature/debug/components/perf-scope";
import { AllyMoveMarker } from "@/feature/combat/components/ally-move-marker";
import { FireDesignationMarker } from "@/feature/combat/components/fire-designation-marker";
import { ReconMarkMarkers } from "@/feature/combat/components/recon-mark-marker";
import { VehicleCollisionSystem } from "@/feature/combat/components/vehicle-collision-system";
import { WreckMarkers } from "@/feature/combat/components/wreck-markers";
import { WreckPickupSystem } from "@/feature/combat/components/wreck-pickup-system";
import { KeyboardNavigator } from "@/feature/controls/components/keyboard-navigator";
import { PlayerController } from "@/feature/controls/components/player-controller";
import { FlowCameraController } from "@/feature/qte/components/flow-camera-controller";
import { MissionObjectiveMarker } from "@/feature/missions/components/mission-objective-marker";
import { MissionPositionBridge } from "@/feature/missions/components/mission-position-bridge";
import { ReconMarkTrackerUpdater } from "@/feature/missions/components/recon-mark-tracker";
import { AllyVehicles } from "@/feature/vehciles/components/ally-vehicles";
import { OpponentVehicles } from "@/feature/vehciles/components/opponent-vehicles";
import {
  GlbVehicle,
  preloadAllVehicleGlbs,
} from "@/feature/vehciles/components/glb-vehicle";
import { PlayerWeapon } from "@/feature/weapons/components/player-weapon";
import { ProjectileSystemLayer } from "@/feature/weapons/components/projectile-system-layer";
import { SpeedWindStreaksFx } from "@/feature/effects/components/speed-wind-streaks.fx";
import { TireRoosterDustFx } from "@/feature/effects/components/tire-rooster-dust.fx";
import { FailureSequenceBridge } from "./failure-sequence-bridge";

// stores
import { BattleResetEffects } from "@/store/battle/battle-store-provider";
import { useCombatStore } from "@/store/combat/combat-store-provider";

// hooks
import { useVehicleSwitching } from "@/feature/vehciles/hooks/use-vehicle-switching";
import { useWreckVisual } from "@/feature/vehciles/hooks/use-wreck-visual";

export function SceneContent() {
  const vehicleRef = useRef<THREE.Group | null>(null);
  const playerBody = usePlayerBody();
  const { isMobile } = useViewport();
  const onChassisReady = useCallback(
    (
      mounts: readonly GlbWheelMountLike[],
      wheelRadius: number,
      scale: number,
    ) => {
      playerBody.syncWheelGeometry(mounts, wheelRadius, scale);
    },
    [playerBody],
  );
  const arena = useArenaRuntime();
  const health = useCombatStore((state) => state.health);
  const controlledUnitId = useCombatStore((state) => state.controlledUnitId);
  const {
    controlledUnitId: playerUnitId,
    playerMaxHealth,
    playerLoadout,
    playerVehicle,
    playerWeapon,
    playerModel,
  } = usePlayerIdentity();
  const { playerPartHealth, destroyed } = usePlayerVitals();
  const {
    playerMotion,
    aimTargetRef,
    aimAlignedRef,
    celebrationRef,
    recoilRef,
    muzzleRef,
  } = usePlayerFrameRefs();
  const wrecked = useWreckVisual(destroyed);
  useVehicleSwitching();

  useEffect(() => {
    preloadAllVehicleGlbs();
  }, []);

  return (
    <PerfScope id="SceneContent">
      <FailureSequenceBridge />
      <MissionPositionBridge />
      <MissionObjectiveMarker />
      <BattleResetEffects />
      <PlayerUnit />
      <PositionTracker />
      <MissionWaveDirector />
      <EnemyEngagementDirector />
      <MusicDirector />
      <group name="fx:projectiles">
        <ProjectileSystemLayer />
      </group>
      <SpeedWindStreaksFx />
      <TireRoosterDustFx />
      <DamageWarningBridge />
      <EnemyArtilleryBarrage />
      <VehicleCollisionSystem />
      <WreckPickupSystem />
      <WreckMarkers />
      <FireDesignationMarker />
      <AllyMoveMarker />
      <ReconMarkMarkers />
      <PerfScope id="OpponentVehicles">
        <group name="units:opponents">
          <OpponentVehicles />
        </group>
      </PerfScope>
      <PerfScope id="AllyVehicles">
        <group name="units:allies">
          <AllyVehicles />
        </group>
      </PerfScope>
      <PlayerPresenter vehicleRef={vehicleRef} />
      <VehicleStoreProvider
        key={playerUnitId}
        value={{
          unitId: playerUnitId,
          team: "ally",
          palette: PLAYER_PALETTE,
          model: playerModel,
          platform: playerVehicle.id,
          weapon: playerWeapon,
          health: health[playerUnitId] ?? playerMaxHealth,
          maxHealth: playerMaxHealth,
          partHealth: playerPartHealth,
          wrecked,
          destructionActive: destroyed,
          vehicleRef,
          muzzleRef,
          aimTargetRef,
          aimAlignedRef,
          celebrationRef,
          recoilRef,
          motionRef: playerMotion,
          onChassisReady,
        }}
      >
        <PerfScope id="PlayerVehicle">
          <group name="units:player">
            <GlbVehicle
              position={[
                arena.playerSpawn[0],
                arena.terrain.getVehicleHeight(
                  arena.playerSpawn[0],
                  arena.playerSpawn[1],
                ),
                arena.playerSpawn[1],
              ]}
              rotationY={arena.playerHeading}
              showHealthBar={false}
            />
          </group>
        </PerfScope>
      </VehicleStoreProvider>
      <PlayerCamera />
      <DroneRoamController />
      <FlowCameraController />
      {!isMobile && <KeyboardNavigator />}
      <PlayerController />
      <PlayerWeapon />
      <ReticleUpdater />
      <ReconMarkTrackerUpdater />
    </PerfScope>
  );
}
