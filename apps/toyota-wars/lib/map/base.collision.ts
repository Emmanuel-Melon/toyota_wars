// apps/toyota-wars/lib/map/base.collision.ts
import * as THREE from "three";
import type { ArenaObstacle } from "./arena";
import type { TerrainSampler } from "./map.terrain";
import type { ArenaStructure } from "./structures";

type BaseBoxPart = {
  id: string;
  x: number;
  z: number;
  width: number;
  depth: number;
  height: number;
};

/**
 * Generates hollow, drivable perimeter walls (with an open front gate on +Z)
 * plus corner watchtowers and interior buildings matching `models/learning/src/models/bases/presets.py`
 * (Three.js `z = -y_blender`). Leaves the interior courtyard and front gate lane clear.
 */
function perimeterParts(
  width: number,
  depth: number,
  gateWidth: number,
  wallThickness: number,
  wallHeight: number,
  towers: readonly ("FL" | "FR" | "RL" | "RR")[],
): BaseBoxPart[] {
  const hw = width / 2;
  const hd = depth / 2;
  const gateHalf = gateWidth / 2;
  const frontSideLen = Math.max(0.5, hw - gateHalf);
  const frontSideCenter = gateHalf + frontSideLen / 2;

  const parts: BaseBoxPart[] = [
    // Front wall split by open gate (+Z)
    {
      id: "wall-front-left",
      x: -frontSideCenter,
      z: hd,
      width: frontSideLen,
      depth: wallThickness,
      height: wallHeight,
    },
    {
      id: "wall-front-right",
      x: frontSideCenter,
      z: hd,
      width: frontSideLen,
      depth: wallThickness,
      height: wallHeight,
    },
    // Rear wall (-Z)
    {
      id: "wall-rear",
      x: 0,
      z: -hd,
      width,
      depth: wallThickness,
      height: wallHeight,
    },
    // Side walls (-X / +X)
    {
      id: "wall-left",
      x: -hw,
      z: 0,
      width: wallThickness,
      depth,
      height: wallHeight,
    },
    {
      id: "wall-right",
      x: hw,
      z: 0,
      width: wallThickness,
      depth,
      height: wallHeight,
    },
  ];

  // Blender FL/FR are at -Y (= Three.js +Z front); RL/RR are at +Y (= Three.js -Z rear)
  const towerMap: Record<"FL" | "FR" | "RL" | "RR", [number, number]> = {
    FL: [-hw + 2.4, hd - 2.4],
    FR: [hw - 2.4, hd - 2.4],
    RL: [-hw + 2.4, -hd + 2.4],
    RR: [hw - 2.4, -hd + 2.4],
  };

  for (const tag of towers) {
    const [tx, tz] = towerMap[tag];
    parts.push({
      id: `tower-${tag.toLowerCase()}`,
      x: tx,
      z: tz,
      width: 3.8,
      depth: 3.8,
      height: 8,
    });
  }

  return parts;
}

