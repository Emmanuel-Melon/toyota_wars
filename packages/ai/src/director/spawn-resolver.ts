// packages/ai/src/director/spawn-resolver.ts

export type SpawnCandidateSource = "node" | "radial";

export type SpawnCandidateDebugStatus =
  | "valid"
  | "chosen"
  | "rejected-bounds"
  | "rejected-distance"
  | "rejected-los"
  | "rejected-slope"
  | "rejected-clearance";

export type SpawnCollider = {
  x: number;
  z: number;
  radius: number;
  shape?: "circle" | "box";
  halfWidth?: number;
  halfDepth?: number;
  yaw?: number;
};

export type SpawnPoint2D = {
  x: number;
  z: number;
};

export type SpawnPoint3D = {
  x: number;
  y: number;
  z: number;
};

export type SpawnResolverConfig = {
  /** Minimum spawn distance from player (meters). */
  minDist: number;
  /** Maximum spawn distance from player (meters). */
  maxDist: number;
  /** Dynamic radial candidates sampled around the annulus. */
  radialSamples: number;
  /** Extra buffer cone added to camera half-FOV (radians, default 20 deg). */
  fovBufferRad: number;
  /** Vehicle roof height for occlusion raycasts (meters). */
  vehicleHeight: number;
  /** Extra vertical clearance above vehicle roof for occlusion raycasts (meters). */
  losClearanceY: number;
  /** Maximum traversable terrain slope angle in degrees. */
  maxSlopeDeg: number;
  /** Minimum horizontal clearance around spawn point against colliders (meters). */
  clearanceRadius: number;
  /** Keep spawns inside arena bound by this margin (meters). */
  boundMargin: number;
  /** Seconds ahead to project player velocity for intercept scoring. */
  velocityLeadSec: number;
  /** Score bonus for in-front candidates occluded by terrain/cover (ridge ambushes). */
  ambushBonus: number;
  /** Score bonus for curated road/lane nodes over open radial points. */
  curatedNodeBonus: number;
  /** Interior steps sampled along the terrain height occlusion ray. */
  terrainRaySteps: number;
  /** Retry backoff delay after a failed resolve (seconds). */
  retryBackoffSec: number;
  /** Consecutive failures before expanding maxDist and dropping velocity-lead preference. */
  fallbackFailureThreshold: number;
  /** Multiplier applied to maxDist during fallback mode. */
  fallbackMaxDistScale: number;
  /** Distance beyond which fog masks spawns in flat open fallback mode (meters). */
  fogCutoffDist: number;
  /** Reference cruise speed used to compute rolling-entry initialSpeed (m/s). */
  defaultCruiseSpeed: number;
};

export const DEFAULT_SPAWN_RESOLVER_CONFIG: SpawnResolverConfig = {
  minDist: 120,
  maxDist: 280,
  radialSamples: 20,
  fovBufferRad: (20 * Math.PI) / 180,
  vehicleHeight: 2.2,
  losClearanceY: 1.5,
  maxSlopeDeg: 25,
  clearanceRadius: 6,
  boundMargin: 18,
  velocityLeadSec: 5,
  ambushBonus: 0.35,
  curatedNodeBonus: 0.15,
  terrainRaySteps: 12,
  retryBackoffSec: 0.5,
  fallbackFailureThreshold: 3,
  fallbackMaxDistScale: 1.3,
  fogCutoffDist: 360,
  defaultCruiseSpeed: 18,
};

export type SpawnResolverQuery = {
  playerPos: Readonly<SpawnPoint3D>;
  playerVel: Readonly<SpawnPoint2D>;
  cameraPos: Readonly<SpawnPoint3D>;
  cameraForward: Readonly<SpawnPoint3D>;
  /** Horizontal half-FOV in radians (e.g. derived from vertical FOV and aspect). */
  halfFovRad: number;
  bound: number;
  getHeight: (x: number, z: number) => number;
  /** Optional obstacle/structure occlusion callback from cameraPos to target point. */
  isOccluded?: (
    fromX: number,
    fromY: number,
    fromZ: number,
    toX: number,
    toY: number,
    toZ: number,
  ) => boolean;
  colliders: readonly SpawnCollider[];
  /** Optional curated spawn nodes (e.g. road network samples or map entry lanes). */
  curatedNodes?: readonly SpawnPoint2D[];
  /** Optional override for rolling-entry cruise speed (m/s). */
  cruiseSpeed?: number;
  rng?: () => number;
};

