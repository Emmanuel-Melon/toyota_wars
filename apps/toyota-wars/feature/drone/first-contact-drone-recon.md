# First Mission — Drone Recon Sequence — Implementation Plan

## Goal

The `first-contact` mission should teach the drone recon loop as a guided
sequence:

1. Prompt the player to open drone mode (like the tutorial).
2. Once roaming, prompt them to press **M** to mark a location.
3. Once marked, prompt them to **exit drone mode**.
4. Player exits → "coordinates received" beat → prompts disappear.
5. Cutscene: enemy vehicles start moving toward the player to attack; radio
   reports the movement and warns the player to brace.
6. Marked locations stay visible as markers, like squad move/attack markers.

## What already exists

Most of the skeleton is in place — this is mostly wiring, not new systems.

### Flow script

`lib/missions/data/01-first-contact/mission.ts` already defines the beats:

- `briefingCutscene` — includes `fc_drone_prompt` dialogue.
- Task step `first-contact-recon` (`kind: "drone-recon-confirm"`,
  `target` = centroid of scout spawnPoints, `radius: 140`) with hint text
  _"Press V to activate drone… press M… mark and report coordinates"_.
- `coordinatesConfirmedCutscene` — "COORDINATES RECEIVED" dialogue.
- `enemyApproachCutscene` — "HOSTILE MOVEMENT", enemy actors advancing.
- `commandWarningCutscene` — "ENGAGE".

### Task completion

`feature/camera/components/drone-roam-controller.tsx` (~lines 116–133):

- `m` key / MARK command → raycasts reticle to a world point.
- If the point lands inside the active `drone-recon-confirm` task radius,
  it transmits `droneMarkTransmission` + `droneCoordinatesReceivedTransmission`
  (`feature/radio/radio-copy.ts:174–204`) and calls
  `flowRunner.completeTask(task.id)`.

### Enemy advance

`feature/mission-flow/mission-flow.context.tsx:26–32` — `onTaskComplete`
for `first-contact-recon` already calls
`setEnemySquadDirective("scouts", SQUAD_DIRECTIVE.ADVANCE)`, so the real
scout tanks receive the advance order. `opponent-vehicles.tsx` consumes
`enemySquadDirectives` per squad.

### Prompt UI

`feature/missions/components/drone-recon-prompt.tsx` — renders
"PRESS V TO ACTIVATE DRONE / Then use M to mark" while the recon task is
active, phase is `"gameplay"`, and the player is not roaming. It already
hides when `task.completed` or the phase leaves gameplay.

### Squad order markers (the visual reference)

- `feature/combat/components/ally-move-marker.tsx` — teal ring + vertical
  beam at `allyMoveOrder.point`, driven by combat store targeting state.
- `feature/combat/components/fire-designation-marker.tsx` — orange variant
  for `attackOrder`/`fireDesignation`.
- Both mounted in `feature/scene/components/scene.tsx:93–94`, animated via
  `useGameFrame` "presentation" phase.

## Gaps

### 1. No "exit drone" beat — flow advances instantly

`MissionFlowRunner.completeTask` → `advance()` immediately
(`mission-flow.store.ts:~149`). The moment the mark lands, the next step is
`coordinatesConfirmedCutscene`, which sets `phase: "cutscene"` and
`camera: "scripted"`. There is no step that waits for the player to leave
drone mode.

Worse, the transition is currently messy: camera _mode_ stays `"drone"`, so
`DroneRoamOverlay` keeps rendering (`playing-hud.tsx` only checks
`isRoamMode`), `CameraModeControl` is disabled during flow
(`camera-mode-control.tsx:29` — `flowActive` blocks `cycleMode`), and the
roam controller's `controlsLocked = phase !== "gameplay"` freezes input.
The scripted camera (`FlowCameraController`) and the drone camera pose may
fight unless `use-player-camera` yields during scripted flow.

**Fix — add an `exit-drone` task kind:**

- `lib/mission-flow/mission-flow.types.ts`: add `"exit-drone"` to
  `FlowTaskKind` and the task spec shape (no target/radius needed).
- `first-contact/mission.ts`: insert a task step between
  `first-contact-recon` and `coordinatesConfirmedCutscene`.
- Completion: a small bridge (in `MissionFlowProvider` or a dedicated
  component) subscribes to `useCameraModeValue()`; when the active step is
  the exit-drone task and mode returns to `"chase"`, call
  `runner.completeTask(stepId)`.
- Decide whether marking should **force** `setMode("chase")` or wait for a
  manual V press. Manual exit matches the tutorial feel; force-exit is
  tighter pacing. (Open question — see below.)
- While the exit-drone task is active, show a prompt: "PRESS V TO EXIT
  DRONE MODE". Reuse `DroneReconPrompt` styling or add a sibling component
  gated on `roamActive && exitTask active`.
- Ensure the cutscene entry forces `setMode("chase")` regardless, so the
  drone overlay can't linger into `coordinatesConfirmedCutscene`.

### 2. Marked locations are not persisted

