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

/**
 * Sticky squad target allocator. Each member keeps its current target until
 * that target dies, then picks the best available target with an
 * overcrowding penalty so squads spread fire instead of focusing one unit.
 */
export function createTargetAllocator() {
  let allocations: TargetAllocationMap = {};

  return (
    members: { id: string; position: Vector3 }[],
    targets: PotentialTarget[],
    healthMap: HealthMap,
    options: TargetAllocationOptions = {},
  ): Record<string, string | undefined> => {
    const previous = allocations;
    allocations = {};

    for (const member of members) {
      const isPriorityMember =
        options.priorityTargetId !== undefined &&
        options.priorityMemberIds?.has(member.id) === true;
      const priorityTarget = isPriorityMember
        ? targets.find((target) => target.id === options.priorityTargetId)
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
        ? targets.find((target) => target.id === previousId)
        : undefined;
      const previousExcluded =
        !isPriorityMember &&
        previousTarget?.id === options.excludedTargetIdForNonPriority;
      const previousAlive =
        previousTarget !== undefined &&
        !previousExcluded &&
        (healthMap[previousTarget.id] ?? COMBAT_CONFIG.MAX_HEALTH) > 0;
      const alreadyClaimed = Object.values(allocations).includes(
        previousTarget?.id ?? "",
      );

      // Stay locked on the current target until it is destroyed.
      if (previousTarget && previousAlive && !alreadyClaimed) {
        allocations[member.id] = previousTarget.id;
        continue;
      }

      const candidateTargets =
        !isPriorityMember && options.excludedTargetIdForNonPriority
          ? targets.filter(
              (target) => target.id !== options.excludedTargetIdForNonPriority,
            )
          : targets;
      const best = selectSquadTarget(
        member.id,
        member.position,
        candidateTargets,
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
