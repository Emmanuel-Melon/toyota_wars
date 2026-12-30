# Blender Asset Pipeline & Migration Plan

This document is the master plan for migrating procedural Three.js models in `packages/models` to Blender-authored `.glb` assets, while keeping simulation-coupled systems procedural where Three.js is strictly better.

## Asset Specs (Per Category)

- **[Vehicles, Weapons & Crew](docs/blender/vehicles.md)** — `hilux`, `land-cruiser`, `hiace`, `radar`, mounted weapons (`dshk`, `zu23`, `type63`), wheels, detachable damage parts, and seated/standing soldiers. *(Highest ROI — ~80–85% draw-call reduction on vehicles.)*
- **[Trees & Desert Foliage](docs/blender/trees.md)** — Acacia (`acaciaA/B/C`) and Shade (`shadeA/B`) trees plus desert grass/scrub scatter, integrated into `TreeField` near/far `InstancedMesh` and `GrassPatchField`.
- **[Rocks, Structures & Terrain Props](docs/blender/rocks-and-structures.md)** — Boulders/outcrops (`ArenaObstacles`), modular buildings, watchtowers, checkpoints, compound bases, trenches, and crossroads signposts (`LocationSites`).

---

## What Moves to Blender vs. What Stays Procedural

| System | Current Location | Recommendation | Expected Perf Impact |
| --- | --- | --- | --- |
| **Vehicles & Weapon Mounts** | `packages/models/src/vehicle/`, `weapons/` | **Move to Blender** | **Strongly Positive** — `units:player` drops from `53 + 17s` calls to `~6–8` calls per vehicle; much sharper silhouettes at `2.5k–6k` tris |
| **Crew / Soldiers** | `packages/models/src/soldier/` | **Move to Blender** (static baked crew poses + optional rigged cutscene soldier) | **Positive** — merges static cab/bed crew cleanly with vehicle hull or single instanced draw |
| **Rocks / Boulders** | `packages/models/src/environment/components/arena-obstacles.tsx`, `geometry/rock/` | **Move to Blender** (4–6 variants, `80–250` tris each, 1 shared atlas) | **Neutral to Positive** — extracted `BufferGeometry` plugs straight into the `240 m` spatial cell baker |
| **Structures & Props** | `packages/models/src/environment/components/structures/`, `location-site.tsx`, `trenches/` | **Move to Blender** (modular trim-sheet kit: building, watchtower, checkpoint, walls, sandbags, signposts) | **Neutral to Positive** — 1 shared trim sheet lets `<StaticBatch>` merge every `240 m` cell into `1–2` draw calls |
| **Trees & Scrub** | `packages/models/src/environment/components/trees/`, `grass-patch-field.tsx` | **Move to Blender** (2-mesh trees: `Trunk` + alpha-tested `Canopy` cards, `300–700` tris) | **Neutral to Positive** — extracted geometries drop directly into `TreeField`'s near/far `InstancedMesh` |
| **Terrain Heightfield** | `apps/toyota-wars/lib/map/map.terrain.ts`, `terrain-chunk.tsx`, `terrain-manager.tsx` | **Keep Procedural** | **Critical** — `terrain.getHeight(x, z)` drives vehicle suspension, road grading, `SpawnResolver` slope/ridge occlusion, frustum-culled LOD chunks, and the `2048²` `uTrack` road mask |
| **Road Ribbons & Track Decals** | `road-chunk.core.ts`, `track-decal-buffer.ts` | **Keep Procedural** (upgrade textures with Blender-baked PBR maps) | **Critical** — road geometry conforms dynamically to the graded heightfield |
| **Dust, Smoke, Tracers, Explosions** | `apps/toyota-wars/feature/effects/`, `wheel-dust.tsx` | **Keep Procedural / Runtime FX** | Runtime particle systems and shaders cannot be baked into static meshes |

---

## Measured Baseline & Target Impact

From the `?perf=1` convoy benchmark (`1920×884`, DPR `1.0`, post-terrain culling pass):

