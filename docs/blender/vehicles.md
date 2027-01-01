# Blender Asset Spec: Vehicles, Mounted Weapons & Crew

> Parent guide: [blender.md](../../blender.md)

## 1. Current Implementation

Vehicles are currently assembled in React Three Fiber from dozens of procedural primitive meshes (`BoxGeometry`, `CylinderGeometry`, `ExtrudeGeometry`):

- **Vehicle definitions & loadouts:** `apps/toyota-wars/lib/vehicles/vehicle.config.ts`
  - **`hilux`** (`technical` platform, `dshk` heavy MG, `light` template, 240 HP)
  - **`land-cruiser`** (`armored` platform, `zu23` twin autocannon, `medium` template, 400 HP)
  - **`hiace`** (`support` platform, `type63` 107 mm rocket pod, `heavy` template, 640 HP)
  - **`radar`** (allied/enemy intel vehicle, 420 HP)
- **Visual hierarchy:** `apps/toyota-wars/feature/vehciles/components/vehicle.tsx`
  - **Unsprung root:** `<Wheels />` (4 wheels; front axle steers + spins, rear axle spins via `useWheelSpin`).
  - **Sprung body (`bodyRef`):** rocks on firing recoil/suspension (`useVehicleEffects`) and holds:
    - `<VehicleBody />` → `packages/models/src/vehicle/components/pickup/` (`pickup-hull.tsx`, `pickup-cab.tsx`, `pickup-bed.tsx`, `pickup-cab-interior.tsx`, `pickup-shell.tsx`, plus 20+ sub-component files).
    - `<BedWeapon />` → `packages/models/src/weapons/components/` (`dshk-mount.tsx`, `zu23-mount.tsx`, `type63-mount.tsx`) + bed crew (`crew-gunner.tsx`) driven by `useTurretAim`.
- **Soldiers / Crew:** `packages/models/src/soldier/soldier.tsx` (cab driver/passenger with `staticPose` + bed gunner/loader rotating with turret).
- **Wreck state:** When `wrecked` is true, `vehicle.tsx` hides `<BedWeapon />` and switches body palette to scorched charcoal (`#4a4238` / `#1d1b18` / `#2a2620`) while `useVehicleEffects` tilts/sinks the hull.

### Key Dimensions & Attachment Points (`vehicle-visual.config.ts`)

Keep Blender proportions aligned with physics/collision hitboxes and wheel contact:

| Dimension | Value (meters) | Notes |
| --- | --- | --- |
| Hull reference box | `2.6 W × 1.15 H × 4.2 L` | Physics collision radius & part hitboxes |
| Pickup body width | `1.85 m` | `frontZ = +2.65`, `rearZ = -2.65` |
| Wheel radius / width | `0.55 m` radius / `0.45 m` width | Ground contact at `axleY - radius` |
| Front / Rear axle Z | `+1.5 m` (steers) / `-1.5 m` (fixed) | `trackHalfWidth ≈ 1.425 m`, `axleY = -0.225 m` |
| Bed floor / Weapon mount | `bedFloorY = 0.50 m`, `mountZ = -1.65 m` | Turret yaw pivot sits here |
| Muzzle forward Z | DShK `1.85 m`, ZU-23 `1.95 m`, Type-63 `1.65 m` | Relative to turret pitch pivot |

---

## 2. Performance Gains

Vehicles are currently the **#1 draw-call bottleneck** in the game:

| Metric | Current Procedural | Target Blender `.glb` | Savings |
| --- | --- | --- | --- |
| **Draw calls / vehicle (main)** | `~51–53` (`units:player ×53`) | **`6–8`** (Hull, TurretYaw, TurretPitch, 4 Wheels, optional Glass) | **−85%** |
| **Shadow draw calls / vehicle** | `17–28` | **`3–5`** (Hull + Turret + Wheels; no interior/glass shadow) | **−75%** |
| **Triangles / vehicle** | `~23k` (`units:player`) | **`2.5k – 5k`** (light/medium), **`4k – 7k`** (heavy) | **−75%** |
| **9-vehicle combat scene** | `~350–450` vehicle draw calls | **`~55–72`** vehicle draw calls | **~6× fewer calls** |

