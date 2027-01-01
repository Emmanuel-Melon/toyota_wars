# Blender Asset Spec: Rocks, Structures & Terrain Props

> Parent guide: [blender.md](../../blender.md)

## 1. Current Implementation

### Rocks & Boulders
- **Active renderer:** `packages/models/src/environment/components/arena-obstacles.tsx`
  - Generates **8 procedural variants** via deformed `DodecahedronGeometry(1, 1)` (`80` tris each), scales each rock by its obstacle `radius` (`scaleX/Y/Z`), tints from `ROCK_PALETTE`, and **bakes all rocks per `240 m` spatial cell** into 1 static `BufferGeometry` with vertex colors (`vertexColors: true`, `castShadow`, `receiveShadow`, `frustumCulled`).
  - *(Note: `packages/models/src/environment/geometry/rock/rock.core.ts` also has a higher-detail procedural rock builder with stratified bands and Perlin ridges, currently unused by `ArenaObstacles`.)*

### Structures & Outposts
- **Active renderer:** `packages/models/src/environment/components/arena-structures.tsx`
  - Partitions structures into **`240 m` cells** (`STRUCTURE_CHUNK_SIZE = 240`) and merges each cell via `<StaticBatch>` using a single shared `unitBox` (`BoxGeometry(1, 1, 1)`) and vertex-colored `wallMat` (`structure-assets.ts`).
  - **4 structure archetypes:**
    1. **`building`** (`structures/building.tsx`): default `12 W × 10 D × 6 H` (base command `14×9×5`, barracks `16×6×3.5`), flat mudbrick walls + parapet/roof + doorway/windows.
    2. **`watchtower`** (`structures/watchtower.tsx`): default `4 W × 4 D × 8 H`, stilts (`WATCHTOWER_LEG_RATIO = 0.58`), deck (`0.22 m` thick), gunner slot on deck (`structure-slots.ts`).
    3. **`checkpoint`** (`structures/checkpoint.tsx`): default `20 W × 16 D × 3 H`, central road lane (`laneWidth = 5 m`) along local `Z`, gate facing `+Z`, guard booths left/right, striped barrier arm, sandbags, and 3 rear vehicle bay slots (`structure-slots.ts`).
    4. **`base`** (`structures/base.tsx`, `base-layout.ts`): compound perimeter walls (`wallHeight = 2.2 m`, `gateGap = 24 m`) composing 4 corner `watchtower`s, 1 front `checkpoint`, 1 command `building`, 2 barracks `building`s, and a 2×2 motor pool pad.

### Trenches & Signposts
- **Trenches:** `packages/models/src/environment/components/trenches/trenches.tsx` — segmented box revetments, duckboards, firing steps, and sandbag parapets conforming to carved terrain (`withTrenches()`), merged via `<StaticBatch>`.
- **Crossroads Signposts:** `packages/models/src/environment/components/location-site.tsx` — 5 `InstancedMesh`es (`baseCollar`, `post`, `cap`, `bracket`, `plank`, height `~3.23 m`) with tight bounding-sphere frustum culling.

---

## 2. Performance Gains & Integration Strategy

Because rocks and structures are **already partitioned into `240 m` frustum-culled cells**, moving them to Blender gives a **massive visual jump** (real stratified desert sandstone, mudbrick plaster cracks, corrugated roofs, sandbag stacks, timber watchtowers) while keeping draw calls and shadow cost just as low:

| Category | Current Procedural | Target Blender `.glb` | Key Optimization Rule |
| --- | --- | --- | --- |
| **Rocks (`ArenaObstacles`)** | `80` tris/rock, `1` draw call per visible `240 m` cell, `~2` shadow cells | **`100 – 250` tris/rock**, **still `1` draw call per visible `240 m` cell** | Bake 4–6 `.glb` variants sharing **1 rock atlas** into the existing `240 m` cell baker |
| **Structures (`ArenaStructures`)** | Primitive unit-boxes, `1–2` calls per `240 m` cell via `<StaticBatch>` | **`300 – 1,500` tris/structure**, **still `1–2` calls per `240 m` cell** | All structures share **1 desert trim sheet** (`1024×1024`) so `<StaticBatch>` merges everything in a cell into 1 mesh |
| **Crossroads Signposts** | `5` `InstancedMesh`es (`5` draw calls) | **`1` merged signpost mesh** (`1` `InstancedMesh` = **`1` draw call!**) | Cuts signpost draw calls by **80%** (`5 → 1`) |
| **Hero Outcrops / Landmarks** *(New)* | None | `500 – 2,000` tris per hero cliff/ruin/archway | Placed intentionally in `arena.json` as cover & ridge ambush spots for `SpawnResolver` |

---

## 3. Blender Modeling & Naming Specs

### A. Rock Kit (`public/models/environment/rocks.glb`)

Export **4–6 distinct desert sandstone/basalt boulder variants** inside one `.glb`:

```text
rocks.glb (Each rock centered at X=0, Z=0, base sitting slightly below Y=0, unit radius ~1.0 m)
├── Rock_01    # Broad flat-topped desert boulder (good hull-down cover)
├── Rock_02    # Angular stratified outcrop
├── Rock_03    # Low weathered slab
├── Rock_04    # Tall jagged spire / ridge rock
├── Rock_05    # Eroded cluster
└── Rock_06    # Rounded wadi boulder
```