The `mark` intent only sends radio — the world point is discarded. To show
markers later, store them:

- Combat store (`store/combat/combat-store.ts`): add
  `reconMarks: { id: string; x: number; z: number }[]` and
  `addReconMark(point)`. Clear on mission reset (alongside the existing
  `enemySquadDirectives: {}` reset at ~line 463).
- Controller mark path: call `addReconMark` when a mark lands (inside or
  outside the task radius — decide: mark-anywhere vs. only-in-radius).
- Render: new `feature/combat/components/recon-mark-marker.tsx` modeled on
  `AllyMoveMarker` — ring + beam mesh per mark, distinct color (e.g. red /
  amber to read as hostile), mounted in `scene.tsx` next to the existing
  markers. Iterate `reconMarks` and render one group per mark (or a single
  component mapping over them).
- Lifetime: marks probably persist until mission end or until the marked
  squad is destroyed — simplest is "persist for the mission"; clear in the
  combat store reset.

Note: the **minimap does not draw order markers at all** — squad move/attack
feedback is the 3D ring+beam, so "show on the map like squad markers"
means the 3D marker approach, not `feature/missions/minimap/`.

### 3. Radio "brace for incoming attack"

`fc_enemy_approach` is cutscene _dialogue_ (subtitle), not a radio
transmission. To get actual radio chatter when enemies start moving:

- `feature/radio/radio-copy.ts`: add e.g. `enemyMovementTransmission()`
  ("Multiple hostiles moving on our position — brace for contact") —
  `droneMarkTransmission`/`droneCoordinatesReceivedTransmission` at
  lines 174–204 are the pattern to follow.
- Fire it when the approach beat begins. Options:
  - `MissionFlowHooks.onTaskComplete` already exists; add an
    `onStepEnter`/`onEffect` hook if the runner doesn't expose one (check
    `mission-flow.store.ts` — `advance()`/`enterStep()` is the seam).
  - Or trigger from the `enemyApproachCutscene` step's first dialogue line
    via the existing cutscene/dialogue system.
- The scouts' `SQUAD_DIRECTIVE.ADVANCE` already fires on task complete —
  the radio line and the directive should land in the same beat (after
  exit-drone completes, before/with `enemyApproachCutscene`).

### 4. Prompt sequencing summary

| Step                           | Active UI                                           | Completion                   |
| ------------------------------ | --------------------------------------------------- | ---------------------------- |
| `first-contact-recon` task     | `DroneReconPrompt`: "PRESS V…" then "use M to mark" | mark inside radius           |
| `exit-drone` task (new)        | prompt: "PRESS V TO EXIT DRONE MODE"                | camera mode → `"chase"`      |
| `coordinatesConfirmedCutscene` | cutscene + dialogue                                 | auto-advance                 |
| `enemyApproachCutscene`        | cutscene + `enemyMovementTransmission` radio        | auto-advance                 |
| `commandWarningCutscene`       | "ENGAGE"                                            | → gameplay, scouts advancing |

## Files

| File                                                                    | Change                                  |
| ----------------------------------------------------------------------- | --------------------------------------- |
| `lib/mission-flow/mission-flow.types.ts`                                | add `"exit-drone"` task kind            |
| `lib/missions/data/01-first-contact/mission.ts`                         | insert exit-drone step; adjust hints    |
| `feature/mission-flow/mission-flow.context.tsx`                         | (optional) step-enter hook for radio    |
| `feature/mission-flow/mission-flow.store.ts`                            | (optional) `onStepEnter` hook if needed |
| `feature/camera/components/drone-roam-controller.tsx`                   | persist marks; maybe force-exit on mark |
| `feature/missions/components/drone-recon-prompt.tsx` (or new component) | exit-drone prompt state                 |
| `store/combat/combat-store.ts` + selectors                              | `reconMarks`, `addReconMark`, reset     |
| `feature/combat/components/recon-mark-marker.tsx`                       | NEW — 3D markers per mark               |
| `feature/scene/components/scene.tsx`                                    | mount `ReconMarkMarker`                 |
| `feature/radio/radio-copy.ts`                                           | `enemyMovementTransmission`             |
| `feature/camera/camera.types.ts` / camera-mode store                    | verify scripted-flow exit path          |

## Open questions

- **Force-exit vs. manual exit on mark?** Manual V-press teaches the
  control; force-exit keeps pacing tight. The prompt copy differs either
  way.
- **Mark persistence scope** — marks anywhere the reticle lands, or only
  inside the recon radius? And do marks expire (e.g., when that enemy
  squad dies)?
- **Minimap vs. 3D markers** — confirmed 3D ring+beam (matches squad
  markers), but if you also want them on `MissionMinimap`, that's a new
  draw pass in `feature/missions/minimap/draw/` + `MinimapState` field.
- **Does `use-player-camera` already yield to `FlowCameraController`
  during scripted flow?** If not, drone mode lingering into the cutscene
  will fight the scripted camera — the exit-drone step should resolve this
  regardless, but worth verifying.
