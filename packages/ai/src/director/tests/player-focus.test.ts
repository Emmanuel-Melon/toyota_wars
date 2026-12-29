import { describe, expect, it } from "vitest";

import {
  computePlayerFocusQuota,
  type PlayerFocusConfig,
} from "./player-focus";

const config: PlayerFocusConfig = {
  fraction: 0.4,
  minTargets: 2,
  maxTargets: 3,
  minAllyAvailability: 0.5,
  maxAllyAvailability: 1.5,
  minEnemyPressure: 0.5,
  maxEnemyPressure: 1.5,
};

describe("computePlayerFocusQuota", () => {
  it("keeps typical encounters in the two-to-three range", () => {
    expect(
      computePlayerFocusQuota({
        enemyVehicles: 3,
        allyVehicles: 2,
        allyStrength: 2,
        enemyStrength: 2,
        config,
      }),
    ).toBe(2);

    expect(
      computePlayerFocusQuota({
        enemyVehicles: 7,
        allyVehicles: 3,
        allyStrength: 3,
        enemyStrength: 3,
        config,
      }),
    ).toBe(2);
  });

  it("raises focus when enemies have local pressure", () => {
    expect(
      computePlayerFocusQuota({
        enemyVehicles: 5,
        allyVehicles: 8,
        allyStrength: 2,
        enemyStrength: 4,
        config,
      }),
    ).toBe(3);
  });

  it("never exceeds the number of living enemies", () => {
    expect(
      computePlayerFocusQuota({
        enemyVehicles: 1,
        allyVehicles: 3,
        allyStrength: 3,
        enemyStrength: 3,
        config,
      }),
    ).toBe(1);
  });

  it("returns zero when there are no enemies", () => {
    expect(
      computePlayerFocusQuota({
        enemyVehicles: 0,
        allyVehicles: 3,
        allyStrength: 3,
        enemyStrength: 3,
        config,
      }),
    ).toBe(0);
  });
});
