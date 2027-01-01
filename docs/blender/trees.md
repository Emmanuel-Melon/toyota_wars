# Blender Asset Spec: Trees & Desert Foliage

> Parent guide: [blender.md](../../blender.md)

## 1. Current Implementation

### Trees (`packages/models/src/environment/components/trees/`)
- **Species registry:** `tree-species.ts` defines **5 shared variants** across 2 Sahel/Kordofan archetypes:
  - `acaciaA`, `acaciaB`, `acaciaC` — flat-topped umbrella acacias (`minScale: 0.9`, `maxScale: 1.6`, `trunkRadius: 0.30 m`).
  - `shadeA`, `shadeB` — broader domed desert shade trees (`minScale: 0.8`, `maxScale: 1.3`, `trunkRadius: 0.38 m`).
- **Procedural geometry:** `geometry/tree/tree.core.ts` & `tree.config.ts` build each species as a `{ trunk: BufferGeometry, canopy: BufferGeometry }` pair:
  - `trunk`: merged `CatmullRomCurve3` tubes (`~216–234` tris after tessellation trim).
  - `canopy`: scattered textured quad cards (`~50–90` cards × 2 tris = `~100–180` tris) with baked vertex-color underside darkening (`shadeBase: 0.45` to `1.0`).
- **Rendering pipeline:** `tree-field.tsx` renders all 5 species via `InstancedMesh` with:
  - Per-cell (`ix:iz`, `26 m` cells, `4096`-entry cache) deterministic scatter shared 1:1 with trunk colliders (`apps/toyota-wars/lib/map/tree-obstacles.ts`).
  - **Near/far trunk shadow split:** `trunkNear` (`castShadow`, within `±143 m`) and `trunkFar` (`castShadow={false}`, outer rings 6–10).
  - **`canopy`:** `alphaTest: 0.45`, `side: THREE.DoubleSide`, `castShadow={false}`, `vertexColors: true`, per-instance color tinting (`CANOPY_TINTS`).
- **Textures:** `tree-textures.ts` procedurally paints bark albedo + bump and leaf cluster albedo + alpha onto `2D` canvases at startup.

### Grass & Scrub (`packages/models/src/environment/components/grass-patch-field.tsx`)
- Builds a single desert grass tuft geometry (8 curved tapered blades merged into `~64` tris), instanced up to `900` tufts across world-anchored `45 m` cached tiles (`4×4` window around the player), with per-instance color variation (`GRASS_PALETTE`), terrain slope alignment, and `castShadow={false}`.

---

## 2. Performance Gains & Pitfalls

Trees are the **easiest category to accidentally ruin performance with** in Blender if built like render-scene foliage, and a **big visual upgrade at zero/positive perf cost** if built as game-ready card trees:

| Metric | Current Procedural | Target Blender `.glb` | Risk If Done Wrong |
| --- | --- | --- | --- |
| **Draw calls (`tree-field`)** | `15` main + `5` shadow (`5 species × 3 meshes`) | **Identical (`15 + 5s`)** — drop-in `BufferGeometry` swap | Cloning `.glb` scenes per tree = `300+` draw calls (fatal) |
| **Triangles / tree** | `~350 – 420` tris | **`300 – 750` tris** (`150–300` trunk + `150–450` leaf cards) | Blender sapling/leaf generators easily emit `20k–60k` tris/tree |
| **Shadow triangles** | `~5k` (near-ring trunks only) | **`~4k – 8k`** (trunks only; canopies never cast shadows) | Enabling canopy shadows adds heavy alpha-tested shadow-map cost |
| **Fillrate / Overdraw** | Low (`alphaTest: 0.45`, opaque pass) | **Low** (keep `alphaTest`, never `transparent: true`) | Alpha-blended cards cause massive GPU overdraw & sorting bugs |
| **Startup CPU** | Generates 5 trees + 4 procedural canvases in JS | **Zero JS geometry/texture synthesis** | — |

---

## 3. Required Blender Structure & Material Rules

Export each species (or pack all 5 species into **one** `trees.glb` collection!) with exactly **2 meshes per species**:

```text
trees.glb (Origin of each species at ground base 0,0,0, Y-Up)
├── Acacia_A_Trunk       # Single merged mesh, UV-mapped to shared bark atlas
├── Acacia_A_Canopy      # Single merged mesh of low-poly leaf-branch cards, UV-mapped to shared leaf atlas
├── Acacia_B_Trunk
├── Acacia_B_Canopy
├── Acacia_C_Trunk
├── Acacia_C_Canopy
├── Shade_A_Trunk
├── Shade_A_Canopy
├── Shade_B_Trunk
└── Shade_B_Canopy
```

### Critical Modeling & Shading Rules

1. **Match Trunk Radii to Colliders:**
   - Keep base trunk radius close to `0.30 m` (Acacia) and `0.38 m` (Shade) at scale `1.0`, and extend the trunk root `-0.15 m` below `Y = 0` so trunks never float on sloped hills.
2. **Use Leaf Cards, Not Individual 3D Leaves:**
   - Paint/bake **3–4 rich acacia/desert leaf-branch clusters** onto a single `512×512` (or `1024×1024`) **Alpha-Tested Atlas** (`BaseColor` + `Alpha` channel).
   - Arrange `40–100` slightly bent/crossed cards (`2–4` tris per card) around the branch tips to form the iconic flat umbrella acacia silhouette.
   - **Never** double-side cards by duplicating faces in Blender — leave cards single-sided and let `canopyMaterial` (`side: THREE.DoubleSide`, `alphaTest: 0.45`) handle both sides at half the triangle count.
3. **Transfer Canopy Normals (Secret to Great Stylized/Realistic Trees):**
   - Point canopy vertex normals **outward from the crown center** (using Blender's `Data Transfer` modifier from an invisible ellipsoid/dome proxy onto the leaf cards!). That prevents harsh dark seams between intersecting cards and matches how `tree.core.ts` currently blends dome normals.
4. **Bake Ambient Occlusion into Vertex Colors (`Col` attribute):**
   - Darken interior/underside canopy vertices (`~0.45` inside → `1.0` outer crown) into a vertex color attribute so `canopyMaterial` (`vertexColors: true`) keeps natural depth with zero extra texture lookups.
5. **Keep Base Textures Neutral Enough for Instance Tinting:**
   - `TreeField` multiplies every instance by `TRUNK_TINTS` / `CANOPY_TINTS` for natural grove variety. Keep the leaf/bark albedo moderately light/bright so multiplicative tinting doesn't crush shadows to black.

---

## 4. Desert Scrub & Grass Upgrades (Optional)

In addition to `grass-patch-field.tsx`'s current blade tuft (`64` tris), you can export a small `foliage.glb` containing **2–3 desert scrub variants** (`30–80` tris each: dry grass clump, thorny desert bush, scrub sage) sharing the same `512×512` foliage alpha-test atlas, and swap `createDesertTuftGeometry()` directly for the extracted `BufferGeometry`.

---

## 5. Asset Checklist & Budgets

| File (`public/models/trees/`) | Contents | Target Tris / Asset | Textures |
| --- | --- | --- | --- |
| `trees.glb` | `Acacia_A/B/C` + `Shade_A/B` (`*_Trunk` & `*_Canopy`) | `150–300` trunk, `150–450` canopy | 1 shared `512²` bark + 1 shared `512–1024²` leaf atlas |
| `desert-scrub.glb` *(optional)* | 2–3 dry grass / thornbush tufts | `30 – 90` tris each | Shared foliage alpha-test atlas |

---

## 6. Integration Notes (Implemented)

- **Multi-species GLB loader (`packages/models/src/environment/components/trees/tree-gltf.ts`):** `loadTreePackGltf("/models/trees/trees.glb")` extracts all 5 species (`Acacia_A/B/C`, `Shade_A/B` `*_Trunk` + `*_Canopy`, `~604` tris/tree, `3,020` tris combined across all 5 variants) with baked `COLOR_0` AO vertex colors and shared `Tree_Bark_Mat` + alpha-tested `MASK` `Tree_Canopy_Mat` (`alphaTest: 0.45`, `transparent: false`, `depthWrite: true`, `side: THREE.DoubleSide`).
- **`TreeField` & `TreePatches`:** Load `/models/trees/trees.glb` by default with zero changes to `tree-placement.ts`, `tree-obstacles.ts` colliders, `TreeField`'s per-cell cache, or its near/far trunk shadow split.
- Loose prototype `public/acacia.glb` (`9,952` tris/tree) has been removed.