- **Unit scale rule:** Normalize each rock so its bounding radius is **`~1.0 m`** (matching how `ArenaObstacles` multiplies by `obstacle.radius`). Sink the bottom skirt `-0.25 m` below `Y = 0` so rocks embed cleanly into sloped terrain without floating edges.
- **Material:** 1 shared `512×512` (or `1024×1024`) sandstone PBR texture (`BaseColor`, `Normal`, `ORM`), neutral enough for subtle per-rock vertex-color variation (`ROCK_PALETTE`).
- **Collision alignment:** Keep silhouettes reasonably convex so existing spherical/cylindrical rock colliders (`obstacle.radius`) match visuals accurately.

### B. Modular Structure Kit (`public/models/environment/structures.glb`)

Export modular structures sharing **1 single `1024×1024` Desert Outpost Trim Sheet** (mudbrick plaster, weathered concrete, timber planks, corrugated tin roof, burlap sandbags, red/white striped steel barrier) so `<StaticBatch>` can merge every building, tower, wall, and checkpoint inside a `240 m` cell into **1 draw call**:

| Node Name | Nominal Footprint (m) | Critical Gameplay Constraints | Target Tris |
| --- | --- | --- | --- |
| `Building_Small` | `12 W × 10 D × 5 H` | Origin at ground center `(0,0,0)`; walls flush to footprint for box collision | `300 – 700` |
| `Building_Barracks` | `16 W × 6 D × 3.5 H` | Origin at ground center; fits `base-layout.ts` barracks slots | `350 – 800` |
| `Building_Command` | `14 W × 9 D × 5 H` | Origin at ground center; front entrance faces `+Z` | `500 – 1,100` |
| `Watchtower` | `4 W × 4 D × 8 H` | Deck floor at **`Y = 4.86 m`** (`height * 0.58 + 0.22`) so `gunner` slot stands flush on the deck | `400 – 900` |
| `Checkpoint` | `20 W × 16 D × 3 H` | **Clear `5 m+` central drive-through lane along local `Z`**; gate faces `+Z`; keep rear bay zones (`z < -1.6 m`) clear for `getCheckpointSlots()` vehicles | `600 – 1,300` |
| `Wall_Segment` | `4 W × 2.2 H × 0.6 D` | Tileable compound perimeter wall (`base-layout.ts` `wallHeight = 2.2 m`) | `60 – 150` |
| `Sandbag_Wall` | `3 W × 0.9 H × 0.9 D` | Tileable trench parapet / checkpoint cover | `80 – 180` |
| `Signpost_Crossroads` | `1.6 W × 3.3 H × 0.4 D` | Single merged wooden signpost replacing `LocationSites`'s 5 primitives (`5 → 1` draw call) | `120 – 250` |

### C. Trenches & Micro-Props (`public/models/environment/props.glb`) *(Optional)*
- **Trenches:** Keep the segmented terrain-following layout in `trench-layout.ts`, or swap the box sandbag parapet for a tiled low-poly `Sandbag_Wall` mesh instanced along trench segments.
- **Scatter detail props (non-blocking or small cover):** Fuel drums (`40–60` tris), ammo crates (`30–50` tris), concrete jersey barriers (`40–80` tris), ruined vehicle hulks (`800–1,500` tris), telecom/radar masts (`200–400` tris) — all mapped onto the same shared outpost trim sheet!

---

## 4. Integration Notes

- **Rocks (`arena-obstacles.tsx`, `rock-gltf.ts`):** `loadRockPackGltf("/models/environment/rocks.glb")` extracts `Rock_01`..`Rock_06` and their shared sandstone PBR material (`map`, `normalMap`, `vertexColors: true`). `ArenaObstacles` feeds those variants into the existing `240 m` spatial cell baker (`bakeRockCellGeometry`), copying `uv`, multiplying baked `COLOR_0` AO by per-rock tints (`GLB_ROCK_TINTS`), and grounding them at `y = groundY` (falling back to procedural dodecahedrons if `rocks.glb` is absent).
- **Structures (`arena-structures.tsx`, `structure-gltf.ts`, `location-site.tsx`):** `loadStructurePackGltf("/models/environment/structures.glb")` extracts all 8 modular nodes (`Building_Small`, `Building_Barracks`, `Building_Command`, `Watchtower`, `Checkpoint`, `Wall_Segment`, `Sandbag_Wall`, `Signpost_Crossroads`) sharing one `1024×1024` desert outpost trim sheet (`Outpost_Trim_Mat`, `vertexColors: true` with baked `COLOR_0` AO) and identical `(position, normal, uv, color)` attributes so `<StaticBatch>` merges every structure in a `240 m` cell into 1 draw call while keeping `getStructureSlots()` and `slotToWorld()` untouched. `LocationSites` reuses `Signpost_Crossroads` to collapse 5 procedural `InstancedMesh`es into 1 draw call.
- **Critical `<StaticBatch>` rule:** Ensure every mesh inside `structures.glb` has the **exact same vertex attribute set** (`position`, `normal`, `uv`) and references the **same shared Material** — otherwise `StaticBatch` will split them into separate draw-call buckets.
- **Shadow hygiene:** Keep `castShadow={true}` on main building/tower/rock silhouettes, and mark small interior props, ground pads (`motorPoolPad`), and duckboards with `userData={{ [STATIC_BATCH_NO_SHADOW]: true }}` so they never bloat the `80 m` directional shadow pass.
