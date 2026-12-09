# Spatial / Distance-Based Audio — Implementation Plan

## Problem

All weapon and FX audio plays at full volume regardless of where it happens
in the world. A shot fired 400 m away sounds identical to one at the
player's bumper.

## Root cause

Every sound in `lib/audio/` connects straight to `ctx.destination` — no
position, no panning, no attenuation:

- `lib/audio/audio.gunshot.ts` — `ProceduralGunshot.play(weapon)`:
  `source → gain → ctx.destination` (procedural synths and `.mp3` samples
  alike, `playSample` at ~line 88, `playHeavyMg`/`playAutocannon`/
  `playRocket` at lines 126–228).
- `lib/audio/audio.procedural.ts` — `ProceduralAudio`: same pattern for
  `playExplosion`, `playVehicleExplosion`, `playBulletImpact`,
  `playBulletWhizz`, `playRockImpact`, and the looping vehicle engine
  (`startVehicleAudioAsync`, gain starts at 0 and is driven by speed).

The consumer `feature/fx/components/fx-audio.tsx` subscribes to FX events
and **discards position data**:

```ts
useFxEvent("shot", (e) => ProceduralGunshot.play(e.weapon));
```

## Data already available

`lib/fx/fx.bus.ts` — every positional event carries world coordinates:

| Event | Position field | Currently used for audio? |
|---|---|---|
| `shot` (`ShotEvent`) | `origin: THREE.Vector3` (muzzle), `direction`, `team`, `source` | No — position ignored |
| `impact` (`ImpactEvent`) | `point`, `direction`, `weapon`, `team` | No |
| `explosion` (`ProjectileExplosionEvent`) | position (verify field name) | No |
| `vehicleDestroyed` | `position`, `unitId`, `team` | No |
| `whizz` | `point` | Crude hack: `(point.x - playerX) / 8` pan only, no distance |

Emitter: `feature/weapons/components/projectile-system.tsx:122` already
includes `origin`/`direction`/`team`/`source` in every `shot` emit.

## Recommended approach — Web Audio `PannerNode`

No new dependency. The Web Audio API has `PannerNode` built in; the project
already uses raw `AudioContext`, so this is the smallest change.

### Node graph per sound

```
source → gain (existing per-sound volume) → PannerNode → ctx.destination
```

- `panner.panningModel = "equalpower"` (cheap, good for games) or
  `"HRTF"` (more realistic, more CPU).
- `panner.distanceModel = "inverse"` or `"exponential"`.
- `panner.refDistance` ≈ 20 m — full volume inside this range.
- `panner.maxDistance` ≈ 400 m — silent beyond (tunable).
- `panner.rolloffFactor` ≈ 1–2 — how fast it fades.
- `panner.positionX/Y/Z.value = worldPos` (use `.value` setters; fall back
  to `setPosition()` for older Safari).

### Listener

`ctx.listener` must track the listener each frame — position **and**
orientation (for correct left/right panning):

- Position: camera world position (recommended — correct in drone mode
  too) or `playerBody.position` as fallback.
- Orientation: camera forward vector → `listener.forwardX/Y/Z`, plus
  `upX/Y/Z = (0,1,0)`.

`FxAudio` already runs inside `<Canvas>` (`useFrame`), so it can read the
camera via `useThree((s) => s.camera)` and update the listener every frame.

### API changes

- `ProceduralGunshot.play(weapon, position?: THREE.Vector3)` — when
  `position` is given, route through a `PannerNode`; otherwise keep the
  current direct-to-destination path (UI sounds stay centered).
- `ProceduralAudio.play*(position?)` — same for explosion/impact/whizz/
  vehicle-destroyed. The looping engine stays non-spatial (it's the
  player's own vehicle).
- `fx-audio.tsx` handlers pass `e.origin` / `e.point` / `e.position`
  through. The `whizz` handler's manual pan hack gets deleted — the
  PannerNode replaces it.

### Design decisions

- **Listener anchor**: camera position (what the player sees) vs.
  `playerBody.position`. Camera wins — in drone roam mode the view is
  detached from the vehicle and shots should pan relative to the drone
  feed.
- **Friendly fire**: `ShotEvent.team`/`source` allow keeping player and
  ally fire at full volume while attenuating enemies — a common game
  convention. Decide whether spatialization applies to all teams or only
  `team === "enemy"`.
- **Coordinate scale**: PannerNode positions are unitless; only relative
  distances matter, so raw world meters work if `refDistance`/`maxDistance`
  are tuned in the same units. Verify world scale (1 unit = 1 m?) before
  setting defaults.
- **One shared `AudioContext`**: `ProceduralGunshot` and `ProceduralAudio`
  each hold their own `audioCtx` today — they should share one context (or
  at least one listener) or spatialization will be inconsistent. Likely
  refactor: a single `getAudioContext()` in a shared module
  (`lib/audio/audio.context.ts`) used by both classes.

## Alternative considered — three.js `PositionalAudio`

R3F/three ships `PositionalAudio` + `AudioListener` which wrap the same
`PannerNode` API. Rejected for now: the audio engine is procedural Web
Audio (synthesized buffers, not loaded audio files positioned in a three
scene), so bridging into three's audio graph adds complexity without
benefit. Revisit if/when real positional audio assets arrive.

## Config

New `lib/audio/audio.config.ts` (or constants at top of each audio file):

```ts
export const SPATIAL_AUDIO_CONFIG = {
  panningModel: "equalpower",
  distanceModel: "inverse",
  refDistance: 20,    // meters — full volume inside
  maxDistance: 400,   // meters — silent beyond
  rolloffFactor: 1.5,
  listenerHeightOffset: 1.6, // camera → ear approximation if needed
} as const;
```

## Files

| File | Change |
|---|---|
| `lib/audio/audio.context.ts` | NEW — shared `getAudioContext()` + listener update helper |
| `lib/audio/audio.gunshot.ts` | `play(weapon, position?)` → PannerNode path; share context |
| `lib/audio/audio.procedural.ts` | `play*(position?)` for explosion/impact/whizz/etc.; share context |
| `lib/audio/audio.config.ts` | NEW — spatial tuning constants (or inline) |
| `feature/fx/components/fx-audio.tsx` | pass event positions; per-frame listener update from camera; remove whizz pan hack |
| `lib/fx/fx.bus.ts` | no change needed — events already carry positions |

## Open questions

- Verify world-unit scale (is 1 world unit = 1 meter?) to set
  `refDistance`/`maxDistance` correctly.
- Should ally fire also attenuate, or stay full-volume?
- Do we want distance-based **muffling** (lowpass filter that closes as
  sounds recede) in addition to volume? Cheap to add: a `BiquadFilterNode`
  before the panner with frequency scaled by distance — big realism win for
  "distant battle" feel.
- Explosion/impact sounds: same `PannerNode` path, but consider a minimum
  audible floor so critical gameplay sounds (e.g. player being hit) never
  go fully silent.
