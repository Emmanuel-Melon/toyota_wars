import { describe, expect, it } from "vitest";
import { WaveDirector } from "../wave-director";

const fixedRng = () => 0.4;

describe("WaveDirector", () => {
  it("drip-feeds squads during BUILD_UP and deducts threat budget on commit", () => {
    const director = new WaveDirector({
      startDelaySeconds: 0,
      minSpawnIntervalSec: 0,
      waves: [
        {
          waveNumber: 1,
          totalThreatBudget: 12,
          maxActiveEnemies: 6,
          minActiveFloor: 2,
          breatherSeconds: 10,
        },
      ],
    });

    const order1 = director.update(
      {
        activeEnemies: 0,
        nearbyEnemies: 0,
        pendingSpawnUnits: 0,
        playerHullFraction: 1,
        allyCount: 2,
        rng: fixedRng,
      },
      0.5,
    );
    expect(order1).not.toBeNull();
    expect(order1!.priority).toBe("floor");
    director.commitSpawn(order1!.template.cost);
    expect(director.getSnapshot().remainingBudget).toBe(
      12 - order1!.template.cost,
    );

    const order2 = director.update(
      {
        activeEnemies: 3,
        nearbyEnemies: 0,
        pendingSpawnUnits: 0,
        playerHullFraction: 1,
        allyCount: 2,
        rng: fixedRng,
      },
      0.5,
    );
    expect(order2).not.toBeNull();
    director.commitSpawn(order2!.template.cost);

    const orderAtCap = director.update(
      {
        activeEnemies: 6,
        nearbyEnemies: 1,
        pendingSpawnUnits: 0,
        playerHullFraction: 1,
        allyCount: 2,
        rng: fixedRng,
      },
      0.5,
    );
    expect(orderAtCap).toBeNull();
    expect(director.getState()).toBe("PEAK");
  });

  it("cycles BUILD_UP -> PEAK -> RELAX -> BUILD_UP on high intensity", () => {
    const director = new WaveDirector({
      startDelaySeconds: 0,
      peakIntensityThreshold: 80,
      peakHoldSeconds: 6,
      breatherSeconds: 10,
    });

    director.recordPlayerDamage(60);
    expect(director.getSnapshot().intensity).toBeGreaterThanOrEqual(80);

    director.update(
      {
        activeEnemies: 3,
        nearbyEnemies: 2,
        pendingSpawnUnits: 0,
        playerHullFraction: 0.4,
        allyCount: 2,
        rng: fixedRng,
      },
      0.1,
    );
    expect(director.getState()).toBe("PEAK");

    director.update(
      {
        activeEnemies: 3,
        nearbyEnemies: 1,
        pendingSpawnUnits: 0,
        playerHullFraction: 0.4,
        allyCount: 2,
        rng: fixedRng,
      },
      6.5,
    );
    expect(director.getState()).toBe("RELAX");

    director.update(
      {
        activeEnemies: 1,
        nearbyEnemies: 0,
        pendingSpawnUnits: 0,
        playerHullFraction: 0.4,
        allyCount: 2,
        rng: fixedRng,
      },
      10.5,
    );
    expect(director.getState()).toBe("BUILD_UP");
  });

  it("grants an immediate RELAX breather when player hull drops below 35%", () => {
    const director = new WaveDirector({
      startDelaySeconds: 0,
      lowHullRelaxThreshold: 0.35,
      breatherSeconds: 12,
    });

    const order = director.update(
      {
        activeEnemies: 2,
        nearbyEnemies: 1,
        pendingSpawnUnits: 0,
        playerHullFraction: 0.28,
        allyCount: 1,
        rng: fixedRng,
      },
      0.1,
    );

    expect(order).toBeNull();
    expect(director.getState()).toBe("RELAX");
    expect(director.getSnapshot().stateTimer).toBe(12);
  });

  it("refunds recycled enemy threat cost and clears waves into escalated budgets", () => {
    const director = new WaveDirector({
      startDelaySeconds: 0,
      continuousWaves: true,
      waveClearDelaySec: 2,
      waves: [
        {
          waveNumber: 1,
          totalThreatBudget: 6,
          maxActiveEnemies: 6,
          minActiveFloor: 2,
          breatherSeconds: 10,
        },
        {
          waveNumber: 2,
          totalThreatBudget: 18,
          maxActiveEnemies: 7,
          minActiveFloor: 2,
          breatherSeconds: 10,
        },
      ],
    });

    director.commitSpawn(6);
    expect(director.getSnapshot().remainingBudget).toBe(0);

    director.refundThreatCost(2);
    expect(director.getSnapshot().remainingBudget).toBe(2);
    expect(director.getSnapshot().recycledCount).toBe(1);

    director.commitSpawn(2);
    director.update(
      {
        activeEnemies: 0,
        nearbyEnemies: 0,
        pendingSpawnUnits: 0,
        playerHullFraction: 1,
        allyCount: 2,
        rng: fixedRng,
      },
      0.1,
    );
    expect(director.getState()).toBe("WAVE_CLEAR");
    expect(director.getSnapshot().wavesCleared).toBe(1);

    director.update(
      {
        activeEnemies: 0,
        nearbyEnemies: 0,
        pendingSpawnUnits: 0,
        playerHullFraction: 1,
        allyCount: 2,
        rng: fixedRng,
      },
      2.5,
    );
    expect(director.getState()).toBe("BUILD_UP");
    expect(director.getSnapshot().waveNumber).toBe(2);
    expect(director.getSnapshot().totalThreatBudget).toBe(18);
  });
});
