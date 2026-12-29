import { describe, expect, it } from "vitest";
import {
  PlayerEngagementDirector,
  type PlayerEngagementCandidate,
} from "./player-engagement";

function candidate(
  id: string,
  overrides: Partial<PlayerEngagementCandidate> = {},
): PlayerEngagementCandidate {
  return {
    id,
    distance: 120,
    aggro: 0,
    health: 1,
    hasLineOfSight: true,
    ...overrides,
  };
}

describe("PlayerEngagementDirector", () => {
  it("caps global attackers to quota and assigns tiered roles", () => {
    const director = new PlayerEngagementDirector();
    const assigned = director.evaluate(
      [
        candidate("s1-a", { distance: 180 }),
        candidate("s1-b", { distance: 90 }),
        candidate("s2-a", { distance: 140 }),
        candidate("s2-b", { distance: 60 }),
        candidate("s3-a", { distance: 200 }),
      ],
      3,
      1000,
    );

    expect(assigned.size).toBe(3);
    expect(director.getRole("s2-b")).toBe("primary");
    expect(director.getRole("s1-b")).toBe("secondary");
    expect(director.getRole("s2-a")).toBe("suppressor");
    expect(director.getRole("s1-a")).toBeNull();
    expect(director.getRole("s3-a")).toBeNull();
  });

  it("prioritizes an enemy the player recently damaged", () => {
    const director = new PlayerEngagementDirector();
    director.evaluate(
      [
        candidate("close", { distance: 80, aggro: 0 }),
        candidate("mid", { distance: 140, aggro: 0 }),
        candidate("aggroed", { distance: 220, aggro: 80 }),
      ],
      2,
      1000,
    );

    expect(director.getRole("aggroed")).toBe("primary");
    expect(director.getRole("close")).toBe("secondary");
    expect(director.getRole("mid")).toBeNull();
  });

  it("holds slots briefly when LOS is broken, then evicts past grace", () => {
    const director = new PlayerEngagementDirector({
      minHoldMs: 3000,
      losGraceMs: 2000,
    });

    director.evaluate(
      [
        candidate("a", { distance: 90 }),
        candidate("b", { distance: 110 }),
        candidate("c", { distance: 130 }),
      ],
      2,
      1000,
    );
    expect(director.getAssignedIds().has("a")).toBe(true);

    // Still inside 2000ms LOS grace window
    director.evaluate(
      [
        candidate("a", { distance: 90, hasLineOfSight: false }),
        candidate("b", { distance: 110 }),
        candidate("c", { distance: 130 }),
      ],
      2,
      2000,
    );
    expect(director.getAssignedIds().has("a")).toBe(true);

    // Past LOS grace window: evicted and replaced by "c"
    director.evaluate(
      [
        candidate("a", { distance: 90, hasLineOfSight: false }),
        candidate("b", { distance: 110 }),
        candidate("c", { distance: 130 }),
      ],
      2,
      3500,
    );
    expect(director.getAssignedIds().has("a")).toBe(false);
    expect(director.getAssignedIds().has("c")).toBe(true);
  });

  it("clears all slots on reset", () => {
    const director = new PlayerEngagementDirector();
    director.evaluate([candidate("a")], 2, 1000);
    expect(director.getAssignedIds().size).toBe(1);
    director.clear();
    expect(director.getAssignedIds().size).toBe(0);
    expect(director.getRole("a")).toBeNull();
  });
});
