import type { MemberAssignment } from "@toyota/ai";
import type { SquadOrderContext } from "./squad.types";

export function applyAllySplitAssignments(
  orders: Map<string, SquadOrderContext>,
  assignments: MemberAssignment[],
): void {
  const byId = new Map(assignments.map((a) => [a.memberId, a]));
  for (const [id, order] of orders) {
    const a = byId.get(id);
    if (!a) continue;
    if (a.intent === "flank" || a.intent === "advance") {
      order.assignedRole = "flank";
      order.tactical = {
        role: "flank",
        flankPoint: a.anchor ? { x: a.anchor.x, y: a.anchor.y } : undefined,
      };
      order.useOrbitTactic = true;
    }
  }
}