export type ResolvedSpawn = {
  x: number;
  y: number;
  z: number;
  heading: number;
  initialSpeed: number;
  isAmbush: boolean;
  source: SpawnCandidateSource;
  score: number;
  usedFallback: boolean;
};

export type SpawnCandidateDebug = {
  x: number;
  z: number;
  status: SpawnCandidateDebugStatus;
  score: number;
  isAmbush: boolean;
  source: SpawnCandidateSource;
};

export type SpawnResolverDebugSnapshot = {
  playerX: number;
  playerZ: number;
  minDist: number;
  maxDist: number;
  cameraX: number;
  cameraZ: number;
  cameraForwardX: number;
  cameraForwardZ: number;
  halfFovWithBufferRad: number;
  consecutiveFailures: number;
  fallbackActive: boolean;
  candidates: SpawnCandidateDebug[];
  chosen: ResolvedSpawn | null;
};

function defaultRng(): number {
  return Math.random();
}

function isTerrainOccluded(
  fromX: number,
  fromY: number,
  fromZ: number,
  toX: number,
  toY: number,
  toZ: number,
  getHeight: (x: number, z: number) => number,
  steps: number,
): boolean {
  const count = Math.max(2, steps);
  for (let i = 1; i < count; i += 1) {
    const t = i / count;
    const sx = fromX + (toX - fromX) * t;
    const sy = fromY + (toY - fromY) * t;
    const sz = fromZ + (toZ - fromZ) * t;
    if (getHeight(sx, sz) > sy) {
      return true;
    }
  }
  return false;
}

function isSlopeAcceptable(
  x: number,
  z: number,
  getHeight: (x: number, z: number) => number,
  minNormalY: number,
): boolean {
  const eps = 1.5;
  const hL = getHeight(x - eps, z);
  const hR = getHeight(x + eps, z);
  const hD = getHeight(x, z - eps);
  const hU = getHeight(x, z + eps);
  const nx = hL - hR;
  const ny = 2 * eps;
  const nz = hD - hU;
  const len = Math.hypot(nx, ny, nz) || 1;
  return ny / len >= minNormalY;
}

function overlapsCollider(
  x: number,
  z: number,
  clearanceRadius: number,
  collider: SpawnCollider,
): boolean {
  if (
    collider.shape === "box" &&
    collider.halfWidth !== undefined &&
    collider.halfDepth !== undefined
  ) {
    const dx = x - collider.x;
    const dz = z - collider.z;
    const yaw = collider.yaw ?? 0;
    const cos = Math.cos(-yaw);
    const sin = Math.sin(-yaw);
    const localX = dx * cos - dz * sin;
    const localZ = dx * sin + dz * cos;
    const clampedX = Math.max(
      -collider.halfWidth,
      Math.min(collider.halfWidth, localX),
    );
    const clampedZ = Math.max(
      -collider.halfDepth,
      Math.min(collider.halfDepth, localZ),
    );
    const diffX = localX - clampedX;
    const diffZ = localZ - clampedZ;
    return diffX * diffX + diffZ * diffZ < clearanceRadius * clearanceRadius;
  }

  const dx = x - collider.x;
  const dz = z - collider.z;
  const minDist = clearanceRadius + collider.radius;
  return dx * dx + dz * dz < minDist * minDist;
}

function hasClearance(
  x: number,
  z: number,
  clearanceRadius: number,
  colliders: readonly SpawnCollider[],
): boolean {
  for (let i = 0; i < colliders.length; i += 1) {
    if (overlapsCollider(x, z, clearanceRadius, colliders[i])) return false;
  }
  return true;
}

/**
 * Out-of-LOS Spawn Resolver.
 *
 * Evaluates curated lane nodes and dynamic radial annulus candidates through a
 * strict cheapest-first 5-stage pipeline (Distance/Bounds -> Frustum Cone ->
 * Terrain/Obstacle Occlusion -> Slope/Clearance -> Velocity-Lead Scoring),
 * with retry backoff and behind-FOV/fog fallback so spawns never pop in or stall.
 */
export class SpawnResolver {
  private readonly config: SpawnResolverConfig;
  private readonly minNormalY: number;
  private consecutiveFailures = 0;
  private retryCooldownSec = 0;
  private lastSnapshot: SpawnResolverDebugSnapshot | null = null;

