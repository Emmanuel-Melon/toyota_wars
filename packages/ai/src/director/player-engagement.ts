// packages/ai/src/director/player-engagement.ts
import {
  DEFAULT_ATTACK_TOKEN_POOL,
  DEFAULT_PLAYER_ENGAGEMENT_CONFIG,
  ENGAGEMENT_SCORING,
} from "./director.config";
import type {
  AttackTokenGrant,
  AttackTokenPoolConfig,
  AttackTokenPoolSnapshot,
  AttackTokenType,
  PlayerEngagementCandidate,
  PlayerEngagementDirectorConfig,
  PlayerEngagementRole,
  ScoredCandidate,
  TokenReturnReason,
  UnitLiveStatus,
} from "./director.types";

export * from "./director.config";
export * from "./director.types";

function angleSeparationScore(
  angleA: number | undefined,
  angleB: number | undefined,
): number {
  if (angleA === undefined || angleB === undefined) return 0;
  let diff = Math.abs(angleA - angleB) % (Math.PI * 2);
  if (diff > Math.PI) diff = Math.PI * 2 - diff;
  // Peaks at 90°-180° offset from Primary so Flank creates a genuine crossfire.
  return Math.sin(diff * 0.5) * 0.65;
}

/**
 * Battlefield-wide attack-token pool for enemies engaging the player.
 *
 * Maintains an explicit, small global pool (default: 1 Primary, 1 Flank/Support,
 * 2 Suppression). Vehicles request tokens before executing player-engagement
 * behaviors, and Primary holders immediately return their token on death,
 * reload (burst pause), weapon disable, or line-of-sight loss so another ready
 * vehicle can claim it right away.
 */
export class PlayerEngagementDirector {
  private readonly tokens = new Map<string, AttackTokenGrant>();
  private readonly assignedIds = new Set<string>();
  private readonly candidateMap = new Map<string, PlayerEngagementCandidate>();
  private readonly unitStatus = new Map<string, UnitLiveStatus>();
  private readonly reclaimBlockedUntil = new Map<string, number>();
  private readonly nextTokens = new Map<string, AttackTokenGrant>();
  private readonly scored: ScoredCandidate[] = [];
  private readonly config: PlayerEngagementDirectorConfig;
  private activeQuota: number | null = null;
  private sequence = 0;

  constructor(config: Partial<PlayerEngagementDirectorConfig> = {}) {
    this.config = {
      ...DEFAULT_PLAYER_ENGAGEMENT_CONFIG,
      ...config,
      pool: {
        ...DEFAULT_ATTACK_TOKEN_POOL,
        ...(config.pool ?? {}),
      },
    };
  }

  public reportUnitStatus(
    unitId: string,
    status: Partial<UnitLiveStatus>,
    nowMs = 0,
  ): void {
    let entry = this.unitStatus.get(unitId);
    if (!entry) {
      entry = {
        reloading: false,
        weaponDisabled: false,
        hasLineOfSight: true,
      };
      this.unitStatus.set(unitId, entry);
    }
    if (status.reloading !== undefined) entry.reloading = status.reloading;
    if (status.weaponDisabled !== undefined) {
      entry.weaponDisabled = status.weaponDisabled;
    }
    if (status.hasLineOfSight !== undefined) {
      entry.hasLineOfSight = status.hasLineOfSight;
    }

    const held = this.tokens.get(unitId);
    if (!held) return;

    if (entry.weaponDisabled) {
      this.returnToken(unitId, "disabled", nowMs);
      return;
    }
    if (held.type === "primary") {
      if (entry.reloading) {
        this.returnToken(unitId, "reloading", nowMs);
      } else if (!entry.hasLineOfSight) {
        this.returnToken(unitId, "lostLos", nowMs);
      }
    }
  }

  /**
   * Immediately returns any attack token held by `unitId` back to the global pool.
   */
  public returnToken(
    unitId: string,
    reason: TokenReturnReason,
    nowMs = 0,
  ): boolean {
    const held = this.tokens.get(unitId);
    if (reason === "dead") {
      this.unitStatus.delete(unitId);
      this.reclaimBlockedUntil.delete(unitId);
    }
    if (!held) return false;

    this.tokens.delete(unitId);
    this.assignedIds.delete(unitId);

    if (
      held.type === "primary" &&
      (reason === "reloading" || reason === "lostLos")
    ) {
      this.reclaimBlockedUntil.set(
        unitId,
        nowMs + this.config.primaryReturnCooldownMs,
      );
    }
    return true;
  }

