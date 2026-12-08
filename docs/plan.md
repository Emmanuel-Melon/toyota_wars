Here is the plan, built on what's visible. The missing pieces are listed at the end with why they matter and where to look.

## Approach

- **Meso decides** who maneuvers and who supports, with commitment and hysteresis. It stays pure.
- **Your existing `pin` and `flank` roles are the output vocabulary.** The agents already know how to be gated by them, and `EnemySquadTactics` already writes them. Allies get the same roles through a new ally-side apply step.
- **`EnemySquadTactics` stays untouched.** It's stateless and cover-based. It also has no commitment time, so the allocator could later be shared with it.

**A correction to my last message.** `whenNotRole` reads `ctx.squadOrder.assignedRole`, not `tactical`. `EnemySquadTactics.apply` sets `assignedRole`, `tactical` and `useOrbitTactic` together. The ally apply step must do all three, or the Attack and FollowLeader gating won't trigger.

## Phase A: Meso (`packages/ai`)

1. **Contracts and config**
   - `MEMBER_INTENT`: `suppress`, `advance`, `flank`, `regroup`.
   - `MemberAssignment`: member id, intent, anchor, `assignedAt` and `minCommitmentMs`.
   - `FIRETEAM_TACTIC.SPLIT_FIRE`.
   - Optional fields on the meso context: `now`, `referencePoint`, `enemies`, `splitAllowed`, `previousAssignments` and `previousTactic`.
   - `FireteamMember` gets `canManeuver`, `fireRange` and `maneuverAptitude`.
   - New `MESO_CONFIG` entries: `playerGapThreshold`, `minCommitmentMs`, `hysteresisMargin`, `criticalHealth`, `maxManeuverFraction`, and press exit ratios below the entry ones.
2. **`coordinator/geometry.ts`:** enemy centroid, player→enemy axis, support gap.
3. **`coordinator/anchors.ts`:** player anchor only. It's offset laterally from the player→enemy axis, alternating sides by member id sort.
4. **`coordinator/role-allocator.ts`:**
   - Eligibility: `canManeuver`, not retreating, and health above `criticalHealth`.
   - Score: proximity to the anchor, health, `maneuverAptitude` and an incumbent bonus.
   - Always keep one supporter.
   - Gap trigger: when the player is ahead of the support group, promote the best-scoring eligible member.
5. **`coordinator/assignment-validity.ts`:** minimum commitment, critical-condition overrides, and the swap margin.
6. **`meso.evaluator.ts`:** the `ADVANCE` branch becomes `press`, then `splitFire`, then `suppressAnvil`. `splitFire` also applies under free-play `HOLD` when `splitAllowed` is true. Press gets entry and exit hysteresis through `previousTactic`.
7. **Unit tests:**
   - 1 player + 4 allies vs 4 enemies, with the player rushing ahead.
   - Jittered enemies, asserting low role flips.
   - Artillery never promoted.
   - Press and split not flickering at the boundary.

## Phase B: Host wiring (`apps/toyota-wars`)

1. **Telemetry (`buildTelemetry`):** add `canManeuver` (false for `type63`), `fireRange` and `maneuverAptitude`. Each comes from the weapon and vehicle platform you already read there.
2. **Tick state:** add `now: performance.now()` and `referencePoint`, which is the controlled unit's position with the rally point as fallback. Add `splitAllowed`, which is false for explicit orders, attack orders, `holdPosition`, `holdFormation` and `pressPosture`. Ally only.
3. **`SquadOrchestrator`:**
   - Hold `previousAssignments`, `previousTactic` and `wasPressing`.
   - Collect local enemy positions in `evaluateMeso`.
   - Press wins: if the final posture is pressing, discard assignments.
   - Prune ids no longer in telemetry.
   - Clear all memory when `splitAllowed` goes false.
