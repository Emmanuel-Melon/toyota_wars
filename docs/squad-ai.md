# Squad AI: Macro → Meso → Micro

The squad AI is split into three layers. Each layer only knows about the one
above it through neutral, plain-data views.

| Layer | Package | Responsibility | Output |
| --- | --- | --- | --- |
| Macro | `@toyota/ai` `src/director/*` | Turn mission/objective state into neutral squad directives and targets. | `SquadDirectiveView` (`hold`/`advance`/`engage`/`defend`/`escort`/`intercept` + target) |
| Meso | `@toyota/ai` `src/meso/*` | Adapt the macro directive to local tactical conditions (force ratio, health, distance). | Adapted squad directive + `FireteamTactic` |
| Micro | `@toyota/agents` `src/*` | Per-agent behavior trees that turn orders into movement/weapon decisions. | `AgentDecision` (movement + weapon orders) |

Host wiring lives in `apps/toyota-wars`:

- `lib/squad/squad.directive-adapter.ts` maps `SquadDirectiveView` to app squad
  directives and targets.
- `lib/squad/squad.situational.ts` computes local awareness (counts, force
  ratios, advantage) for the squad.
- `lib/squad/squad.orchestrator.ts` runs the meso evaluator, then `SquadManager`.
- `lib/squad/squad.core.ts` + `lib/squad/directives/*` produce per-member
  formation/role/target orders.
- `feature/vehciles/hooks/use-squad-orchestration.ts` feeds mission + player
  orders + situational data into the orchestrator each tick.

## Macro layer (directives)

`deriveSquadDirectives(MissionStateView)` in `packages/ai/src/director` ranks
objectives and resolves a `MissionNeed` per squad. `need-resolver.ts` maps needs
to directives (`eliminate → engage`, `control-zone/occupy-zone → advance`, etc.)
and targets. `squad-assignment.ts` decides which squads get a directive.

Squads that are not assigned an objective fall back to `hold` with no target.

## Meso layer (local tactical adaptation)

The meso layer is pure decision logic in `packages/ai/src/meso`. It sits between
the mission-level directive and the per-agent micro behavior.

### Files

- `meso.types.ts` — `SQUAD_DIRECTIVE`, `FIRETEAM_TACTIC`, `FireteamContext`,
  `FireteamMember`.
- `meso.config.ts` — tunable thresholds (`MESO_CONFIG`).
- `meso.evaluator.ts` — `MesoEvaluator.evaluateTacticalAdaptation(context)`.

### Inputs (`FireteamContext`)

- `macroDirective` — the directive from the macro layer (or the host's adapted
  directive, e.g. player attack order forcing `advance`).
- `members` / `avgHealth` — squad telemetry and average normalized health.
- `localAlliesCount` — allied units in the fireteam.
- `localEnemiesCount` — enemies within local awareness.
- `closestEnemyDistance` — distance to the nearest enemy.
- `effectiveStrengthRatio` (optional) — host-computed, health-weighted
  ally/enemy strength ratio. Falls back to the count ratio when absent.

### Output

`{ adaptedDirective, fireteamTactic, assignments? }` (Phase A adds optional
`assignments` for split-fire):

- `adaptedDirective` — `advance`, `hold`, `flank`, `fightingRetreat`,
  `generalRetreat`.
- `fireteamTactic` — `holdFormation`, `suppressAnvil`, `flankHook`,
  `counterAmbush`, `boundingRetreat`, `press`, `splitFire`.
- `assignments` — when `fireteamTactic === splitFire`, member intents/anchors
  computed by the meso coordinator (host applies them).

### Rules (current)

1. **Counter-ambush** — while `generalRetreat`/`fightingRetreat`, if the closest
   enemy is inside `localAwarenessRadius`, the count ratio is at least
   `counterAmbushSuperiorityRatio` (1.2), and average health is at least
   `minHealthForCounterAttack` (0.35), flip to `advance` + `counterAmbush`.