  /**
   * Explicit per-vehicle token request before executing player-engagement fire.
   *
   * - If the vehicle already holds a valid token, verifies eligibility (immediately
   *   returning Primary if reloading/occluded) and promotes Flank/Suppression to
   *   Primary if the Primary token is currently open.
   * - If the vehicle holds no token, claims the highest-priority open token in
   *   the pool (Primary -> Flank -> Suppression) if within `quota`.
   */
  public requestToken(
    candidate: PlayerEngagementCandidate,
    nowMs: number,
    quota?: number,
  ): AttackTokenGrant | null {
    const live = this.unitStatus.get(candidate.id);
    const isReloading = Boolean(candidate.isReloading || live?.reloading);
    const weaponDisabled = Boolean(
      candidate.weaponDisabled || live?.weaponDisabled,
    );

    if (candidate.health <= 0) {
      this.returnToken(candidate.id, "dead", nowMs);
      return null;
    }
    if (weaponDisabled) {
      this.returnToken(candidate.id, "disabled", nowMs);
      return null;
    }

    const pool = this.config.pool;
    const totalPoolCap = pool.primary + pool.flank + pool.suppression;
    const effectiveQuota = quota ?? this.activeQuota ?? totalPoolCap;
    const maxAllowed = Math.min(
      totalPoolCap,
      Math.max(0, Math.floor(effectiveQuota)),
    );
    if (maxAllowed === 0) {
      this.returnToken(candidate.id, "disengaged", nowMs);
      return null;
    }

    const existing = this.tokens.get(candidate.id);
    const cooldownUntil = this.reclaimBlockedUntil.get(candidate.id) ?? 0;
    const canTakePrimary =
      candidate.hasLineOfSight && !isReloading && nowMs >= cooldownUntil;

    if (existing) {
      if (existing.type === "primary") {
        if (isReloading) {
          this.returnToken(candidate.id, "reloading", nowMs);
          return null;
        }
        if (!candidate.hasLineOfSight) {
          this.returnToken(candidate.id, "lostLos", nowMs);
          return null;
        }
        existing.lastSeenAt = nowMs;
        return existing;
      }

      if (candidate.hasLineOfSight) {
        existing.lastSeenAt = nowMs;
      }
      // Immediately promote an existing ready Flank/Suppression holder if Primary opened up.
      if (canTakePrimary && this.countHeld("primary") < pool.primary) {
        const promoted = this.grantToken(candidate.id, "primary", nowMs);
        return promoted;
      }
      return existing;
    }

    if (!candidate.hasLineOfSight) return null;
    if (this.tokens.size >= maxAllowed) return null;

    if (canTakePrimary && this.countHeld("primary") < pool.primary) {
      return this.grantToken(candidate.id, "primary", nowMs);
    }
    if (this.countHeld("flank") < pool.flank) {
      return this.grantToken(candidate.id, "flank", nowMs);
    }
    if (this.countHeld("suppression") < pool.suppression) {
      return this.grantToken(candidate.id, "suppression", nowMs);
    }

    return null;
  }

