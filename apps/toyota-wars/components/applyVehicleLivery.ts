import * as THREE from "three";
import { FACTION_LIVERIES, type Faction } from "./liveryConfig";
import {
  getEmblemTexture,
  getPaintedTextTexture,
  getStencilTexture,
  getScrimNetTexture,
} from "./decalCanvas";
import { attachVehicleWeathering, type DirtTier } from "./vehicleWeatheringShader";

export { pickDirtTier };

const EXCLUDED_OBJECT_PREFIXES = [
  "LC_Driver",
  "LC_Passenger",
  "LC_RearLeft",
  "LC_RearRight",
  "LC_Gunner",
  "LC_Seat_",
  "LC_Steering_",
  "GLB_CabCrew_Merged",
  "GLB_Weapon_Root",
];

const FACTION_CAMO_PALETTES: Record<
  Faction,
  { camoChance: number; colorA: string; colorB: string; dustColor: string }
> = {
  ally: {
    camoChance: 0.35,
    colorA: "#8d7e60",
    colorB: "#565e49",
    dustColor: "#b89f7c",
  },
  enemy: {
    camoChance: 0.65,
    colorA: "#2e3528",
    colorB: "#6c6451",
    dustColor: "#b49c7a",
  },
};

const DIRT_PRESETS: Record<
  DirtTier,
  {
    dustStrength: number;
    topDustStrength: number;
    splatterStrength: number;
    mudCoat: number;
    mudBumpScale: number;
    wheelDust: number;
    glassHaze: number;
  }
> = {
  dusty: {
    // Subtle lower-body road dust; military camo & paint stay crisp and dominant
    dustStrength: 0.24,
    topDustStrength: 0.08,
    splatterStrength: 0.22,
    mudCoat: 0.0,
    mudBumpScale: 0.025,
    wheelDust: 0.38,
    glassHaze: 0.05,
  },
  splattered: {
    // Light wheel-arch mud flecks and scattered dust streaks
    dustStrength: 0.32,
    topDustStrength: 0.12,
    splatterStrength: 0.45,
    mudCoat: 0.12,
    mudBumpScale: 0.04,
    wheelDust: 0.48,
    glassHaze: 0.08,
  },
  mud_caked: {
    // Field-worn patchy mud accents that still let the military camo read clearly
    dustStrength: 0.38,
    topDustStrength: 0.16,
    splatterStrength: 0.56,
    mudCoat: 0.26,
    mudBumpScale: 0.055,
    wheelDust: 0.56,
    glassHaze: 0.11,
  },
};

function pickDirtTier(rand: () => number): DirtTier {
  const r = rand();
  if (r < 0.50) return "dusty";
  if (r < 0.85) return "splattered";
  return "mud_caked";
}