---

## 3. Required Blender Node Hierarchy & Naming Convention

To plug directly into `useWheelSpin`, `useTurretAim`, `muzzleRef`, recoil kick (`BARREL_KICK = 0.22`), and per-part destruction (`wheelFL/FR/RL/RR`, `body`, `turret`) without rewriting gameplay logic, structure every vehicle `.glb` like this:

```text
VehicleRoot (Origin at 0,0,0, facing +Z, Y-Up)
├── Hull_Static          # Merged chassis, cab exterior, bed, bullbar, mirrors, cab crew (castShadow + receiveShadow)
├── Hull_Interior        # Optional low-poly dash/seats if separate (castShadow = FALSE)
├── Glass                # Optional tinted windshield/windows (single shared translucent or glossy dark material, castShadow = FALSE)
├── Wheel_FL             # Pivot at wheel center (+trackHalfWidth, axleY, +1.5)
├── Wheel_FR             # Pivot at wheel center (-trackHalfWidth, axleY, +1.5)
├── Wheel_RL             # Pivot at wheel center (+trackHalfWidth, axleY, -1.5)
├── Wheel_RR             # Pivot at wheel center (-trackHalfWidth, axleY, -1.5)
└── Mount_Socket         # Empty at bed turret mount (0, bedFloorY, -1.65)
```

Export each **mounted weapon** as its own modular `.glb` (so any weapon can mount on any vehicle!):

```text
WeaponRoot (Origin at pedestal base 0,0,0, facing +Z)
├── Pedestal             # Static base bolted to bed
└── Turret_Yaw           # Rotates around Y (bound to yawRef); may include baked gunner/loader silhouette
    └── Turret_Pitch     # Rotates around X (bound to pitchRef)
        └── Barrel_Slide # Translates along -Z on recoil kick (bound to slideRef)
            ├── Muzzle_0 # Empty at barrel tip facing +Z (bound to muzzleRef)
            └── Muzzle_1 # Optional second barrel tip (for ZU-23 twin barrels)
```

> **Tip on Wheels:** Model **one** wheel mesh (`150–250` tris) and reuse its `BufferGeometry` across all 4 wheel nodes (and even across vehicle models if tires match) to minimize GPU buffers and draw overhead.

---

## 4. Materials, Faction Paint & Wreck States

- **Material budget:** **1 main opaque PBR material** (`1024×1024` BaseColor + Normal + ORM) + optional **1 Glass material** (or bake opaque dark reflective glass directly into the main atlas to save another draw call!).
- **Faction palette tinting (`pickFactionPalette`):**
  - Currently vehicles support ally (`sand`, `tan`, `terracotta`) and enemy (`steel`, `slate`, `olive`) paint schemes plus vehicle numbers (`vehicle-number.texture.ts`).
  - **Cleanest Blender approach:** Put painted metal panels on a dedicated material slot (`Mat_BodyPaint` — base texture painted neutral light grey/white with baked ambient occlusion, dust, and scratches) and non-painted parts (tires, steel gun, rubber, glass, interior) on `Mat_Hardware`. At runtime, only `Mat_BodyPaint` gets tinted by `palette.body` (shared per faction palette, **not** cloned per unit!). That keeps each vehicle at **2 materials total** while supporting every faction color and scorched wreck tinting (`#4a4238`).
- **Wreck / destroyed state:**
  - Simplest: swap `Mat_BodyPaint` to a shared scorched charred material and hide `Mount_Socket` / detached `Wheel_*` nodes (matches current behavior).
  - Optional later polish: export a single collapsed/burned wreck `.glb` variant per chassis.

---

## 5. Asset Checklist & Poly Budgets