function baseParts(structure: ArenaStructure): BaseBoxPart[] {
  switch (structure.preset) {
    case "fob":
      return [
        ...perimeterParts(56, 48, 16, 0.7, 2.2, ["FL", "FR", "RL", "RR"]),
        // Building_Command (14 x 9) at Blender (0, +16) -> Three.js (0, -16)
        { id: "command", x: 0, z: -16, width: 14, depth: 9, height: 5 },
        // Building_Barracks (6 x 16) at Blender (-20.5, +3) -> (-20.5, -3)
        { id: "barracks", x: -20.5, z: -3, width: 6, depth: 16, height: 3.5 },
        // Building_Small (10 x 12) at Blender (+19, +5) -> (+19, -5)
        { id: "small", x: 19, z: -5, width: 10, depth: 12, height: 5 },
        // Motor_Pool open-front shelter at Blender (+20, -11, yaw=-90°):
        // collide only with its rear windbreak wall so vehicles can park underneath
        { id: "motor-pool-back", x: 23.25, z: 11, width: 0.5, depth: 10, height: 2.0 },
        // Fuel_Depot (6 x 5) at Blender (-20, -13.5) -> (-20, +13.5)
        { id: "fuel-depot", x: -20, z: 13.5, width: 6.8, depth: 5.8, height: 2.0 },
        // Mortar_Pit (5.5 m dia) at Blender (-16.5, +17.5) -> (-16.5, -17.5)
        { id: "mortar-pit", x: -16.5, z: -17.5, width: 5.4, depth: 5.4, height: 1.4 },
        // Front sandbag defenses flanking the 16 m gate (Blender y = -21.5 -> z = +21.5)
        { id: "sandbag-l", x: -11, z: 21.5, width: 3, depth: 0.9, height: 0.9 },
        { id: "sandbag-r", x: 11, z: 21.5, width: 3, depth: 0.9, height: 0.9 },
      ];

    case "outpost":
      return [
        ...perimeterParts(24, 24, 6, 0.9, 0.9, ["FL", "RR"]),
        { id: "small", x: 0, z: -4, width: 12, depth: 10, height: 5 },
      ];

    case "hq":
      return [
        ...perimeterParts(56, 50, 16, 0.7, 2.2, ["FL", "FR", "RL", "RR"]),
        { id: "command", x: 0, z: -16, width: 14, depth: 9, height: 5 },
        { id: "barracks-l", x: -20, z: -3, width: 6, depth: 16, height: 3.5 },
        { id: "barracks-r", x: 20, z: -3, width: 6, depth: 16, height: 3.5 },
        { id: "motor-pool-back", x: 22.25, z: 12, width: 0.5, depth: 10, height: 2.0 },
        { id: "fuel-depot", x: -19.5, z: 13, width: 6.8, depth: 5.8, height: 2.0 },
        { id: "mortar-pit-l", x: -16, z: -17.5, width: 5.4, depth: 5.4, height: 1.4 },
        { id: "mortar-pit-r", x: 16, z: -17.5, width: 5.4, depth: 5.4, height: 1.4 },
      ];

    case "checkpoint":
      return [
        { id: "tower-l", x: -11.5, z: 4, width: 4, depth: 4, height: 8 },
        { id: "tower-r", x: 11.5, z: 4, width: 4, depth: 4, height: 8 },
        { id: "barracks", x: 0, z: -11, width: 16, depth: 6, height: 3.5 },
        { id: "sandbag-l", x: -9, z: -4, width: 0.9, depth: 3, height: 0.9 },
        { id: "sandbag-r", x: 9, z: -4, width: 0.9, depth: 3, height: 0.9 },
      ];

    default: {
      // Generic `base-layout.ts` compound
      const { width, depth } = structure;
      const commandZ = -depth / 2 + 9;
      return [
        ...perimeterParts(width, depth, 24, 0.7, 2.2, ["FL", "FR", "RL", "RR"]),
        { id: "command", x: 0, z: commandZ, width: 14, depth: 9, height: 5 },
        {
          id: "barracks-left",
          x: -width * 0.3,
          z: -depth * 0.2,
          width: 16,
          depth: 6,
          height: 3.5,
        },
        {
          id: "barracks-right",
          x: width * 0.3,
          z: -depth * 0.2,
          width: 16,
          depth: 6,
          height: 3.5,
        },
      ];
    }
  }
}

export function createBaseObstacles(
  structure: ArenaStructure,
  terrain: TerrainSampler,
): ArenaObstacle[] {
  const cos = Math.cos(structure.yaw);
  const sin = Math.sin(structure.yaw);

  return baseParts(structure).map((part) => {
    const x = structure.position.x + part.x * cos + part.z * sin;
    const z = structure.position.z - part.x * sin + part.z * cos;
    const halfWidth = part.width / 2;
    const halfDepth = part.depth / 2;

    return {
      id: `${structure.id}-${part.id}`,
      position: new THREE.Vector3(x, terrain.getHeight(x, z), z),
      radius: Math.hypot(halfWidth, halfDepth),
      shape: "box",
      halfWidth,
      halfDepth,
      yaw: structure.yaw,
      height: part.height,
      destructible: false,
    };
  });
}
