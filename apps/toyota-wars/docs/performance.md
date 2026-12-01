# Performance checklist

Use `?perf=1` to unlock the debug overlay. The overlay reports frame time, JS phase time, RAF cadence named phase costs, event counts, renderer draw calls, triangles, and geometry/texture counts. Draw-call and triangle values are averages from `gl.info.render`; geometry/texture counts are the latest `gl.info.memory` values.

## Current pass

- Arena rocks use eight shared deformed geometries and instanced meshes instead of one mesh per rock.
- The directional light follows a shadow-texel-snapped player focus with a 1024x1024 map and an 80-unit radius frustum.
- AI vehicle rotation, squad rally point, position tracking, and mission position maps reuse scratch values instead of allocating during frame loops.
- `MissionRunner.update()` still reduces every tick, but throttles snapshot construction to 10 Hz.
- Tree canopies no longer cast shadows; tree fields get a coarse bounding sphere and frustum culling after scatter.
- Health bars and mission/fire designation markers share unit geometries and use mesh scale instead of per-instance geometry args.
- Wheel and impact dust update only active buffer ranges instead of dirtying full 800-slot attributes.
- Road chunk geometries are rebuilt per snapped view in the manager and disposed on change; crossroads signposts use instanced parts.
- Render-loop phase callbacks use cached per-phase snapshot arrays; projectile stepping reuses a stable context and hoisted proximity offset.
- `render.tsx` keeps `shadows="percentage"`; do not switch to boolean or `"soft"`.

## Measured

- User-reported after Batch A: ~7 FPS to 38+ FPS in a heavy-combat scenario (`?perf=1`). Capture before/after draw calls, triangles, and phase p95 when repeating for a full baseline.

## Draw calls

- [ ] Check the overlay with a full squad, max vehicles, and heavy combat before changing visuals.
- [x] Prefer instancing for repeated static props where simple: rocks and crossroads signposts.
- [x] Share marker/bar geometries and use mesh scale for variable sizes.
- [x] Keep `castShadow`/`receiveShadow` only where the silhouette or grounding matters; canopy shadow casting removed.
- [ ] Keep frustum-culled pools for short-lived effects; avoid one React mesh per particle.
- [ ] Audit new `map`, `filter`, `flatMap`, and object literals in render loops before shipping.
- [ ] Vehicle mesh merging remains deferred: body/turret/accessory hierarchies are behavior-bearing and should be profiled before any merge.

## Shadows

- [ ] Keep the light target tied to the active camera/player focus.
- [ ] Snap the light target to shadow texels to reduce shimmer.
- [ ] Keep the shadow camera bounds just large enough for the active play area.
- [ ] Raise map size only after measuring fill cost; larger maps increase shadow-pass cost.
- [ ] Re-check bias/normal bias after geometry or terrain changes to avoid acne and peter-panning.
- [ ] Re-run dawn/day/dusk/night presets; all use the same follow behavior.

## Allocations and frame phases

- [ ] Register Canvas work with `useGameFrame` and a named phase; keep per-entity visual `useFrame` hooks local.
- [x] Hoist reusable `Vector3`, `Quaternion`, `Matrix4`, `Color`, arrays, and maps to module scope or refs where found in hot paths.
- [x] Use partial buffer update ranges for active dust particles.
- [ ] Do not mutate shared scratch values that are retained by events or stores.
- [ ] Keep owned vector copies for rare Fx events such as shots and impacts.
- [ ] Avoid `map`, `filter`, `find`, `flatMap`, `clone`, and fresh object literals inside hot frame callbacks.
- [ ] Batch or throttle subscriptions that only feed HUD text.
- [ ] Compare phase p95 and spike counts before/after each change.

## Missions and AI

- [ ] Keep `reduce()` on every tick; throttle only snapshot publication.
- [ ] Reuse unit-position maps and `Vec2` objects in the mission position bridge.
- [ ] Clear or replace global mission positions on reset/load.
- [ ] Profile `buildSnapshot()`, squad situational evaluation, target allocation, and directive derivation separately.
- [ ] Preserve immutable snapshot semantics even when source maps are reused.

## Terrain and environment

- [ ] Keep terrain chunk and road-network focus snapping.
- [ ] Keep track segments in the instanced ring buffer; do not return to full texture repaints.
- [ ] Check `map.focusSnap`, `map.trackSegment`, and renderer draw calls during long drives.
- [ ] Keep grass/tree patches culled by focus and road/obstacle masks.

## Verification

- [ ] `pnpm --filter @toyota/models check-types`
- [ ] `pnpm --filter @toyota/missions check-types`
- [ ] `pnpm --filter @toyota/missions test`
- [ ] `pnpm --filter toyota-wars exec tsc --noEmit`
- [ ] Confirm the only app typecheck failures are the known unrelated ones documented in the handoff.
- [ ] Review `git diff` and `git status` for unintended generated-file or migration changes.