4. **New `squad.ally-assignments.ts`:** write each assignment onto the order.

   | Assignment | Order change |
   | --- | --- |
   | `advance` or `flank` | `assignedRole = "flank"`, `tactical = { role: "flank", flankPoint: anchor }`, `useOrbitTactic = true` |
   | `suppress` (M1) | untouched, so the unit stays on Attack and standoff |
   | `suppress` (M2, if standoff still drifts) | `assignedRole = "pin"`, `tactical = { role: "pin", pinPoint: target }` |
   | `regroup` | `forcedIntent = FollowLeader` |

5. **Ordering:** run the apply right after `orchestrator.update`, before `applyFireDesignation` and `applyForcedIntents`, since the hook already post-processes orders in that order.

## Phase C: Agents (`packages/agents`)

1. Add `splitFire` to `AgentFireteamTactic` in `agents.config.ts`. It mirrors the meso enum and the orchestrator passes it through.
2. Confirm the flank behavior moves an ally to `tactical.flankPoint`. If it assumes cover or enemy-only logic, add a small `MoveToAnchor` action instead. Everything else in this phase depends on what that intent does.

## Phase D: Debug and tuning

- Debug-draw roles and anchors, and log role transitions with their reason.
- Add a temporary log of `state.directive`, the adapted directive and the tactic, to confirm allies are on `HOLD` in free play.
- Tune `playerGapThreshold` as a fraction of `fireRange`, then `minCommitmentMs`.

## M3: Real flanking

Replace the player anchor for flankers with `findFlankPoint` and `resolveCoverObstacle` from `tactics.cover`. Cache the point on the assignment and only recompute when the target moves beyond a threshold. `EnemySquadTactics` throttles on `intervalMs` for the same reason. Also build the formation context from support members only, so departing flankers don't leave a hole in the wedge.

## Missing pieces

1. **The pin and flank intent: the highest-impact gap.**
   - *Where to look:* `grep -rn "flankOrReposition" packages/agents`. It lives somewhere under `intents/options/`, along with its tree and nodes.
   - *Why it matters:* it decides what an ally with `assignedRole: "flank"` actually does. It might move to `flankPoint`, or orbit, or require cover or a player target.
   - *What it unlocks:* whether Phase C is a one-line enum addition or a new action. Also whether I can put the player anchor in `flankPoint`, or whether it needs a separate field because the semantics differ.
2. **`agents.config.ts` and the `AgentSquadOrder` type.**
   - *Where to look:* `grep -rn "pressPosture"` lists all plumbing sites.
   - *Why it matters:* it confirms the valid role names, and that `tactical` and `assignedRole` reach agents for allies rather than being filtered by team.
   - *What it unlocks:* Phase B step 4 and Phase C step 1.
3. **`tactics.cover.ts` and `SQUAD_CONFIG.enemyTactics`.**
   - *Why it matters:* it gives the signatures, cost and preconditions of `findFlankPoint`, `findPinPoint` and `resolveCoverObstacle`, including whether they work without a cover obstacle.
   - *What it unlocks:* M3 only. Skip it until M1 and M2 are working.
4. **`WEAPONS` / `WeaponConfig` and `VehiclePlatform`.**
   - *Where to look:* `@toyota/combat` and `vehicle.config.ts`.
   - *Why it matters:* it gives the field names for range, `mobility` and `frontlineDurability`.
   - *What it unlocks:* the telemetry fields in Phase B step 1. These fields can be placeholders until you check.
5. **`SquadShared` and where ally `directive` gets set.**
   - *Why it matters:* it confirms the free-play default. The temporary log in Phase D answers the same question, so you can skip this file.
   - *What it unlocks:* whether `splitFire` must also be eligible under `HOLD`.
6. **The AI-core scoring package (`@toyota/ai`) for intent selection.**
   - *Why it matters:* it shows how considerations multiply and whether ties or hysteresis already exist at the intent level.
   - *What it unlocks:* tuning only, if you see agents flip between Attack and the flank intent.

You can build Phase A and most of Phase B without any of these. Pieces 1 and 2 are the ones to find before Phase C, and the rest can wait.