2. **Advance pressure / split** — during `advance`, if the squad has a local
   numeric advantage (`localEnemiesCount <= pressMaxLocalEnemies` and either the
   count ratio is at least `pressSuperiorityRatio` (1.5) or `effectiveStrengthRatio`
   is at least `pressEffectiveStrengthRatio` (1.3)), emit `press`. Else if the
   host sets `splitAllowed` and provides `referencePoint` + enemy positions +
   `now`, the meso coordinator may emit `splitFire` with per-member `assignments`
   (flanker anchors). Otherwise `suppressAnvil` (standoff/suppressive fire).
   `splitFire` is also considered in other macro directives only when explicitly
   allowed by the host (Phase B wires this).
3. **Default mapping** — `flank → flankHook`, retreats → `boundingRetreat`,
   everything else → `holdFormation`.

The meso layer is intentionally side-effect free. It never touches agents or the
engine; the host decides how to apply the returned directive/tactic.

### `press` semantics

`press` is the "do not fear the distance" tactic:

- The squad closes to point-blank fire range instead of idling at standoff.
- It holds and fires when close rather than backing off or fleeing a lone/small
  enemy group.
- `advanceDirective` widens the formation into a spread line so allies push
  head-on alongside the player instead of trailing behind in a wedge.

## Ally numeric advantage (press posture)

`apps/toyota-wars/lib/squad/squad.situational.ts` publishes `pressPosture` for
allies. It is true when the local enemy group is small and the squad clearly
outnumbers/outstrengths it:

- `team === "ally"`
- `localEnemies > 0 && localEnemies <= SQUAD_CONFIG.allyEngagement.pressMaxLocalEnemies`
- and either
  - `effectiveStrengthRatio >= SQUAD_CONFIG.allyEngagement.pressEffectiveRatio`, or
  - `strengthRatio >= SQUAD_CONFIG.allyEngagement.pressCountRatio`

`useSquadOrchestration` sends `pressPosture` (and `effectiveStrengthRatio`) into
`SquadOrchestrator`. The orchestrator also treats a meso `press` tactic as a
press order, so the meso layer can promote an `advance` even when the host
posture did not trigger. The flag is stored on `SquadOrderContext.pressPosture`
and reaches agents as `AgentSquadOrder.pressPosture`.

## Micro layer (agents)

`packages/agents` behavior trees consume `pressPosture`:

- `nodes/actions/standoff-combat.ts` — when pressing, the approach stop distance
  drops to `fireRange * 0.75` and the unit faces + fires instead of holding at
  standoff or fleeing when close.
- `nodes/actions/chase-with-avoidance.ts` — when pressing, the chase stop
  distance drops toward `fireRange * 0.65` so pursuit becomes a press.
- `intents/options/attack.ts` already boosts the attack intent while advancing
  with an assigned target; pressing reinforces that push.
- Formation spread is chosen in the app (`lib/squad/directives/advance.ts`) from
  `pressPosture`: a 1.5×-spaced line instead of a trailing wedge.

## Configuration

Meso (`packages/ai/src/meso/meso.config.ts`):

- `localAwarenessRadius` (2000)
- `counterAmbushSuperiorityRatio` (1.2)
- `minHealthForCounterAttack` (0.35)
- `pressSuperiorityRatio` (1.5)
- `pressEffectiveStrengthRatio` (1.3)
- `pressMaxLocalEnemies` (4)
- `splitMinCommitmentMs`, `splitHysteresisMargin`, `splitCriticalHealth`,
  `splitMaxManeuverFraction`, `splitGapRangeFactor`, `splitGapMinMeters`,
  `splitGapMaxMeters` (Phase A defaults; host will add split gating later)

Host (`apps/toyota-wars/lib/squad/squad.config.ts`, `allyEngagement`):

- `pressEffectiveRatio` (1.3)
- `pressCountRatio` (1.5)
- `pressMaxLocalEnemies` (4)

## Tuning notes

