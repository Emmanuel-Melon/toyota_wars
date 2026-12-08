# Providers

Toyota Wars uses React context at three levels: the **DOM shell** (game state shared with HUD/menus), the **Canvas scene** (R3F is a separate React root — context does not cross it), and **per-entity** providers (one vehicle / one squad at a time).

## Provider tree

```
<GameProviders>                        game/game-providers.tsx
├── ArenaStoreProvider   store/arena/arena-store-provider.tsx
├── CombatProvider                     context/combat-context.tsx
├── MissionSessionProvider             feature/missions/mission-session.tsx
│   └── MissionStoreProvider           store/mission-store-provider.tsx
├── RadarProvider                      context/radar-context.tsx
├── CameraModeProvider                 context/camera-mode-context.tsx
└── DroneRoamProvider                  feature/camera/drone-roam.context.tsx
    └── GameRuntime                    (computes `paused`)
        ├── TargetsProvider            context/targets-context.tsx
        └── PlayerProvider             context/player-context.tsx
            └── <Render /> → <Canvas>   render.tsx
                └── SceneProviders     feature/scene/scene-providers.tsx
                    ├── MissionStoreProvider
                    └── FrameLoopProvider  render-loop.tsx
                        ├── GameLoopDriver
                        ├── MissionClock
                        └── <Physics> (rapier)
                            ├── PlainsEnvironment
                            └── QuarksProvider   feature/effects/quarks-provider.tsx
                                └── FxProvider   context/fx-context.tsx
                                    └── BattleStoreProvider   store/battle/battle-store-provider.tsx
                                        └── …scene objects…
                                             ├── VehicleStoreProvider (per vehicle, in scene.tsx / vehicle-visuals)
                                            └── SquadProvider     (per squad, in squad-vehicles.tsx)
```

## DOM shell providers

Mounted once in `game/game-providers.tsx`. These are visible to both the HUD (outside `<Canvas>`) and scene components that consume them through props/refs.

| Provider                 | File                                    | Holds                                                                                                                                                                                                                                                                      | Key consumers                                                                               |
| ------------------------ | --------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- |
| `ArenaStoreProvider`     | `store/arena/arena-store-provider.tsx`  | Scoped Zustand store: `ArenaRuntime`, `setArenaSource`, `resetArena`                                                                                                                                                                                                       | `usePlayerCamera`, `CasingSystem`, `MissionMinimap`, `RoadNetworkManager`, scene terrain    |
| `CombatProvider`         | `context/combat-context.tsx`            | `health`, `partHealth`, squad/unit roster, `winner`, `stats`, `fireDesignation`, `onHit`/`onKill`/`getHealth`/`recordPlayerDamage`                                                                                                                                         | `PlayerHealthBar`, `CombatStats`, `SquadVehicles`, `ProjectileSystemLayer`, `useGameScreen` |
| `MissionSessionProvider` | `feature/missions/mission-session.tsx`  | Mission session: canonical `MissionRunner` host, `startMission`, `retryMission`, `returnToSkirmish`                                                                                                                                                                        | `MissionLaunchBridge`, `MissionResultScreen`, `render.tsx`                                  |
| `RadarProvider`          | `context/radar-context.tsx`             | `radarOnline` derived from the allied intel unit's health; `radarUnitId`                                                                                                                                                                                                   | `CameraModeProvider`, `CameraModeControl`, minimap, `EnemyMarkerUpdater`                    |
| `CameraModeProvider`     | `context/camera-mode-context.tsx`       | `mode` (`"chase" \| "drone" \| "drone-roam"`), guarded `setMode`, `cycleMode`                                                                                                                                                                                              | `usePlayerCamera`, `CameraModeControl` (V key)                                              |
| `DroneRoamProvider`      | `feature/camera/drone-roam.context.tsx` | mutable roam `x`/`z`/`altitude`/`heading`, stable `streamingFocus`, `reset`                                                                                                                                                                                                | `DroneRoamController`, `usePlayerCamera`, `PlainsEnvironment`                               |
| `TargetsProvider`        | `context/targets-context.tsx`           | `enemies`, `allyTargets`, `projectileTargets` (live target lists for AI/HUD)                                                                                                                                                                                               | `LeadReticle`, `ProjectileSystemLayer`, squad AI                                            |
| `PlayerProvider`         | `context/player-context.tsx`            | `playerBody` (KinematicTankBody), `playerWeapon`, `playerVehicle`, loadout, `aimMode`, `playerAimController`, ammo, shared refs (`aimTargetRef`, `muzzleRef`, `celebrationRef`, `recoilRef`, damage effects), `paused`/`destroyed`, `vehicleHalted`/`playerControlsLocked` | `PlayerWeapon`, `PlayerCamera`, `DamageWarningBridge`, `Speedometer`, reticles, minimap     |