function makeRng(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function pick<T>(items: readonly T[], rand: () => number): T {
  return items[Math.floor(rand() * items.length)];
}

function makeDecalMaterial(map: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({
    map,
    transparent: true,
    depthWrite: false,
    roughness: 0.88,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
}

function isExcludedFromVehicleWeathering(obj: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (cur.name === "Mount_Socket") return true;
    for (const prefix of EXCLUDED_OBJECT_PREFIXES) {
      if (cur.name.startsWith(prefix)) return true;
    }
    cur = cur.parent;
  }
  return false;
}

export function applyVehicleLivery(
  vehicleRoots: THREE.Object3D | readonly THREE.Object3D[],
  faction: Faction,
  seed: number,
  opts?: { dirtTier?: DirtTier },
): () => void {
  const roots: readonly THREE.Object3D[] = Array.isArray(vehicleRoots)
    ? vehicleRoots
    : [vehicleRoots as THREE.Object3D];
  const pool = FACTION_LIVERIES[faction];
  const camoPalette = FACTION_CAMO_PALETTES[faction];
  const rand = makeRng(seed);

  const bodyColor = new THREE.Color(pick(pool.bodyColors, rand));
  // Subtle per-truck lightness jitter so a convoy doesn't look cloned
  bodyColor.offsetHSL(0, 0, (rand() - 0.5) * 0.06);

  const paintColor = pick(pool.paintColors, rand);
  const accentColor = pick(pool.accentColors, rand);

  const dirtTier = opts?.dirtTier ?? pickDirtTier(rand);
  const dirt = DIRT_PRESETS[dirtTier];

  // Mud-caked trucks usually sit over a dark/olive base so rub-throughs contrast nicely
  const useCamo = dirtTier !== "mud_caked" && rand() < camoPalette.camoChance;

  const camoScale = 1.4 + rand() * 0.7;

  const doorTextMat = makeDecalMaterial(
    getPaintedTextTexture(pick(pool.doorSlogans, rand), paintColor, 512, 192, seed),
  );
  const bedTextForeMat = makeDecalMaterial(
    getPaintedTextTexture(pick(pool.bedSlogans, rand), paintColor, 512, 224, seed + 1),
  );
  const bedTextAftMat = makeDecalMaterial(
    getPaintedTextTexture(pick(pool.bedSlogans, rand), paintColor, 512, 224, seed + 6),
  );
  const bedBannerMat = makeDecalMaterial(
    getPaintedTextTexture(pick(pool.bedSlogans, rand), paintColor, 1024, 128, seed + 2),
  );
  const tailgateMat = makeDecalMaterial(
    getPaintedTextTexture(pick(pool.tailgateSlogans, rand), paintColor, 512, 128, seed + 3),
  );
  const emblemMat = makeDecalMaterial(
    getEmblemTexture(pick(pool.emblems, rand), paintColor, accentColor, seed + 4),
  );
  const stencilMat = makeDecalMaterial(
    getStencilTexture(pick(pool.stencils, rand), paintColor, seed + 5),
  );

  const useBedBanner = rand() < pool.bedBannerChance;
  const showHoodEmblem = rand() < 0.65;

  const scrimMat = new THREE.MeshStandardMaterial({
    map: getScrimNetTexture(
      faction === "enemy" ? "#3b402f" : "#6b634b",
      "#baa17b",
      seed,
    ),
    alphaTest: 0.42,
    side: THREE.DoubleSide,
    roughness: 0.96,
    metalness: 0.0,
  });

  // Roll prop loadout (heavier netting on mud_caked / splattered trucks)
  const netBias = dirtTier === "mud_caked" ? 0.25 : dirtTier === "splattered" ? 0.10 : -0.15;
  const showFrontGrilleNet = rand() < Math.min(0.9, 0.55 + netBias);

  // Roll left and right bed-rail accessories independently without clipping on the same side
  const rollSideRail = () => {
    const r = rand();
    if (r < 0.35) return "rpg" as const;
    if (r < 0.58) return "barrel_rack" as const;
    if (r < 0.82 + Math.max(0, netBias)) return "camo_net" as const;
    return "none" as const;
  };

  const railL = rollSideRail();
  const railR = rollSideRail();

  const showBackNetL = railL === "camo_net";
  const showBackNetR = railR === "camo_net";
  const showRackL = railL === "barrel_rack";
  const showRackR = railR === "barrel_rack";
  const showRpgL = railL === "rpg";
  const showRpgR = railR === "rpg";

  // Angled front-fender RPG-7 mounts (allows multiple RPGs across front fenders & bed rails)
  const showFrontRpgL = rand() < 0.65;
  const showFrontRpgR = rand() < 0.65;

  const showAmmoCrate = rand() < 0.75;
  const showJerryCan = rand() < 0.70;
  const showHeadboardRoll = rand() < 0.50;

  // Cache cloned materials per truck so all panels share one weathered instance per role
  const clonedMats = new Map<string, THREE.Material>();
  const disposableMats: THREE.Material[] = [
    doorTextMat,
    bedTextForeMat,
    bedTextAftMat,
    bedBannerMat,
    tailgateMat,
    emblemMat,
    stencilMat,
    scrimMat,
  ];

  const getWeatheredMaterial = (mat: THREE.Material, meshName: string): THREE.Material => {
    if (!(mat instanceof THREE.MeshStandardMaterial)) return mat;

    const matName = mat.name.toLowerCase();
    const isWheel = meshName.startsWith("LC_Wheel_") || meshName.startsWith("LC_Rear_Spare");
    const isBody = matName.includes("fabric_primary");
    const isTrimOrBumper = matName.includes("metal_dark") || matName.includes("polymer");
    const isGlass = matName.includes("visor") || meshName.startsWith("LC_Headlight_Lens");

    if (!isWheel && !isBody && !isTrimOrBumper && !isGlass) return mat;

    const cacheKey = `${mat.uuid}:${isWheel ? "wheel" : isGlass ? "glass" : "body"}`;
    const existing = clonedMats.get(cacheKey);
    if (existing) return existing;

    const weathered = mat.clone();

    if (isGlass) {
      // Dusty haze on headlights & windshield without losing all specular sheen
      weathered.color.lerp(new THREE.Color("#bfa57e"), dirt.glassHaze);
      weathered.roughness = Math.min(0.85, weathered.roughness + dirt.glassHaze * 1.4);
    } else if (isWheel) {
      attachVehicleWeathering(weathered, {
        wheelMode: true,
        seed,
        dustColor: "#c5ab82",
        mudColorDark: "#6e5a42",
        dustStrength: dirt.wheelDust,
        mudBumpScale: dirt.mudBumpScale * 0.7,
      });
    } else {
      // Preserve the vehicle's baked neutral-luminance military camo texture (`mat.map`)
      // and apply only a gentle per-truck tonal shift so military patterns stay sharp.
      if (isBody) {
        weathered.color.lerp(bodyColor, 0.28);
      }
      const hasCamoMap = Boolean(weathered.map);
      attachVehicleWeathering(weathered, {
        camoStrength: isBody && !hasCamoMap && useCamo ? 0.85 : 0.0,
        camoColorA: camoPalette.colorA,
        camoColorB: camoPalette.colorB,
        camoScale,
        seed,
        dustColor: "#c4aa80",
        mudColorLight: "#d0b588",
        mudColorDark: "#7b6242",
        dustStrength: isBody ? dirt.dustStrength : dirt.dustStrength * 0.85,
        dustMinY: 0.42,
        dustMaxY: 0.88,
        topDustStrength: isBody ? dirt.topDustStrength : dirt.topDustStrength * 0.45,
        splatterStrength: dirt.splatterStrength,
        mudCoat: isBody ? dirt.mudCoat : dirt.mudCoat * 0.75,
        mudBumpScale: dirt.mudBumpScale,
        // Match J79's longer wheelbase automatically if you pass rearAxleY from spec
        frontAxleZ: 1.49,
        rearAxleZ: -1.49,
      });
    }

    clonedMats.set(cacheKey, weathered);
    disposableMats.push(weathered);
    return weathered;
  };

  for (let r = 0; r < roots.length; r += 1) {
    roots[r].traverse((obj: THREE.Object3D) => {
      if (!(obj instanceof THREE.Mesh)) return;
      const name = obj.name;

      if (name.startsWith("Decal_")) {
        obj.castShadow = false;
        obj.receiveShadow = true;

        if (name.startsWith("Decal_DoorEmblem_")) {
          obj.material = emblemMat;
          obj.visible = true;
        } else if (name.startsWith("Decal_DoorText_")) {
          obj.material = doorTextMat;
          obj.visible = true;
        } else if (name.startsWith("Decal_BedBanner_")) {
          const blocked =
            (name.endsWith("_L") && (showBackNetL || showRpgL)) ||
            (name.endsWith("_R") && (showBackNetR || showRpgR));
          obj.material = bedBannerMat;
          obj.visible = useBedBanner && !blocked;
        } else if (name.startsWith("Decal_BedTextFore_")) {
          obj.material = bedTextForeMat;
          obj.visible = !useBedBanner;
        } else if (
          name.startsWith("Decal_BedTextAft_") ||
          name.startsWith("Decal_WagonText_")
        ) {
          obj.material = bedTextAftMat;
          obj.visible = !useBedBanner;
        } else if (name === "Decal_TailgateText") {
          obj.material = tailgateMat;
          obj.visible = rand() < 0.8;
        } else if (name === "Decal_HoodEmblem") {
          obj.material = emblemMat;
          obj.visible = showHoodEmblem;
        } else if (name.startsWith("Decal_Stencil_")) {
          obj.material = stencilMat;
          obj.visible = rand() < pool.stencilChance;
        } else {
          obj.visible = false;
        }
        return;
      }

      if (name.startsWith("Prop_")) {
        if (name === "Prop_Front_GrilleNet") {
          obj.material = scrimMat;
          obj.visible = showFrontGrilleNet;
          return;
        }
        if (name === "Prop_Back_CamoNet_L" || name === "Prop_Back_CamoNet_R") {
          obj.material = scrimMat;
          obj.visible = name.endsWith("_L") ? showBackNetL : showBackNetR;
          return;
        }
        if (name === "Prop_Back_HeadboardRoll") {
          obj.material = scrimMat;
          obj.visible = showHeadboardRoll;
          return;
        }
        if (name.startsWith("Prop_Back_BarrelRack_R")) {
          obj.visible = showRackR;
        } else if (name.startsWith("Prop_Back_BarrelRack_L")) {
          obj.visible = showRackL;
        } else if (name.startsWith("Prop_Back_RPG_L")) {
          obj.visible = showRpgL;
        } else if (name.startsWith("Prop_Back_RPG_R")) {
          obj.visible = showRpgR;
        } else if (name.startsWith("Prop_Front_RPG_L")) {
          obj.visible = showFrontRpgL;
        } else if (name.startsWith("Prop_Front_RPG_R")) {
          obj.visible = showFrontRpgR;
        } else if (name.startsWith("Prop_Back_AmmoCrate_")) {
          obj.visible = showAmmoCrate;
        } else if (name.startsWith("Prop_Back_JerryCan_")) {
          obj.visible = showJerryCan;
        }
        // Metal/cargo props continue below to get weathered with the truck's dirt tier.
      }

      if (isExcludedFromVehicleWeathering(obj)) return;

      if (Array.isArray(obj.material)) {
        obj.material = obj.material.map((mat) => getWeatheredMaterial(mat, name));
      } else {
        obj.material = getWeatheredMaterial(obj.material, name);
      }
    });
  }

  return () => {
    for (let i = 0; i < disposableMats.length; i += 1) {
      disposableMats[i].dispose();
    }
  };
}