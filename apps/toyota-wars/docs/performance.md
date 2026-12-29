# Performance checklist

Use `?perf=1` to unlock the debug overlay. The overlay reports frame time, JS phase time, RAF cadence named phase costs, event counts, renderer draw calls, triangles, and geometry/texture counts. Draw-call and triangle values are averages from `gl.info.render`; geometry/texture counts are the latest `gl.info.memory` values.

## Current pass

- Arena rocks use eight shared deformed geometries baked into 240 m spatial cell meshes with vertex colors once per arena load so both main and shadow frustums cull out-of-range cells.
- The directional light follows a shadow-texel-snapped player focus with a 1024x1024 map and an 80-unit radius frustum.
- AI vehicle rotation, squad rally point, position tracking, and mission position maps reuse scratch values instead of allocating during frame loops.
- `MissionRunner.update()` still reduces every tick, but throttles snapshot construction to 10 Hz.
- Tree canopies no longer cast shadows; tree fields get a coarse bounding sphere and frustum culling after scatter.
- Health bars and mission/fire designation markers share unit geometries and use mesh scale instead of per-instance geometry args.
- Wheel and impact dust update only active buffer ranges instead of dirtying full 800-slot attributes.
- Road chunks are built once per arena load in 240 m frustum-culled spatial cells; crossroads signposts compute tight bounding spheres for frustum culling.
- Terrain chunks pre-sample a `(segments + 3) × (segments + 3)` padded height grid (1× `getHeight()` per grid point instead of 5×), append `2.5 m` downward edge skirts with boundary normals to hide LOD T-junction cracks, render as individual frustum-culled meshes without `mergeGeometries`, use a 400-entry active-protected LRU geometry cache, and time-slice LOD builds (`2.5 ms`/frame) sorted by ring distance.
- `TerrainManager` renders `uTrack` road darkening into a `2048 × 2048` single-channel `THREE.RedFormat` `DataTexture` with blurred shoulder bleed, location pads, mipmaps, and `4×` anisotropy.
- `TreeField` caches per-cell (`ix:iz`) placements/transforms, restricts trunk shadow casting to the near shadow ring (`SHADOW_CELL_RADIUS = 5`, ±143 m), trims trunk/limb tube tessellation, and renders single-sided-index leaf cards with `THREE.DoubleSide` (−50% canopy triangles); `GrassPatchField` uses world-anchored `45 m` cached tiles with tile-local obstacle filtering so snaps only compute newly entered perimeter strips.
- Removed live `backdrop-filter` blurs over the WebGL canvas on in-game HUD overlays (`hud-parts.module.css`, tactical drawer, drone HUD, touch controls) and replaced the inline SVG `<feTurbulence>` `--hud-noise` filter in `globals.css` with a pure-CSS micro-grain gradient.
- Render-loop phase callbacks use cached per-phase snapshot arrays; projectile stepping reuses a stable context and hoisted proximity offset.
- `render.tsx` keeps `shadows="percentage"`; do not switch to boolean or `"soft"`.
- `MissionRunner.update()` and `evaluateNow()` defer `buildSnapshot()` until urgent state/effect changes or the 10 Hz snapshot interval, `MissionPositionBridge` no longer double-evaluates, and `load()`/`reset()` clear global mission positions.
- `FxAudio`, `PlayerPresenter`, and `AIVehicle` sim/weapon loops register with `useGameFrame` named phases (`camera`, `presentation`, `aiSim`, `weapons`); remaining `useFrame` hooks are per-entity visual effects, `WheelDust` (`@toyota/models`), and `RendererStatsProbe`.
- Hot-loop allocations removed across AI decision mapping, squad perception/target allocation/orchestration, player target filtering, `PositionTracker`, wheel emitters, projectile explosion damage, FX particle pools, and instanced grass scattering (with packed active instances and tight bounding sphere culling).
- Player HUD weapon status updates (`heat`, `reloadRemaining`) are quantized/throttled in `player-store.ts`, `ObjectiveNavReadout` is throttled to 10 Hz on text changes, and HUD/radio consumers use narrow selectors.
- `PlainsEnvironment` normalizes directional light offset distance (`110` units) across `dawn`/`day`/`dusk`/`night` presets so the `80`-unit shadow frustum stays within `[near=1, far=220]`.
- Sub-phase `?perf=1` instrumentation added for `mission.reduce`, `mission.buildSnapshot`, `mission.directives`, `squad.perception`, `squad.situational`, and `squad.targetAllocation`.
- Minimap static layers (background, grid, roads, obstacles) are cached onto an offscreen canvas, per-frame `canvas.clientWidth` layout reflow removed, redraws throttled to ~30 Hz, and nav text skips unchanged DOM writes.
- Removed unused `@react-three/rapier` `<Physics>` / kinematic `<RigidBody>` wrapper from `SceneProviders` and AI vehicles (positions/rotations now write directly to `THREE.Group`, matching `PlayerPresenter`).
- `RendererStatsProbe` wraps `gl.render` directly (including shadow-map pass and `updateMatrixWorld`) and times `perf.sceneBreakdown` separately.
- `StaticBatch` now buckets by `castShadow` and supports `STATIC_BATCH_NO_SHADOW` (applied to `PickupCabInterior`), cab occupants in `CabinSeating` pass `staticPose` and `batch={false}` so they merge into `PickupHull`, bed crew (`gunner` + `loader`) share one `StaticBatch`, and excess vehicle/soldier/kadamol/wheel tessellation was trimmed.

