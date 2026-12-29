// apps/toyota-wars/lib/squad/squad.targets.ts
import type { Vector3 } from "three";
import {
  COMBAT_CONFIG,
  selectSquadTarget,
  type HealthMap,
  type PotentialTarget,
  type TargetAllocationMap,
} from "@toyota/combat";

export type TargetAllocationOptions = {
  priorityTargetId?: string;
  priorityMemberIds?: ReadonlySet<string>;
  excludedTargetIdForNonPriority?: string;
};

function findTargetById(
  targets: PotentialTarget[],
  id: string,
): PotentialTarget | undefined {
  for (let i = 0; i < targets.length; i += 1) {
    if (targets[i].id === id) return targets[i];
  }
  return undefined;
}

function isTargetClaimed(
  allocations: TargetAllocationMap,
  targetId: string,
): boolean {
  for (const memberId in allocations) {
    if (allocations[memberId] === targetId) return true;
  }
  return false;
}

/**
 * Sticky squad target allocator. Each member keeps its current target until
 * that target dies, then picks the best available target with an
 * overcrowding penalty so squads spread fire instead of focusing one unit.
 */
export function createTargetAllocator() {
  let allocations: TargetAllocationMap = {};
  let previous: TargetAllocationMap = {};
  const candidateTargets: PotentialTarget[] = [];

  return (
    members: { id: string; position: Vector3 }[],
    targets: PotentialTarget[],
    healthMap: HealthMap,
    options: TargetAllocationOptions = {},
  ): Record<string, string | undefined> => {
    const swap = previous;
    previous = allocations;
    allocations = swap;
    for (const key in allocations) {
      delete allocations[key];
    }

    for (let i = 0; i < members.length; i += 1) {
      const member = members[i];
      const isPriorityMember =
        options.priorityTargetId !== undefined &&
        options.priorityMemberIds?.has(member.id) === true;
      const priorityTarget =
        isPriorityMember && options.priorityTargetId !== undefined
          ? findTargetById(targets, options.priorityTargetId)
          : undefined;
      if (
        priorityTarget &&
        (healthMap[priorityTarget.id] ?? COMBAT_CONFIG.MAX_HEALTH) > 0
      ) {
        allocations[member.id] = priorityTarget.id;
        continue;
      }

      const previousId = previous[member.id];
      const previousTarget = previousId
        ? findTargetById(targets, previousId)
        : undefined;
      const previousExcluded =
        !isPriorityMember &&
        previousTarget?.id === options.excludedTargetIdForNonPriority;
      const previousAlive =
        previousTarget !== undefined &&
        !previousExcluded &&
        (healthMap[previousTarget.id] ?? COMBAT_CONFIG.MAX_HEALTH) > 0;

      // Stay locked on the current target until it is destroyed.
      if (
        previousTarget &&
        previousAlive &&
        !isTargetClaimed(allocations, previousTarget.id)
      ) {
        allocations[member.id] = previousTarget.id;
        continue;
      }

      let targetPool = targets;
      if (!isPriorityMember && options.excludedTargetIdForNonPriority) {
        candidateTargets.length = 0;
        for (let j = 0; j < targets.length; j += 1) {
          if (targets[j].id !== options.excludedTargetIdForNonPriority) {
            candidateTargets.push(targets[j]);
          }
        }
        // Engage allies when available; only fall back to suppressive player fire if no allies remain.
        if (candidateTargets.length > 0) {
          targetPool = candidateTargets;
        }
      }
      const best = selectSquadTarget(
        member.id,
        member.position,
        targetPool,
        healthMap,
        allocations,
      );
      if (best) {
        allocations[member.id] = best.id;
      }
    }

    return allocations;
  };
}