  /**
   * Frame-level pool reconciliation across all battlefield candidates.
   *
   * 1. Immediately returns Primary tokens on death, reload, weapon disable, or LOS loss.
   * 2. Fills open tokens in priority order: Primary -> Flank -> Suppression,
   *    bounded by `quota` and pool capacities.
   */
  public evaluate(
    candidates: readonly PlayerEngagementCandidate[],
    quota: number,
    nowMs: number,
  ): ReadonlySet<string> {
    const pool = this.config.pool;
    const totalPoolCap = pool.primary + pool.flank + pool.suppression;
    const cap = Math.min(totalPoolCap, Math.max(0, Math.floor(quota)));
    this.activeQuota = cap;
    if (cap === 0 || candidates.length === 0) {
      this.tokens.clear();
      this.assignedIds.clear();
      return this.assignedIds;
    }

    this.candidateMap.clear();
    for (let i = 0; i < candidates.length; i += 1) {
      const c = candidates[i];
      if (c.health <= 0) continue;
      this.candidateMap.set(c.id, c);
      const existing = this.tokens.get(c.id);
      if (existing && c.hasLineOfSight) {
        existing.lastSeenAt = nowMs;
      }
    }

    // Immediate returns for invalid/dead/reloading/occluded token holders.
    for (const [id, grant] of this.tokens) {
      const candidate = this.candidateMap.get(id);
      if (!candidate) {
        this.returnToken(id, "dead", nowMs);
        continue;
      }
      const live = this.unitStatus.get(id);
      const isReloading = Boolean(candidate.isReloading || live?.reloading);
      const weaponDisabled = Boolean(
        candidate.weaponDisabled || live?.weaponDisabled,
      );

      if (weaponDisabled) {
        this.returnToken(id, "disabled", nowMs);
        continue;
      }

      if (grant.type === "primary") {
        // Primary Attacker returns its token immediately on reload or LOS loss.
        if (isReloading) {
          this.returnToken(id, "reloading", nowMs);
        } else if (!candidate.hasLineOfSight) {
          this.returnToken(id, "lostLos", nowMs);
        }
        continue;
      }

      const grace =
        grant.type === "flank"
          ? this.config.flankLosGraceMs
          : this.config.suppressionLosGraceMs;
      if (nowMs - grant.lastSeenAt > grace) {
        this.returnToken(id, "lostLos", nowMs);
      }
    }

    // Allocate per-role capacities bounded by global quota.
    let remaining = cap;
    const primaryCap = Math.min(pool.primary, remaining);
    remaining -= primaryCap;
    const flankCap = Math.min(pool.flank, remaining);
    remaining -= flankCap;
    const suppressionCap = Math.min(pool.suppression, remaining);

    this.nextTokens.clear();

    // 1. Primary Attack Token(s): must have LOS, active weapon, and not be reloading.
    let primaryAngle: number | undefined;
    if (primaryCap > 0) {
      const pickedPrimary = this.selectForRole(
        candidates,
        "primary",
        primaryCap,
        nowMs,
        undefined,
        false,
      );
      // Fallback: if all eligible candidates are on brief return cooldown (e.g., sole enemy
      // finished reloading), allow them to claim Primary rather than leaving Primary empty.
      const remainingPrimary = primaryCap - pickedPrimary;
      if (remainingPrimary > 0) {
        this.selectForRole(
          candidates,
          "primary",
          remainingPrimary,
          nowMs,
          undefined,
          true,
        );
      }
      for (const grant of this.nextTokens.values()) {
        if (grant.type === "primary") {
          primaryAngle = this.candidateMap.get(grant.unitId)?.angleFromPlayer;
          break;
        }
      }
    }

    // 2. Flanking / Support Token(s): prefers angular separation from the Primary holder.
    if (flankCap > 0) {
      this.selectForRole(
        candidates,
        "flank",
        flankCap,
        nowMs,
        primaryAngle,
        true,
      );
    }

    // 3. Suppression Token(s): remaining LOS-capable vehicles for high-visibility suppression.
    if (suppressionCap > 0) {
      this.selectForRole(
        candidates,
        "suppression",
        suppressionCap,
        nowMs,
        primaryAngle,
        true,
      );
    }

    this.tokens.clear();
    this.assignedIds.clear();
    for (const [id, grant] of this.nextTokens) {
      this.tokens.set(id, grant);
      this.assignedIds.add(id);
    }

    return this.assignedIds;
  }