`GameRuntime` derives `paused` (non-playing mode, mission finished, or winner outside mission) and passes it to `PlayerProvider`. `PlayerProvider` also locks player controls and halts the body in `drone-roam` without changing `paused`, so the mission clock and AI keep running.

## Canvas providers

Mounted inside `<Canvas>` by `SceneProviders`. Required because **r3f renders into a separate React root** — providers outside `<Canvas>` are invisible to scene components.

| Provider               | File                                     | Holds                                                                                                      | Key consumers                                                                                                         |
| ---------------------- | ---------------------------------------- | ---------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| `MissionStoreProvider` | `store/mission-store-provider.tsx`       | Scoped Zustand store mirroring `MissionRunner` snapshots, plus runner/actions                              | `MissionClock`, `useMission`, `useMissionRunner`                                                                      |
| `MissionClock`         | `store/mission-store-provider.tsx`       | Not a provider — drives `updateMission(dt)` each frame (clamped to 0.1s)                                   | mounted once in `SceneProviders`                                                                                      |
| `Physics`              | `@react-three/rapier`                    | Rapier physics world                                                                                       | vehicle collision, `WreckPickupSystem`                                                                                |
| `PlainsEnvironment`    | `feature/scene/plains-environment.tsx`   | Terrain/sky/lighting scene graph                                                                           | visual only                                                                                                           |
| `QuarksProvider`       | `feature/effects/quarks-provider.tsx`    | One shared `BatchedRenderer` for all `three.quarks` particle systems, updated per frame                    | `VehicleExplosion`, future particle FX                                                                                |
| `FxStoreProvider`      | `store/fx/fx-store-provider.tsx`         | Scoped Zustand store: `FxBus`, `emitFx`                                                                    | `ProjectileSystem`, `CasingSystem`, `ProjectileRenderer`, `FxAudio`, `DamageWarningBridge` (via `useFxEvent`/`useFx`) |
| `BattleStoreProvider`  | `store/battle/battle-store-provider.tsx` | Scoped Zustand store: `UnitRegistry`, `WreckRegistry`, `projectiles` ref handle, mirrored `units` snapshot | `PositionTracker`, `ProjectileSystemLayer`, `SquadVehicles`, `BattleResetEffects`, devtools `window.__battle`         |

## Per-entity providers

| Provider               | File                               | Scope                                          | Holds                                                                                                                                                                                                                                                                              |
| ---------------------- | ---------------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `VehicleStoreProvider` | `store/vehicle-store-provider.tsx` | One vehicle visual tree (scoped Zustand store) | `unitId`, `team`, `palette`, `weapon`, health/partHealth, `wrecked`, and shared refs (`vehicleRef`, `muzzleRef`, `aimTargetRef`, `celebrationRef`, `recoilRef`, `motionRef`). Consumers: `Vehicle` → `PickupHull`, `BedWeapon`, `Wheels`, `CrewGunner`, `TankPart`, `useTurretAim` |
| `SquadProvider`        | `context/squad-context.tsx`        | One squad's AI units                           | `team`, `obstacles`, `targetPositionsRef`, `squadOrdersRef`, `retreatOnDamage`, `attackMode`. Consumers: `AIVehicle` behavior trees                                                                                                                                                |

## Conventions

- **Hooks throw outside their provider** (`useArena`, `useCombat`, `usePlayer`, `useFx`, `useVehicleContext`, `useSquadContext`, `useBattle`) — a missing provider fails loudly at mount.
- **Vehicle state is scoped per entity**: `useVehicleContext` is the full snapshot; `useVehicleIdentity`, `useVehicleDamage`, and `useVehicleRefs` avoid unnecessary visual re-renders.
- **Mission state lives in a scoped Zustand store**: `useMissionRunner()` for the imperative runner, `useMission()` and narrow selectors for mirrored reactive snapshots.
- **Reset flow**: `CombatProvider.resetEpoch` bumps → `BattleResetEffects` (inside `BattleStoreProvider`) calls `resetSceneArtifacts()`, which clears wrecks, projectiles, mission unit positions, and damage warnings.
- **Non-React stores** bridge the Canvas/DOM boundary where context can't: `lib/combat/damage-warnings.ts` (module-level store + `useSyncExternalStore`) and `lib/fx/fx.bus.ts` (event bus).
- **Canvas frame work** registers with `useGameFrame(..., phase)` from `render-loop.tsx`; remaining per-entity `useFrame` hooks are local visual effects.