  constructor(config: Partial<SpawnResolverConfig> = {}) {
    this.config = { ...DEFAULT_SPAWN_RESOLVER_CONFIG, ...config };
    this.minNormalY = Math.cos((this.config.maxSlopeDeg * Math.PI) / 180);
  }

  public tick(dt: number): void {
    if (this.retryCooldownSec > 0) {
      this.retryCooldownSec = Math.max(0, this.retryCooldownSec - Math.max(0, dt));
    }
  }

  public isReady(): boolean {
    return this.retryCooldownSec <= 0;
  }

  public getConsecutiveFailures(): number {
    return this.consecutiveFailures;
  }

  public getLastSnapshot(): SpawnResolverDebugSnapshot | null {
    return this.lastSnapshot;
  }

  public reset(): void {
    this.consecutiveFailures = 0;
    this.retryCooldownSec = 0;
    this.lastSnapshot = null;
  }

  /**
   * Re-validates a previously chosen anchor point (e.g. before spawning Vehicle 2
   * or Vehicle 3 in a staggered convoy). Returns false if the player turned to
   * look directly at the point unobstructed or another vehicle/wreck now blocks it.
   */
  public validatePoint(
    point: Readonly<SpawnPoint2D>,
    query: SpawnResolverQuery,
  ): boolean {
    const cfg = this.config;
    const limit = Math.max(10, query.bound - cfg.boundMargin);
    if (Math.abs(point.x) > limit || Math.abs(point.z) > limit) return false;

    const dxP = point.x - query.playerPos.x;
    const dzP = point.z - query.playerPos.z;
    const dist = Math.hypot(dxP, dzP);
    const maxDist = cfg.maxDist * cfg.fallbackMaxDistScale;
    if (dist < cfg.minDist * 0.75 || dist > maxDist) return false;

    const camFwdLen = Math.hypot(query.cameraForward.x, query.cameraForward.z) || 1;
    const camFwdX = query.cameraForward.x / camFwdLen;
    const camFwdZ = query.cameraForward.z / camFwdLen;
    const cosCone = Math.cos(query.halfFovRad + cfg.fovBufferRad);

    const dxC = point.x - query.cameraPos.x;
    const dzC = point.z - query.cameraPos.z;
    const distC = Math.hypot(dxC, dzC) || 1;
    const dot = (dxC * camFwdX + dzC * camFwdZ) / distC;
    const inFront = dot > cosCone;

    const groundY = query.getHeight(point.x, point.z);
    if (inFront && distC < cfg.fogCutoffDist) {
      const targetY = groundY + cfg.vehicleHeight + cfg.losClearanceY;
      const occluded =
        isTerrainOccluded(
          query.cameraPos.x,
          query.cameraPos.y,
          query.cameraPos.z,
          point.x,
          targetY,
          point.z,
          query.getHeight,
          cfg.terrainRaySteps,
        ) ||
        Boolean(
          query.isOccluded?.(
            query.cameraPos.x,
            query.cameraPos.y,
            query.cameraPos.z,
            point.x,
            targetY,
            point.z,
          ),
        );
      if (!occluded) return false;
    }

    if (!isSlopeAcceptable(point.x, point.z, query.getHeight, this.minNormalY)) {
      return false;
    }

    return hasClearance(point.x, point.z, cfg.clearanceRadius, query.colliders);
  }

  /**
   * Resolves the highest-scoring out-of-LOS spawn point for a squad anchor.
   * Respects retry backoff (`isReady()`) unless `force = true`.
   */
  public resolve(
    query: SpawnResolverQuery,
    options: { force?: boolean; recordDebug?: boolean } = {},
  ): ResolvedSpawn | null {
    if (!options.force && this.retryCooldownSec > 0) return null;

    const cfg = this.config;
    const useFallback =
      this.consecutiveFailures >= cfg.fallbackFailureThreshold;

    const result = this.runPipeline(
      query,
      cfg.minDist,
      useFallback ? cfg.maxDist * cfg.fallbackMaxDistScale : cfg.maxDist,
      useFallback,
      Boolean(options.recordDebug),
    );

    if (result) {
      this.consecutiveFailures = 0;
      this.retryCooldownSec = 0;
      return result;
    }

    this.consecutiveFailures += 1;
    this.retryCooldownSec = cfg.retryBackoffSec;

    // If we just crossed the failure threshold, try an immediate fallback pass
    // rather than stalling another full cycle.
    if (!useFallback && this.consecutiveFailures >= cfg.fallbackFailureThreshold) {
      const fallbackResult = this.runPipeline(
        query,
        cfg.minDist,
        cfg.maxDist * cfg.fallbackMaxDistScale,
        true,
        Boolean(options.recordDebug),
      );
      if (fallbackResult) {
        this.consecutiveFailures = 0;
        this.retryCooldownSec = 0;
        return fallbackResult;
      }
    }

    return null;
  }