| File (`public/models/vehicles/`) | Replaces | Target Tris | Materials | Priority |
| --- | --- | --- | --- | --- |
| `hilux.glb` | `hilux` pickup hull + cab + bed + wheels | `2,500 – 4,000` | 2 (`BodyPaint`, `Hardware`) | **P0 (First prototype)** |
| `land-cruiser.glb` | `land-cruiser` armored technical | `3,000 – 5,000` | 2 | **P0** |
| `hiace.glb` | `hiace` heavy support truck | `3,500 – 5,500` | 2 | **P1** |
| `radar.glb` | `radar` intel vehicle + rotating `Radar_Dish` node | `3,000 – 5,000` | 2 | **P2** |
| `weapon-dshk.glb` | `dshk-mount.tsx` | `600 – 1,200` | 1 (`Hardware`) | **P0** |
| `weapon-zu23.glb` | `zu23-mount.tsx` | `1,000 – 1,800` | 1 (`Hardware`) | **P0** |
| `weapon-type63.glb` | `type63-mount.tsx` | `800 – 1,400` | 1 (`Hardware`) | **P1** |
| `crew-static.glb` | Seated cab/bed crew (`soldier.tsx`) | `350 – 600` / pose | 1 (`CrewAtlas`) | **P1** |

---

## 6. Integration Notes (Pass 2 Implemented)

- **Shared merged GLB loader (`packages/models/src/vehicle/gltf/vehicle-gltf.ts`):**
  - Keeps `packages/models` free of `apps/*` imports and exports `loadMergedVehicleChassis`, `loadMergedWeaponRig`, `preloadMergedVehicleAssets`, and `instantiateMergedVehicle` under `Vehicle.*`.
  - **Load-time geometry merging by animation group + material:** Collapses ~260 static hull meshes into ~7–9 shared `BufferGeometry` buckets (`Hull_Static`), deduplicates all 4 wheels into 2 shared `(Left, Right)` wheel geometry sets, and merges each weapon's `Pedestal`, `Turret_Yaw`, `Turret_Pitch`, and `Barrel_Slide` separately—dropping draw calls from **~390/vehicle to ~18–22/vehicle** (~20× reduction) with zero per-unit geometry clones.
  - **Faction palette variations without extra GLBs:** Converts the baked camo texture once into a neutral high-key luminance texture (`toNeutralCamoTexture`) and caches per-palette `MeshStandardMaterial` instances for `LC_Mat_fabric_primary` (`palette.body`), `LC_Mat_fabric_secondary` (`palette.cabin`), and `LC_Mat_accent` (`palette.accent`), while sharing hardware/metal/rubber/glass materials across all vehicles and swapping to a single shared charred material when wrecked.
  - **Modular weapon mounting:** Extracts the embedded ZU-23 from `public/models/vehicles/landcruiser_zu23_military.glb` and mounts standalone `public/models/vehicles/weapon_dshk_military.glb` (`hilux`) and `public/models/vehicles/weapon_type63_military.glb` (`hiace` / `radar`) onto `Mount_Socket` across player, allies, and enemies.
  - **Baked vehicle crews (`--crew full`, `--gunner`):** Cab crew (`LC_Driver_Root`, `LC_Passenger_Root`) are merged into a dedicated `crewGroup` under `bodyGroup` so they rock with suspension, inherit faction uniform/vest tints (`fabric_primary` / `fabric_secondary`), and hide cleanly when `wrecked === true`. Weapon gunners (`LC_Gunner` on ZU-23, DShK, and Type-63) live under `Turret_Yaw`, rotating automatically with aim and hiding with `weaponRoot` on destruction.
  - Preloaded via `preloadAllVehicleGlbs()` on scene mount so dynamic `WaveDirector` spawns never hitch.
  - Excludes `LC_Mat_visor`, `LC_Mat_emissive`, windshields, and mirrors from `castShadow`.
- **Optional next Blender-side export pass (file size & triangle budget):**
  - In the Blender Python generator (`models/learning`), joining meshes by animation group + reducing cylinder segments on micro bolts/ribs/ammo links and exporting with Draco/Meshopt compression will shrink `landcruiser_zu23_military.glb` from `3.0 MB / 45k tris` down to `~350–600 KB / 6k–12k tris` with zero runtime code changes required.