- Lower `pressSuperiorityRatio`/`pressEffectiveStrengthRatio` to press more
  often; raise them to keep allies cautious longer.
- `pressMaxLocalEnemies` prevents a numerically superior squad from charging a
  large enemy blob just because the ratio is high.
- The press posture only affects local engagement behavior. Macro objectives
  still own where the squad goes; press changes how it fights once engaged.

## Smart flanking split (Phase 0 design notes)

This section records the planned second aspect: when the player advances to flank,
allies should **split** (some provide suppressive fire, some attempt a flanking
maneuver) with numbers decided by the situation. It also documents questions,
defaults chosen, and rejected alternatives. Implementation is phased and each phase
requires explicit approval before coding.

### Problem summary (from gameplay report)

- Allies often hold distance and shoot (desired as suppressive fire) while the player
  flanks. Sometimes they remain behind even after the player advances into enemy
  territory.
- Desired: allies gauge local enemy strength. If outnumbering (e.g. 5v4), some stay
  suppressing while one (or a small subset) follows/supports the player’s flank.
  The split must be relative to ground truth (gap, counts, health, eligibility).

### Questions asked (with why they matter)

1. **Q1 — What does “follow me to flank” mean (M1 anchor)?**  
   Options considered: (a) trail the player’s current position; (b) move to a flank
   anchor offset laterally from the line `referencePoint → enemyCentroid`; (c) cover-
   based flank points toward enemies (M3).  
   Why it matters: (a) crowds the player and rarely forms a real pincer; (b) matches
   `FlankAction`’s `tactical.flankPoint` (move there, face/fire when clear/close);
   (c) is best tactically but needs cover/LOS search and throttling.

2. **Q2 — How many follow/flank?**  
   Options considered: (A) simple rule first (e.g. send 1 flanker when gap triggers,
   cap 1); (B) scored allocator with `maxManeuverFraction` and health/mobility
   scoring (plan-style).  
   Why it matters: (A) is easy to reason about/tune quickly; (B) scales and is closer
   to “relative to situation” but needs tuning and can surprise players.

3. **Q3 — Split vs press interaction?**  
   Should `pressPosture` (or meso `PRESS`) disable split?  
   Why it matters: press means close fast/head-on/spread (aspect 1). Running split at
   the same time conflicts (some hang back/sidestep while others are told to press).

4. **Q4 — Free-play HOLD?**  
   Allow `SPLIT_FIRE` when the macro/directive context is effectively HOLD but
   `splitAllowed` is true?  
   Why it matters: affects whether the feature helps in free roam vs only in certain
   mission directives; can feel wrong if allies split while the player expects “hold
   the line/hold formation”.

5. **Q5 — Supporter behavior in M1 (“suppressive fire”):**  
   Do supporters stay in normal Attack/standoff (no role change), or be forced into a
   more anchored/pin-like suppress stance?  
   Why it matters: normal behavior is low risk (preserves `whenNotRole` gating and
   current feel) but may still drift forward per directives; anchored suppress needs
   extra logic and can fight Attack/FollowLeader intents.

6. **Q6 — Enemy-count guard for “numbers relative to situation”:**  
   Should the allocator hard-cap maneuverers when `localEnemiesCount >= localAlliesCount`
   (or never split into a bad fight)? Or rely on press/gap rules first?  
   Why it matters: avoids sending a flanker into a numerically bad local fight; must
   interact cleanly with press (press already triggers on advantage in small groups).

### Defaults chosen (Phase 0, approved to proceed with these unless overridden)

- **Q1 (anchor, M1): (b) flank anchor offset from `referencePoint → enemyCentroid`**.  
  `referencePoint = controlled unit if alive/valid, else squad rally/leader fallback`.
  `enemyCentroid` from current local enemy positions used by meso/situational context.
  Flanker gets `assignedRole='flank'`, `tactical={ role:'flank', flankPoint: <anchor> }`,
  `useOrbitTactic=true` (so `FlankAction` moves to the anchor then engages when able).
  Anchor = lateral offset from that axis, alternating side by stable memberId, magnitude
  ~`0.6 × median(fireRange of eligible supporters)`, clamped (e.g. 40–120m).  
  **Why:** creates a side/pincer approach consistent with existing flank behavior,
  uses data already available, avoids player crowding; cover-based points deferred to M3.

