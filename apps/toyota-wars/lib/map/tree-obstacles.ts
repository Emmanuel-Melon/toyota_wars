import { Environment } from "@toyota/models";
import * as THREE from "three";
import type { ArenaObstacle } from "./arena";
import type { RoadNetwork } from "./map.network";
import type { TerrainSampler } from "./map.terrain";

const DEFAULT_BLOCKER_RADIUS = 3;

/**
 * Generates trunk colliders for every tree TreeField can render inside
 * `bound`. placeTrees is deterministic per grid cell, so these positions
 * always match the scattered visuals. Accept rules mirror TreeField's
 * accept() via TREE_FIELD_CLEARANCE.
 */
export function createTreeObstacles(
  bound: number,
  roadWidth: number,
  roads: RoadNetwork,
  terrain: TerrainSampler,
  blockers: readonly ArenaObstacle[],
): ArenaObstacle[] {
  const { cellSize, density, seed } = Environment.TREE_DEFAULTS;
  const clearance = Environment.TREE_FIELD_CLEARANCE;
  const cellRadius = Math.ceil(bound / cellSize) + 1;
  const roadClearance =
    roadWidth / 2 + clearance.roadEdgeMargin + clearance.roadCanopyMargin;
  const eps = clearance.normalEpsilon;

  const accept = (x: number, z: number, trunkRadius: number): boolean => {
    const limit = bound - clearance.boundMargin - trunkRadius;
    if (Math.abs(x) > limit || Math.abs(z) > limit) return false;
    if (roads.distanceToRoad(x, z) < roadClearance) return false;

    for (const blocker of blockers) {
      const radius =
        typeof blocker.radius === "number"
          ? blocker.radius
          : DEFAULT_BLOCKER_RADIUS;
      const pad = radius + clearance.blockerPad;
      const dx = x - blocker.position.x;
      const dz = z - blocker.position.z;
      if (dx * dx + dz * dz < pad * pad) return false;
    }

    const nx = terrain.getHeight(x - eps, z) - terrain.getHeight(x + eps, z);
    const nz = terrain.getHeight(x, z - eps) - terrain.getHeight(x, z + eps);
    const ny = 2 * eps;
    const length = Math.hypot(nx, ny, nz);
    return length > 0 && ny / length >= clearance.minGroundNormalY;
  };

  const placements = Environment.placeTrees({
    centerX: 0,
    centerZ: 0,
    cellSize,
    cellRadius,
    density,
    seed,
    accept,
  });

  return placements.map((placement, index) => ({
    id: `tree-${index}`,
    position: new THREE.Vector3(
      placement.x,
      terrain.getHeight(placement.x, placement.z),
      placement.z,
    ),
    radius: placement.radius,
    foliage: true,
  }));
}
