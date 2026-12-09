# Drone Signal / Jamming System

## Status

Core signal path is implemented:

- `store/drone-signal/drone-signal-store.ts` — zustand store with `spatialJam`, `scriptedJam`, derived `jammingLevel = max(...)`.
- `feature/camera/camera.config.ts` — `DRONE_SIGNAL_CONFIG` (`activeThreshold`, `lostThreshold`, `jammerModelIds`, `jammerRadius`, `updateHz`).
- `feature/camera/components/drone-roam-controller.tsx` — computes spatial jam at `updateHz` from enemy jammer-model units and mission `zones[].jamming`; clears spatial jam when roam is inactive/unmounted; blocks command execution when `jammingLevel >= lostThreshold`.
- `feature/game/components/playing-hud.tsx` — subscribes to store and passes `jammingLevel` to the overlay.
- `feature/camera/components/drone-roam-overlay.tsx` — forwards `jammingLevel`/boot props to `DroneRoamSignalLoss`.
- `feature/camera/components/drone-roam-command-bar.tsx` + `drone-roam-touch-controls.tsx` — disable command actions while signal is lost (movement/altitude/rotate remain available).
- `packages/missions/src/missions.schema.ts` — optional zone `jamming` (0..1 peak at center, linear falloff to edge).
- `feature/mission-flow/mission-flow.context.tsx` — resets signal on mission start/end/fail/idle transitions.

## Producers

### Spatial (controller)

Per tick (throttled by `updateHz`), controller picks max of:

- **Enemy jammer units**: enemy units whose `loadout.model` is in `DRONE_SIGNAL_CONFIG.jammerModelIds`, alive only. Intensity: `clamp(1 - dist / jammerRadius, 0, 1)`.
- **Interference zones**: mission zones with `jamming`; intensity: `zone.jamming * (1 - dist / radius)` inside radius.

Spatial jam is cleared when drone roam is inactive.

### Scripted

Use `useDroneSignal.getState().setScriptedJam(level)` from mission flow/directors for forced beats. Clearing scripted jam restores spatial picture.

## Consumers / behavior

- `DroneRoamSignalLoss` renders interference/loss over the feed (`> activeThreshold` active, `>= lostThreshold` is "NO SIGNAL // LINK LOST").
- Boot/acquisition ramp is internal to `DroneRoamSignalLoss` (`acquisitionDurationSec`, default `0.95`; overlay currently passes `0.42`). Boot ramp must not gate commands.
- Command gating uses store `jammingLevel` (external signal), not boot-ramp intensity.

## Remaining gaps

- **Jammer identity is model-id based** (`jammerModelIds`, default `["radar"]`). There is no dedicated enemy jammer template/flag; confirm intended content model before relying on unit-based jamming.
- **No scripted producers yet** (`setScriptedJam` API only).
- **Zone-driven jamming** is supported by schema/runtime but no mission currently defines `zone.jamming`.
- If needed later: command latency/degradation before full loss (currently visual + hard command gate at `lostThreshold`).
