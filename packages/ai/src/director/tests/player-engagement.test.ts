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

describe("PlayerEngagementDirector (Attack Token Pool)", () => {
  it("enforces the global pool of 1 primary, 1 flank, and 2 suppression tokens", () => {
    const director = new PlayerEngagementDirector();
    const assigned = director.evaluate(
      [
        candidate("s1-a", { distance: 180 }),
        candidate("s1-b", { distance: 90 }),
        candidate("s2-a", { distance: 140 }),
        candidate("s2-b", { distance: 60 }),
        candidate("s3-a", { distance: 200 }),
        candidate("s3-b", { distance: 155 }),
      ],
      4,
      1000,
    );

    expect(assigned.size).toBe(4);
    const pool = director.getPoolState();
    expect(pool.held).toEqual({ primary: 1, flank: 1, suppression: 2 });
    expect(pool.available).toEqual({ primary: 0, flank: 0, suppression: 0 });
    expect(director.getRole("s2-b")).toBe("primary");
    expect(director.getRole("s1-b")).toBe("flank");
    expect(director.getRole("s2-a")).toBe("suppression");
    expect(director.getRole("s3-b")).toBe("suppression");
    expect(director.getRole("s1-a")).toBeNull();
    expect(director.getRole("s3-a")).toBeNull();
  });

  it("assigns the flank token to a vehicle at a wider angle from the primary attacker", () => {
    const director = new PlayerEngagementDirector();
    director.evaluate(
      [
        candidate("front-primary", { distance: 70, angleFromPlayer: 0 }),
        candidate("front-stacked", { distance: 95, angleFromPlayer: 0.05 }),
        candidate("side-flanker", {
          distance: 115,
          angleFromPlayer: Math.PI * 0.65,
        }),
      ],
      2,
      1000,
    );

    expect(director.getRole("front-primary")).toBe("primary");
    expect(director.getRole("side-flanker")).toBe("flank");
    expect(director.getRole("front-stacked")).toBeNull();
  });

  it("prioritizes an enemy the player recently damaged for the primary token", () => {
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
    expect(director.getRole("close")).toBe("flank");
    expect(director.getRole("mid")).toBeNull();
  });

  it("immediately returns the Primary token when the holder loses LOS and hands it to another vehicle", () => {
    const director = new PlayerEngagementDirector();
    director.evaluate(
      [
        candidate("a", { distance: 70 }),
        candidate("b", { distance: 100 }),
        candidate("c", { distance: 130 }),
      ],
      2,
      1000,
    );
    expect(director.getRole("a")).toBe("primary");
    expect(director.getRole("b")).toBe("flank");

    // Next frame (only 16ms later): "a" loses LOS -> Primary transfers immediately to "b"
    director.evaluate(
      [
        candidate("a", { distance: 70, hasLineOfSight: false }),
        candidate("b", { distance: 100 }),
        candidate("c", { distance: 130 }),
      ],
      2,
      1016,
    );
    expect(director.getRole("a")).not.toBe("primary");
    expect(director.getRole("b")).toBe("primary");
    expect(director.getRole("c")).toBe("flank");
  });

  it("immediately hands off the Primary token when the holder enters reload or dies", () => {
    const director = new PlayerEngagementDirector();
    director.evaluate(
      [
        candidate("a", { distance: 80 }),
        candidate("b", { distance: 110 }),
      ],
      2,
      1000,
    );
    expect(director.getRole("a")).toBe("primary");

    // Primary enters reload -> immediately returns token
    expect(director.returnToken("a", "reloading", 1100)).toBe(true);
    expect(director.getRole("a")).toBeNull();
    expect(director.getPoolState().available.primary).toBe(1);

    // Another vehicle immediately claims the open Primary token via requestToken
    const grant = director.requestToken(candidate("b", { distance: 110 }), 1116, 2);
    expect(grant?.type).toBe("primary");
    expect(director.getRole("b")).toBe("primary");

    // Holder dies -> immediately returned and pool reopens
    director.returnToken("b", "dead", 1200);
    expect(director.getPoolState().available.primary).toBe(1);
    expect(director.getRole("b")).toBeNull();
  });

  it("requires explicit requestToken eligibility and enforces quota cap", () => {
    const director = new PlayerEngagementDirector();
    const g1 = director.requestToken(candidate("e1", { distance: 90 }), 1000, 2);
    const g2 = director.requestToken(candidate("e2", { distance: 100 }), 1000, 2);
    const g3 = director.requestToken(candidate("e3", { distance: 110 }), 1000, 2);

    expect(g1?.type).toBe("primary");
    expect(g2?.type).toBe("flank");
    expect(g3).toBeNull();

    // Candidate without LOS cannot claim a fresh token
    director.clear();
    expect(
      director.requestToken(
        candidate("blind", { hasLineOfSight: false }),
        1000,
        2,
      ),
    ).toBeNull();

    // Respects the active quota set by evaluate() when quota is omitted in requestToken()
    director.evaluate(
      [candidate("e1", { distance: 80 }), candidate("e2", { distance: 90 })],
      2,
      2000,
    );
    expect(
      director.requestToken(candidate("e3", { distance: 70 }), 2016),
    ).toBeNull();
  });

  it("clears all tokens and state on reset", () => {
    const director = new PlayerEngagementDirector();
    director.evaluate([candidate("a")], 2, 1000);
    expect(director.getAssignedIds().size).toBe(1);
    director.clear();
    expect(director.getAssignedIds().size).toBe(0);
    expect(director.getRole("a")).toBeNull();
    expect(director.getPoolState().held).toEqual({
      primary: 0,
      flank: 0,
      suppression: 0,
    });
  });
});