  private runPipeline(
    query: SpawnResolverQuery,
    minDist: number,
    maxDist: number,
    fallbackMode: boolean,
    recordDebug: boolean,
  ): ResolvedSpawn | null {
    const cfg = this.config;
    const rng = query.rng ?? defaultRng;
    const limit = Math.max(10, query.bound - cfg.boundMargin);

    const camFwdLen =
      Math.hypot(query.cameraForward.x, query.cameraForward.z) || 1;
    const camFwdX = query.cameraForward.x / camFwdLen;
    const camFwdZ = query.cameraForward.z / camFwdLen;
    const halfFovWithBuffer = query.halfFovRad + cfg.fovBufferRad;
    const cosCone = Math.cos(halfFovWithBuffer);

    const leadX = query.playerPos.x + query.playerVel.x * cfg.velocityLeadSec;
    const leadZ = query.playerPos.z + query.playerVel.z * cfg.velocityLeadSec;
    const playerSpeed = Math.hypot(query.playerVel.x, query.playerVel.z);
    const velDirX = playerSpeed > 1.5 ? query.playerVel.x / playerSpeed : 0;
    const velDirZ = playerSpeed > 1.5 ? query.playerVel.z / playerSpeed : 0;

    // Build candidate list: curated nodes within generous range + dynamic radial annulus
    const rawCandidates: Array<{ x: number; z: number; source: SpawnCandidateSource }> = [];

    if (query.curatedNodes && query.curatedNodes.length > 0) {
      const maxSq = maxDist * maxDist;
      const minSq = minDist * minDist;
      for (let i = 0; i < query.curatedNodes.length; i += 1) {
        const node = query.curatedNodes[i];
        const dx = node.x - query.playerPos.x;
        const dz = node.z - query.playerPos.z;
        const d2 = dx * dx + dz * dz;
        if (d2 >= minSq && d2 <= maxSq) {
          rawCandidates.push({ x: node.x, z: node.z, source: "node" });
        }
      }
    }

    const radialCount = Math.max(8, cfg.radialSamples);
    const baseAngleOffset = rng() * Math.PI * 2;
    for (let i = 0; i < radialCount; i += 1) {
      const angle =
        baseAngleOffset +
        (i / radialCount) * Math.PI * 2 +
        (rng() - 0.5) * (Math.PI / radialCount);
      // Spread across inner, mid, and outer bands of the annulus
      const bandT = ((i % 3) + rng()) / 3;
      const radius = minDist + (maxDist - minDist) * bandT;
      rawCandidates.push({
        x: query.playerPos.x + Math.cos(angle) * radius,
        z: query.playerPos.z + Math.sin(angle) * radius,
        source: "radial",
      });
    }

    const debugList: SpawnCandidateDebug[] = recordDebug ? [] : [];
    let best: ResolvedSpawn | null = null;
    let bestDebugIdx = -1;
    const idealDist = (minDist + maxDist) * 0.5;
    const distSpan = Math.max(1, maxDist - minDist);

    for (let i = 0; i < rawCandidates.length; i += 1) {
      const c = rawCandidates[i];

      // Stage 1: Distance annulus + arena bounds
      if (Math.abs(c.x) > limit || Math.abs(c.z) > limit) {
        if (recordDebug) {
          debugList.push({
            x: c.x,
            z: c.z,
            status: "rejected-bounds",
            score: 0,
            isAmbush: false,
            source: c.source,
          });
        }
        continue;
      }

      const dxP = c.x - query.playerPos.x;
      const dzP = c.z - query.playerPos.z;
      const distP = Math.hypot(dxP, dzP);
      if (distP < minDist || distP > maxDist) {
        if (recordDebug) {
          debugList.push({
            x: c.x,
            z: c.z,
            status: "rejected-distance",
            score: 0,
            isAmbush: false,
            source: c.source,
          });
        }
        continue;
      }

      // Stage 2: Frustum + buffer cone
      const dxC = c.x - query.cameraPos.x;
      const dzC = c.z - query.cameraPos.z;
      const distC = Math.hypot(dxC, dzC) || 1;
      const camDot = (dxC * camFwdX + dzC * camFwdZ) / distC;
      const inFront = camDot > cosCone;

      // Stage 3: Occlusion raycast (in-front only)
      const groundY = query.getHeight(c.x, c.z);
      let isAmbush = false;
      if (inFront) {
        const beyondFog = fallbackMode && distC >= cfg.fogCutoffDist;
        if (!beyondFog) {
          const targetY = groundY + cfg.vehicleHeight + cfg.losClearanceY;
          const occluded =
            isTerrainOccluded(
              query.cameraPos.x,
              query.cameraPos.y,
              query.cameraPos.z,
              c.x,
              targetY,
              c.z,
              query.getHeight,
              cfg.terrainRaySteps,
            ) ||
            Boolean(
              query.isOccluded?.(
                query.cameraPos.x,
                query.cameraPos.y,
                query.cameraPos.z,
                c.x,
                targetY,
                c.z,
              ),
            );
          if (!occluded) {
            if (recordDebug) {
              debugList.push({
                x: c.x,
                z: c.z,
                status: "rejected-los",
                score: 0,
                isAmbush: false,
                source: c.source,
              });
            }
            continue;
          }
          isAmbush = true;
        }
      }

      // Stage 4: Slope & collider clearance
      if (!isSlopeAcceptable(c.x, c.z, query.getHeight, this.minNormalY)) {
        if (recordDebug) {
          debugList.push({
            x: c.x,
            z: c.z,
            status: "rejected-slope",
            score: 0,
            isAmbush,
            source: c.source,
          });
        }
        continue;
      }

      if (!hasClearance(c.x, c.z, cfg.clearanceRadius, query.colliders)) {
        if (recordDebug) {
          debugList.push({
            x: c.x,
            z: c.z,
            status: "rejected-clearance",
            score: 0,
            isAmbush,
            source: c.source,
          });
        }
        continue;
      }

      // Stage 5: Velocity-lead intercept scoring
      let score = 0.5;
      // Prefer mid-annulus distance (not right on minDist edge nor too distant)
      score += Math.max(0, 0.35 - (Math.abs(distP - idealDist) / distSpan) * 0.35);

      if (!fallbackMode && playerSpeed > 1.5) {
        const toCandX = dxP / (distP || 1);
        const toCandZ = dzP / (distP || 1);
        // Alignment with player's travel direction: ahead/flanking intercepts score highest
        const travelAlign = toCandX * velDirX + toCandZ * velDirZ; // -1..1
        const leadDist = Math.hypot(c.x - leadX, c.z - leadZ);
        const leadProx = Math.max(0, 1 - leadDist / (maxDist * 1.15));
        score += (travelAlign * 0.5 + 0.5) * 0.55 + leadProx * 0.45;
      } else if (fallbackMode && !inFront) {
        // In fallback mode prefer cleanly behind the camera
        score += 0.4;
      }

      if (isAmbush) score += cfg.ambushBonus;
      if (c.source === "node") score += cfg.curatedNodeBonus;

      if (recordDebug) {
        debugList.push({
          x: c.x,
          z: c.z,
          status: "valid",
          score,
          isAmbush,
          source: c.source,
        });
      }

      if (!best || score > best.score) {
        const cruise = query.cruiseSpeed ?? cfg.defaultCruiseSpeed;
        const approachHeading = Math.atan2(leadX - c.x, leadZ - c.z);
        best = {
          x: c.x,
          y: groundY,
          z: c.z,
          heading: approachHeading,
          initialSpeed: cruise * (0.55 + rng() * 0.15),
          isAmbush,
          source: c.source,
          score,
          usedFallback: fallbackMode,
        };
        if (recordDebug) bestDebugIdx = debugList.length - 1;
      }
    }

    if (recordDebug) {
      if (bestDebugIdx >= 0) {
        debugList[bestDebugIdx].status = "chosen";
      }
      this.lastSnapshot = {
        playerX: query.playerPos.x,
        playerZ: query.playerPos.z,
        minDist,
        maxDist,
        cameraX: query.cameraPos.x,
        cameraZ: query.cameraPos.z,
        cameraForwardX: camFwdX,
        cameraForwardZ: camFwdZ,
        halfFovWithBufferRad: halfFovWithBuffer,
        consecutiveFailures: this.consecutiveFailures,
        fallbackActive: fallbackMode,
        candidates: debugList,
        chosen: best,
      };
    }

    return best;
  }
}
