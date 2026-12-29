// packages/ai/src/director/player-engagement.ts

export type PlayerEngagementRole = "primary" | "secondary" | "suppressor";

export type PlayerEngagementCandidate = {
  id: string;
  distance: number;
  aggro: number;
  health: number;
  hasLineOfSight: boolean;
};

export type PlayerEngagementDirectorConfig = {
  /** Minimum ms an existing slot holder retains priority while valid. */
  minHoldMs: number;
  /** Grace ms a slot holder keeps its token after temporarily losing LOS. */
  losGraceMs: number;
  /** Extra score bonus for existing holders to avoid frame-to-frame thrashing. */
  stickinessBonus: number;
  /** Aggro score weight relative to proximity. */
  aggroWeight: number;
  /** Distance normalization reference (meters). */
  referenceDistance: number;
};

export const DEFAULT_PLAYER_ENGAGEMENT_CONFIG: PlayerEngagementDirectorConfig =
  {
    minHoldMs: 3000,
    losGraceMs: 2500,
    stickinessBonus: 0.35,
    aggroWeight: 0.02,
    referenceDistance: 280,
  };

type SlotRecord = {
  role: PlayerEngagementRole;
  assignedAt: number;
  lastSeenAt: number;
};

type ScoredCandidate = {
  candidate: PlayerEngagementCandidate;
  score: number;
};

function roleForRank(rank: number): PlayerEngagementRole {
  if (rank === 0) return "primary";
  if (rank === 1) return "secondary";
  return "suppressor";
}

/**
 * Battlefield-wide attack-token director for enemies targeting the player.
 *
 * Enforces a single global cap across all enemy squads (typically 2–3 vehicles)
 * and assigns tiered accuracy roles (`primary` > `secondary` > `suppressor`)
 * while holding slots stably so enemy aggro does not flicker every frame.
 */
export class PlayerEngagementDirector {
  private readonly slots = new Map<string, SlotRecord>();
  private readonly assignedIds = new Set<string>();
  private readonly candidateIds = new Set<string>();
  private readonly scored: ScoredCandidate[] = [];
  private readonly config: PlayerEngagementDirectorConfig;

  constructor(config: Partial<PlayerEngagementDirectorConfig> = {}) {
    this.config = { ...DEFAULT_PLAYER_ENGAGEMENT_CONFIG, ...config };
  }

  public evaluate(
    candidates: readonly PlayerEngagementCandidate[],
    quota: number,
    nowMs: number,
  ): ReadonlySet<string> {
    const cap = Math.max(0, Math.floor(quota));
    if (cap === 0 || candidates.length === 0) {
      this.slots.clear();
      this.assignedIds.clear();
      return this.assignedIds;
    }

    this.candidateIds.clear();
    for (let i = 0; i < candidates.length; i += 1) {
      const c = candidates[i];
      this.candidateIds.add(c.id);
      const existing = this.slots.get(c.id);
      if (existing && c.hasLineOfSight) {
        existing.lastSeenAt = nowMs;
      }
    }

    // Evict holders that died, moved out of candidate eligibility, or lost LOS past grace.
    for (const [id, slot] of this.slots) {
      if (
        !this.candidateIds.has(id) ||
        nowMs - slot.lastSeenAt > this.config.losGraceMs
      ) {
        this.slots.delete(id);
      }
    }

    // Score all eligible candidates.
    this.scored.length = 0;
    const refDist = Math.max(1, this.config.referenceDistance);
    for (let i = 0; i < candidates.length; i += 1) {
      const candidate = candidates[i];
      const existing = this.slots.get(candidate.id);
      // Candidates without LOS can only remain if they already hold a slot inside grace.
      if (!candidate.hasLineOfSight && !existing) continue;

      const proximityScore = Math.max(0, 1 - candidate.distance / refDist);
      const aggroScore = Math.min(2, candidate.aggro * this.config.aggroWeight);
      const losBonus = candidate.hasLineOfSight ? 0.45 : 0;
      const healthBonus = candidate.health * 0.15;
      const holdBonus = existing
        ? nowMs - existing.assignedAt < this.config.minHoldMs
          ? this.config.stickinessBonus * 2
          : this.config.stickinessBonus
        : 0;

      this.scored.push({
        candidate,
        score:
          proximityScore + aggroScore + losBonus + healthBonus + holdBonus,
      });
    }

    this.scored.sort(
      (a, b) =>
        b.score - a.score ||
        a.candidate.distance - b.candidate.distance ||
        a.candidate.id.localeCompare(b.candidate.id),
    );

    const limit = Math.min(cap, this.scored.length);
    this.assignedIds.clear();
    for (let rank = 0; rank < limit; rank += 1) {
      const { candidate } = this.scored[rank];
      const role = roleForRank(rank);
      const existing = this.slots.get(candidate.id);
      if (existing) {
        existing.role = role;
        if (candidate.hasLineOfSight) existing.lastSeenAt = nowMs;
      } else {
        this.slots.set(candidate.id, {
          role,
          assignedAt: nowMs,
          lastSeenAt: nowMs,
        });
      }
      this.assignedIds.add(candidate.id);
    }

    // Remove any previously held slots that fell below the cap.
    for (const id of this.slots.keys()) {
      if (!this.assignedIds.has(id)) {
        this.slots.delete(id);
      }
    }

    return this.assignedIds;
  }

  public getAssignedIds(): ReadonlySet<string> {
    return this.assignedIds;
  }

  public getRole(unitId: string): PlayerEngagementRole | null {
    return this.slots.get(unitId)?.role ?? null;
  }

  public clear(): void {
    this.slots.clear();
    this.assignedIds.clear();
    this.candidateIds.clear();
    this.scored.length = 0;
  }
}