## Measured

- User-reported after Batch A: ~7 FPS to 38+ FPS in a heavy-combat scenario (`?perf=1`).
- Convoy scenario capture before vehicle/minimap/Rapier pass (`1920x884`, DPR 1.0): 42 FPS (`24ms` avg / `50ms` p95 RAF gap, `1.6ms` phase JS, `2.2ms` main-pass render CPU, `6.6ms` GPU, `52ms` main-thread long tasks), `440` gl calls (`393 + 47s`; vehicles = `360` main calls), `722k` tris (`606k + 116ks`; `units:player` = `51 + 28s` calls, `38k + 36ks` tris).
- Post-terrain/culling capture (`1920x884`, DPR 1.0): 43–44 FPS (`23ms` avg / `50ms` p95 RAF gap, `1.5ms` phase JS, `4.2ms` render CPU, `5.3ms` GPU, recurring `52ms` main-thread long tasks outside `useGameFrame`/`gl.render`), `142` gl calls (`118 + 24s`, −68%), `276k` tris (`223k + 53ks`, −62%; `tree-field` = `69k + 44ks` before tree pass). Re-capture after HUD filter & tree shadow/geometry pass.

## Draw calls

- [ ] Check the overlay with a full squad, max vehicles, and heavy combat before changing visuals.
- [x] Prefer instancing for repeated static props where simple: rocks and crossroads signposts.
- [x] Share marker/bar geometries and use mesh scale for variable sizes.
- [x] Keep `castShadow`/`receiveShadow` only where the silhouette or grounding matters; canopy shadow casting removed.
- [x] Keep frustum-culled pools for short-lived effects; avoid one React mesh per particle.
- [ ] Audit new `map`, `filter`, `flatMap`, and object literals in render loops before shipping.
- [ ] Vehicle mesh merging remains deferred: body/turret/accessory hierarchies are behavior-bearing and should be profiled before any merge.

## Shadows

- [x] Keep the light target tied to the active camera/player focus.
- [x] Snap the light target to shadow texels to reduce shimmer.
- [x] Keep the shadow camera bounds just large enough for the active play area.
- [ ] Raise map size only after measuring fill cost; larger maps increase shadow-pass cost.
- [ ] Re-check bias/normal bias after geometry or terrain changes to avoid acne and peter-panning.
- [ ] Re-run dawn/day/dusk/night presets; all use the same follow behavior.

## Allocations and frame phases

- [x] Register Canvas work with `useGameFrame` and a named phase; keep per-entity visual `useFrame` hooks local.
- [x] Hoist reusable `Vector3`, `Quaternion`, `Matrix4`, `Color`, arrays, and maps to module scope or refs where found in hot paths.
- [x] Use partial buffer update ranges for active dust particles.
- [x] Do not mutate shared scratch values that are retained by events or stores.
- [x] Keep owned vector copies for rare Fx events such as shots and impacts.
- [x] Avoid `map`, `filter`, `find`, `flatMap`, `clone`, and fresh object literals inside hot frame callbacks.
- [x] Batch or throttle subscriptions that only feed HUD text.
- [ ] Compare phase p95 and spike counts before/after each change.

## Missions and AI

- [x] Keep `reduce()` on every tick; throttle only snapshot publication.
- [x] Reuse unit-position maps and `Vec2` objects in the mission position bridge.
- [x] Clear or replace global mission positions on reset/load.
- [x] Profile `buildSnapshot()`, squad situational evaluation, target allocation, and directive derivation separately.
- [x] Preserve immutable snapshot semantics even when source maps are reused.

## Terrain and environment

- [x] Keep terrain chunk and road-network focus snapping.
- [x] Keep track segments in the instanced ring buffer; do not return to full texture repaints.
- [ ] Check `map.focusSnap`, `map.trackSegment`, and renderer draw calls during long drives.
- [x] Keep grass/tree patches culled by focus and road/obstacle masks.

## Verification

- [ ] `pnpm --filter @toyota/models check-types`
- [ ] `pnpm --filter @toyota/missions check-types`
- [ ] `pnpm --filter @toyota/missions test`
- [ ] `pnpm --filter toyota-wars exec tsc --noEmit`
- [ ] Confirm the only app typecheck failures are the known unrelated ones documented in the handoff.
- [ ] Review `git diff` and `git status` for unintended generated-file or migration changes.