- **Before Blender (current procedural models):**
  - `units:player`: **`53 + 17s` draw calls**, `23k + 8.3ks` triangles (1 vehicle alone accounts for nearly half of all `142` GL draw calls when enemy convoys are off-screen, and enemy convoys pushed calls to `360+` when on-screen).
  - `tree-field`: `10 + 5s` calls (recently trimmed from `69k + 44ks` down to near-ring shadows + single-sided-index cards).
  - `arena-obstacles`: `10 + 2s` calls (`240 m` spatial cells).
  - `env:terrain`: `41 + 0s` calls, `81k` triangles.
- **Target after Blender migration (with instancing/batching preserved):**
  - **Per vehicle:** `~6–8` main calls + `~3–5` shadow calls, `3k–6k` triangles. A 9-vehicle firefight drops from `~300–450` vehicle draw calls to **`~55–75` draw calls** while looking dramatically more detailed.
  - **Startup CPU:** Zero JS geometry synthesis for vehicles/rocks/trees/structures (pre-baked binary `.glb` buffers).
  - **VRAM guardrail:** Shared atlases (`512–1024 px` WebP/KTX2) keep total added texture memory under **`~15–25 MB`**.

---

## Shared Blender Export Standard

Every `.glb` exported for *Toyota Wars* must follow these rules so assets plug straight into `packages/models` without runtime hacks:

1. **Scale & Axes:**
   - `1 Blender Unit = 1 meter` (`Scene Properties → Units → Metric`, scale `1.0`).
   - **Forward = `+Z`**, **Up = `+Y`** (glTF exporter default `+Y Up`), **Right = `-X`** (or `+X` symmetric; verify steering/turret yaw).
   - Apply transforms (`Ctrl + A → All Transforms`) before export; zero negative scale.
   - Set **Origin `(0, 0, 0)`** at ground center for static props/trees/structures, and at chassis axle/frame reference for vehicles (see [vehicles.md](docs/blender/vehicles.md)).
2. **Mesh & Material Hygiene:**
   - Merge all non-moving parts that share a material (`Ctrl + J`) **before** export.
   - Target **1–2 materials per asset** (or a shared trim sheet across a category like structures or rocks).
   - Pack PBR maps as **ORM** (`R = Ambient Occlusion`, `G = Roughness`, `B = Metalness`) + BaseColor + Normal.
   - Texture resolution caps: **`512×512`** for rocks/foliage/small props, **`1024×1024`** for vehicles and shared structure trim sheets. Never export 2K/4K uncompressed PNGs.
   - Delete hidden interior faces, unused UV channels, stray cameras/lights, and unapplied Subsurf modifiers.
3. **Export & Compression Pipeline:**
   - Export as **glTF Binary (`.glb`)** with `Include: Selected Objects`, `Data → Mesh → Apply Modifiers`, `UVs`, `Normals`, `Tangents` (only if using normal maps).
   - Run post-export optimization (e.g., `gltf-transform optimize input.glb output.glb --compress meshopt --texture-compress webp`).
   - Store compiled `.glb` files in `apps/toyota-wars/public/models/<category>/` (e.g. `vehicles/`, `trees/`, `environment/`) and keep source `.blend` files out of `public/` (or gitignored/LFS).
4. **Runtime Integration Rule (No Scene-Cloning Traps):**
   - **Instanced / batched assets** (trees, rocks, grass, signposts, structures): load once via `useGLTF`, extract raw `BufferGeometry` + `Material`, and feed into the existing `InstancedMesh` or `240 m` cell-baking pipeline. **Never** mount hundreds of `<primitive object={gltf.scene.clone()} />` nodes.
   - **Vehicles:** load once, clone only the lightweight scene graph (sharing GPU `BufferGeometry` and base `Material` references, never duplicating GPU buffers per unit).

---

## How Big Games Design Maps: Blender vs. Engine (Three.js)

In AA/AAA open-world and vehicular combat games (e.g. *Battlefield*, *Squad*, *War Thunder*, *Mad Max*, *Arma*), **maps are almost never modeled as one giant Blender file**, nor are they built purely from code primitives. They use a **Hybrid Modular Pipeline**:

1. **Terrain = Heightmap + Streaming Engine Chunks (Never a Blender Mesh):**
   - Sculpting or generating a `2–4 km` heightfield (in World Machine, Gaea, Houdini, or procedural noise like our `createTerrainSampler`) gives you an exact analytical/sampled height grid for physics, suspension, AI LOS, road grading, and chunked LOD streaming.
   - Exporting a 2 km terrain as a single Blender `.glb` would break frustum culling, destroy LOD rings, bloat VRAM, and make `getHeight(x, z)` slow or inaccurate.
2. **Modular Kit & Hero Assets = Authored in Blender (DCC):**
   - Artists build reusable **modular kits** in Blender: vehicles, trees, rock outcrops, walls, checkpoints, watchtowers, ruins, wrecks, road barriers, and unique "hero" landmarks (e.g. a bridge, radar compound, destroyed depot).
   - Each piece is exported as an optimized `.glb` with collision metadata and sockets/empties.
3. **World Assembly & Dressing = Engine / Data-Driven Placement:**
   - **Authored layout data** (like our `apps/toyota-wars/data/missions/*/arena.json` + `structures` + `zones` + `roads`) places hero landmarks, bases, road splines, and tactical sightlines intentionally.
   - **Procedural scatter rules** (like our `TreeField`, `GrassPatchField`, `ArenaObstacles`, and `map.network.ts` road grading) automatically paint thousands of rocks, trees, grass tufts, and shoulder blending around those authored landmarks—respecting road clearance, slope limits, and structure footprints.
4. **Atmosphere & Dynamic Details = Runtime Engine Systems:**
   - Dust plumes, tire tracks (`VehicleTrackDecalBuffer`), wheel dust (`WheelDust`), lighting presets (`dawn`/`day`/`dusk`/`night`), fog, shadows, and dynamic battle scars are always engine-driven so they react to gameplay.

### Recommended Map Workflow for *Toyota Wars*

- **Keep** the procedural/graded heightfield (`map.terrain.ts`, `map.network.ts`, `TerrainManager`), mission JSON layout (`arena.json`), and procedural scatter (`TreeField`, `GrassPatchField`, `ArenaObstacles`).
- **Author in Blender:**
  1. All **vehicles & weapons** (biggest visual + FPS win).
  2. **Modular architecture & outpost props** (buildings, watchtowers, checkpoints, walls, sandbag bunkers, fuel drums, ruined hulls) sharing 1 desert trim sheet.
  3. **Rock outcrops & cliff meshes** (larger hero boulders and canyon formations placed via `arena.json` + smaller scatter rocks via `ArenaObstacles`).
  4. **Game-ready trees & desert scrub** plugged into `TreeField` and `GrassPatchField`.
- **Optional future upgrade (Hero Setpieces):** If you want a signature mission landmark (e.g. a fortified oasis village, bridge, or radar hilltop), you can block out the landmark layout in Blender, export the building/cliff kit `.glb`s, and record their `(x, z, yaw)` placements in `arena.json` (or export a lightweight JSON placement manifest from Blender via a 20-line Python script) so the engine still owns terrain, physics, instancing, and AI navigation!

---

## Suggested Rollout Order

1. **Milestone 1 — First Vehicle Proof-of-Concept (`hilux` + `dshk`):** Build 1 pickup + 1 weapon mount in Blender, wire a GLB adapter in `packages/models/src/vehicle/`, and A/B test draw calls and visuals in `?perf=1`.
2. **Milestone 2 — Remaining Vehicles (`land-cruiser`, `hiace`, `radar`) + Weapons (`zu23`, `type63`) + Static Crew.**
3. **Milestone 3 — Rocks & Desert Outpost Structures** (plugging into `ArenaObstacles` `240 m` cell baker and `ArenaStructures` `<StaticBatch>`).
4. **Milestone 4 — Trees & Scrub Foliage** (plugging into `TreeField` near/far `InstancedMesh` and `GrassPatchField`).
