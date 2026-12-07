import { MESO_CONFIG } from "../meso.config";
import type { FireteamMember, MemberAssignment } from "../meso.types";
import { computeFlankAnchor } from "./anchors";
import { dist, enemyCentroid, supportCentroid } from "./geometry";

export type AllocateSplitParams = {
  members: FireteamMember[];
  enemies: ReadonlyArray<{ x: number; y: number }>;
  referencePoint: { x: number; y: number };
  now: number;
  previousAssignments?: ReadonlyArray<MemberAssignment>;
};

function median(arr: number[]): number {
  if (arr.length === 0) return 80;
  const s = [...arr].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

export function allocateSplitAssignments(
  params: AllocateSplitParams,
): MemberAssignment[] {
  const { members, enemies, referencePoint, now, previousAssignments } = params;
  const ec = enemyCentroid(enemies);
  if (!ec || members.length === 0) return [];

  const prevById = new Map<string, MemberAssignment>();
  for (const a of previousAssignments ?? []) prevById.set(a.memberId, a);

  const eligible = members.filter((m) => {
    if (m.health <= MESO_CONFIG.splitCriticalHealth) return false;
    if (m.isRetreating) return false;
    if (m.canManeuver === false) return false;
    return true;
  });
  if (eligible.length === 0) return [];

  const sc = supportCentroid(
    members.map((m) => ({ position: m.position })),
  );
  const dPlayerEnemy = dist(referencePoint, ec);
  const dSupportEnemy = sc ? dist(sc, ec) : dPlayerEnemy + 999;
  const ranges = eligible
    .map((m) => m.fireRange ?? 80)
    .filter((r) => Number.isFinite(r) && r > 0);
  const medRange = median(ranges.length ? ranges : [80]);
  const gapThreshold = Math.min(
    MESO_CONFIG.splitGapMaxMeters,
    Math.max(
      MESO_CONFIG.splitGapMinMeters,
      medRange * MESO_CONFIG.splitGapRangeFactor,
    ),
  );
  const gapTrigger =
    dPlayerEnemy + gapThreshold <= dSupportEnemy ||
    (enemies.length > 0 && dPlayerEnemy < dSupportEnemy - 5);

  if (!gapTrigger) {
    return [];
  }

  const maxFlankers = Math.max(
    1,
    Math.floor(eligible.length * MESO_CONFIG.splitMaxManeuverFraction),
  );
  const anchorNorm = Math.max(1, gapThreshold * 2);

  const scored = eligible.map((m) => {
    const anchor = computeFlankAnchor({
      referencePoint,
      enemyCentroid: ec,
      memberId: m.id,
      gapThreshold,
    });
    const proximity = 1 - Math.min(1, dist(m.position, anchor) / anchorNorm);
    const aptitude = m.maneuverAptitude ?? 0.5;
    const prev = prevById.get(m.id);
    const incumbentBonus =
      prev?.intent === "flank" ? MESO_CONFIG.splitHysteresisMargin : 0;
    const score =
      0.5 * proximity + 0.3 * m.health + 0.2 * aptitude + incumbentBonus;
    return { m, score, anchor };
  });

  scored.sort((a, b) => b.score - a.score || a.m.id.localeCompare(b.m.id));

  const committed: typeof scored = [];
  const remaining: typeof scored = [];
  for (const s of scored) {
    const prev = prevById.get(s.m.id);
    if (
      prev?.intent === "flank" &&
      now - (prev.assignedAt ?? now) < MESO_CONFIG.splitMinCommitmentMs
    ) {
      committed.push(s);
    } else {
      remaining.push(s);
    }
  }

  const assignments: MemberAssignment[] = [];
  for (const s of [...committed, ...remaining]) {
    if (assignments.length >= maxFlankers) break;
    const prev = prevById.get(s.m.id);
    const incumbent =
      prev?.intent === "flank" &&
      now - (prev.assignedAt ?? now) < MESO_CONFIG.splitMinCommitmentMs;
    assignments.push({
      memberId: s.m.id,
      intent: "flank",
      anchor: incumbent ? (prev?.anchor ?? s.anchor) : s.anchor,
      assignedAt: incumbent ? (prev?.assignedAt ?? now) : now,
      minCommitmentMs: MESO_CONFIG.splitMinCommitmentMs,
    });
  }

  return assignments;
}