  private selectForRole(
    candidates: readonly PlayerEngagementCandidate[],
    role: AttackTokenType,
    count: number,
    nowMs: number,
    primaryAngle: number | undefined,
    allowCooldownFallback: boolean,
  ): number {
    this.scored.length = 0;
    const refDist = Math.max(1, this.config.referenceDistance);

    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      if (candidate.health <= 0) continue;
      if (this.nextTokens.has(candidate.id)) continue;

      const live = this.unitStatus.get(candidate.id);
      const isReloading = Boolean(candidate.isReloading || live?.reloading);
      const weaponDisabled = Boolean(
        candidate.weaponDisabled || live?.weaponDisabled,
      );
      if (weaponDisabled) continue;

      const existing = this.tokens.get(candidate.id);

      if (role === "primary") {
        if (!candidate.hasLineOfSight || isReloading) continue;
        const cooldownUntil = this.reclaimBlockedUntil.get(candidate.id) ?? 0;
        if (!allowCooldownFallback && nowMs < cooldownUntil) continue;
      } else {
        // Non-primary roles require LOS unless already holding a slot within grace.
        if (!candidate.hasLineOfSight && !existing) continue;
      }

      const proximityScore = Math.max(0, 1 - candidate.distance / refDist);
      const aggroScore = Math.min(2, candidate.aggro * this.config.aggroWeight);
      const losBonus = candidate.hasLineOfSight ? 0.45 : 0;
      const healthBonus = candidate.health * 0.15;

      let holdBonus = 0;
      if (existing && existing.type === role) {
        holdBonus =
          nowMs - existing.grantedAt < this.config.minHoldMs
            ? this.config.stickinessBonus * 2
            : this.config.stickinessBonus;
      } else if (existing && role === "primary") {
        // Slight continuity bonus when promoting an existing Flank/Suppression holder.
        holdBonus = this.config.stickinessBonus * 0.4;
      }

      let roleBonus = 0;
      if (role === "flank") {
        roleBonus = angleSeparationScore(
          candidate.angleFromPlayer,
          primaryAngle,
        );
      } else if (role === "suppression") {
        // Prefer mid-range vehicles (70-200 m) for sustained suppressing lanes.
        const idealDist = 135;
        roleBonus = Math.max(
          0,
          0.35 - Math.abs(candidate.distance - idealDist) / 260,
        );
      }

      this.scored.push({
        candidate,
        score:
          proximityScore +
          aggroScore +
          losBonus +
          healthBonus +
          holdBonus +
          roleBonus,
      });
    }

    this.scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.candidate.distance - b.candidate.distance ||
        a.candidate.id.localeCompare(b.candidate.id),
    );

    const limit = Math.min(count, this.scored.length);
    for (let i = 0; i < limit; i += 1) {
      const { candidate } = this.scored[i];
      const existing = this.tokens.get(candidate.id);
      if (existing && existing.type === role) {
        if (candidate.hasLineOfSight) existing.lastSeenAt = nowMs;
        this.nextTokens.set(candidate.id, existing);
      } else {
        this.sequence += 1;
        this.nextTokens.set(candidate.id, {
          unitId: candidate.id,
          type: role,
          grantedAt: nowMs,
          lastSeenAt: nowMs,
          sequence: this.sequence,
        });
      }
    }

    return limit;
  }

  private countHeld(type: AttackTokenType): number {
    let count = 0;
    for (const grant of this.tokens.values()) {
      if (grant.type === type) count += 1;
    }
    return count;
  }

  private grantToken(
    unitId: string,
    type: AttackTokenType,
    nowMs: number,
  ): AttackTokenGrant {
    this.sequence += 1;
    const grant: AttackTokenGrant = {
      unitId,
      type,
      grantedAt: nowMs,
      lastSeenAt: nowMs,
      sequence: this.sequence,
    };
    this.tokens.set(unitId, grant);
    this.assignedIds.add(unitId);
    return grant;
  }

  public getAssignedIds(): ReadonlySet<string> {
    return this.assignedIds;
  }

  public getToken(unitId: string): AttackTokenGrant | null {
    return this.tokens.get(unitId) ?? null;
  }

  public getRole(unitId: string): PlayerEngagementRole | null {
    return this.tokens.get(unitId)?.type ?? null;
  }

  public getPoolState(): AttackTokenPoolSnapshot {
    const held: AttackTokenPoolConfig = {
      primary: 0,
      flank: 0,
      suppression: 0,
    };
    let primaryHolderId: string | null = null;
    for (const grant of this.tokens.values()) {
      held[grant.type] += 1;
      if (grant.type === "primary" && primaryHolderId === null) {
        primaryHolderId = grant.unitId;
      }
    }
    const capacity = this.config.pool;
    return {
      capacity: { ...capacity },
      held,
      available: {
        primary: Math.max(0, capacity.primary - held.primary),
        flank: Math.max(0, capacity.flank - held.flank),
        suppression: Math.max(0, capacity.suppression - held.suppression),
      },
      primaryHolderId,
    };
  }

  public clear(): void {
    this.tokens.clear();
    this.assignedIds.clear();
    this.candidateMap.clear();
    this.unitStatus.clear();
    this.reclaimBlockedUntil.clear();
    this.nextTokens.clear();
    this.scored.length = 0;
    this.activeQuota = null;
  }
}