- **Q2 (how many): (B)-lite**.  
  Eligible maneuverers: not artillery/type63, not retreating, health > `criticalHealth`,
  alive. Always keep ≥1 supporter. `maxManeuverFraction = 0.33` (often yields 1 in
  practice). If `gapTrigger` true, score candidates
  `0.5*clamp01(dist(anchor,member)/anchorNorm) + 0.3*health + 0.2*maneuverAptitude + 0.1*incumbentBonus`,
  pick top up to cap as flankers; others suppress. No eligible maneuverers → all
  suppress.  
  **Why:** “relative to situation” structure without early over-tuning; easy to raise
  cap later.

- **Q3 (split vs press): press wins.**  
  If `pressPosture === true` (or meso `PRESS`) then `splitAllowed false` and no split
  assignments are applied.  
  **Why:** press is the “do not fear distance / close and spread/head-on” behavior
  (aspect 1); split would conflict by sending someone sideways/back while others press.

- **Q4 (free-play HOLD): allow only when gates allow.**  
  `SPLIT_FIRE` may be considered when directive/context is effectively HOLD **only if**
  `splitAllowed` is true (same gates). Player micromanagement/press/hold flags block
  split; mission strategic HOLD alone does not force blocking beyond those gates.  
  **Why:** allows helpful splitting in free roam maneuvering without fighting explicit
  hold/hold-formation/player-control intent.

- **Q5 (supporters, M1): normal Attack/standoff (no role override).**  
  Supporters keep their directive-assigned roles; split logic does **not** set `pin` or
  `flank` on them and does not force a pinned/anchored stance. They suppress via
  existing engage behavior.  
  **Why:** lowest risk (preserves `whenNotRole` gates), matches plan M1, keeps
  “suppressive fire from distance” feel intact.

- **Q6 (enemy count guard): defer hard cap to later.**  
  Rely on press + gap first; no extra `localEnemiesCount >= localAlliesCount` hard cap
  in M1 beyond press rules.  
  **Why:** press already encodes advantage-in-small-groups behavior; add a guard only
  if playtests show bad flanker commits.

### Additional locked defaults (M1)

- **`splitAllowed` (ally, host gating):** `true` only when **all** hold: macro directive is `ADVANCE`; not `holdPosition`; no `attackOrderActive`; no active player `moveOrder` micromanagement (treated as blocking); `holdFormation` is false; and the meso did not choose `pressPosture`/`PRESS` (press wins). Mission strategic directives alone do not block split unless they cause one of these states.
- **M1 behavior note:** only **flankers** receive assignments (`assignedRole='flank'`, `tactical.flankPoint` from the anchor, `useOrbitTactic=true`). **Supporters** keep normal directive/roles (no forced pin/anchored override). `regroup` intent is not applied in M1.
- **Precedence (ally, per tick):** press wins → no split; else if `splitAllowed` and gap+eligibility → `SPLIT_FIRE` + assignments (M1 mapping). Else fall back to existing meso tactics (`SUPPRESS_ANVIL`, etc., no split).
- **Meso purity:** `packages/ai/src/meso` remains pure. Host passes `now`, `referencePoint`, `enemies`, `splitAllowed`, `previousAssignments`, `previousTactic`; host stores memory, prunes dead ids, clears on `splitAllowed` false or press win. Host applies assignments to `SquadOrderContext` after orchestrator update, before fire designation/forced intents/hold-formation overrides.
- **Commitment/hysteresis (M1):** `minCommitmentMs = 1200ms` (Phase D tune), `hysteresisMargin = +0.12`. Clear assignments immediately on press win or when `splitAllowed` becomes false. Prune ids not present in current telemetry. Allow override if member becomes ineligible (dead/retreating/health ≤ `criticalHealth`).
- **Config seeds (Phase D tune, `packages/ai/src/meso/meso.config.ts`):** `maxManeuverFraction = 0.34`, `criticalHealth = 0.3`, `splitGapRangeFactor = 0.55`, `splitGapMinMeters = 45`, `splitGapMaxMeters = 110`. Tune further via playtests if flankers commit too early/late.

### Phase D tuning note (short)

- Reduced commitment (`1200ms`) and hysteresis (`0.12`) to make M1 splits respond faster when the gap opens/closes. Tightened gap trigger (`0.55×median fireRange`, clamp 45–110m) to favor clearer lateral advantage. Kept `maxManeuverFraction` near `~1/3` to avoid over-committing maneuver units.

### Approaches not chosen (and why)

- **Trail the player directly (Q1a)**: easy to implement but causes crowding, does not
  create a meaningful pincer/side approach, and conflicts with formation/cover logic
  later. Rejected for M1 in favor of a computed flank anchor.
- **Cover-based flank points in M1 (Q1c / M3)**: better tactics but requires cover
  search, throttling/caching, and more failure modes; deferred to M3 after M1/M2
  validate the split loop and anchors.
- **Simple “always send 1 flanker” rule only (Q2a)**: faster short-term but does not
  express “relative to situation” (eligibility mix, health, mobility) beyond a binary
  trigger; rejected in favor of (B)-lite so scoring/constraints exist from the start.
- **Split allowed while pressing (Q3 no)**: creates conflicting directives (press closes
  fast/head-on vs split sends someone aside/back). Rejected; press wins.
- **Forced anchored/pin stance for supporters in M1 (Q5 alternative)**: higher risk of
  fighting Attack/FollowLeader/role gating and of making allies feel stuck; rejected for
  M1 in favor of unchanged roles + normal engage behavior.
- **Hard enemy-count cap in M1 (Q6)**: premature constraint that can fight press logic
  and needs tuning; deferred until playtests show bad commits.
- **Putting split memory/decisions in a non-pure place**: rejected; meso stays pure and
  host owns time/memory/application, matching existing architecture.

### Phased plan (execute only after explicit approval per phase)

- **Phase 0 (done, this section):** lock questions/defaults and document rejected
  approaches. No code.
- **Phase A (`packages/ai`, meso):** extend meso types/config, add coordinator
  (geometry/anchors/allocator/validity), update evaluator for `SPLIT_FIRE` with
  precedence and commitment inputs, add unit tests. *Requires explicit approval: “approve Phase A”.*
- **Phase B (`apps/toyota-wars`, host):** extend telemetry/types, pass split context
  into meso, orchestrator memory + prune/clear, new ally-assignments apply step
  (M1), wire `splitAllowed`/`referencePoint` in orchestration hook. *Requires explicit approval: “approve Phase B”.*
- **Phase C (`packages/agents`):** add `SplitFire` tactic enum/mapping and sanity-check
  `FlankAction` with `tactical.flankPoint` anchors (minimal changes expected). *Requires explicit approval: “approve Phase C”.*
- **Phase D (debug/tuning/docs):** temporary logs/overlay notes, tune thresholds via
  playtests, update docs. *Requires explicit approval: “approve Phase D”.*
- **M3 (later):** cover-based flank points + caching/throttle + formation-from-supports
  adjustments. Separate approval.

### Implementation status

- Phase 0: **complete**.
- Phase A (`packages/ai`): **complete** (coordinator + `meso.evaluator.test.ts` passing).
- Phase B (`apps/toyota-wars` + agents enum wiring touchpoint): **complete** (split gating + apply step + `AgentFireteamTactic.SplitFire`).
- Phase C (agents sanity): **complete (M1)** (`FlankAction` already consumes `tactical.flankPoint`).
- Phase D/M3: **not started** until explicitly approved.
