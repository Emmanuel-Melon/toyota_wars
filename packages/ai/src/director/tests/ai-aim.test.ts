import { describe, expect, it } from "vitest";
import { computeAiShotSpread, velocityTrackingTauForRole, computeSuppressionAimOffset, getAiBurstProfile, createAiFireCadenceState, stepAiFireCadence, recordAiBurstShot } from "../ai-aim";
import { AiSpreadInput } from "../director.types";


const baseInput: AiSpreadInput = {
  distance: 100,
  weaponBaseSpread: 0.003,
  bloomSpread: 0,
  attackerSpeed: 0,
  targetLateralSpeed: 0,
  targetingPlayer: true,
  role: "primary",
  exposureSeconds: 5,
  isOffScreen: false,
  targetHealthFraction: 1,
  retreating: false,
  retreatSpreadMultiplier: 3.5,
};

describe("computeAiShotSpread", () => {
  it("widens spread as distance increases", () => {
    const close = computeAiShotSpread({ ...baseInput, distance: 50 });
    const mid = computeAiShotSpread({ ...baseInput, distance: 180 });
    const far = computeAiShotSpread({ ...baseInput, distance: 340 });

    expect(mid).toBeGreaterThan(close);
    expect(far).toBeGreaterThan(mid);
  });

  it("varies accuracy across primary, flank, and suppression roles", () => {
    const primary = computeAiShotSpread({ ...baseInput, role: "primary" });
    const flank = computeAiShotSpread({ ...baseInput, role: "flank" });
    const suppression = computeAiShotSpread({
      ...baseInput,
      role: "suppression",
    });

    expect(flank).toBeGreaterThan(primary);
    expect(suppression).toBeGreaterThan(flank);
  });

  it("penalizes attacker speed, target lateral evasion, off-screen, and low player HP", () => {
    const baseline = computeAiShotSpread(baseInput);
    expect(
      computeAiShotSpread({ ...baseInput, attackerSpeed: 12 }),
    ).toBeGreaterThan(baseline);
    expect(
      computeAiShotSpread({ ...baseInput, targetLateralSpeed: 12 }),
    ).toBeGreaterThan(baseline);
    expect(
      computeAiShotSpread({ ...baseInput, isOffScreen: true }),
    ).toBeGreaterThan(baseline);
    expect(
      computeAiShotSpread({ ...baseInput, targetHealthFraction: 0.2 }),
    ).toBeGreaterThan(baseline);
    expect(
      computeAiShotSpread({ ...baseInput, timeVisibleToPlayer: 0.3 }),
    ).toBeGreaterThan(baseline);
    expect(
      computeAiShotSpread({ ...baseInput, timeVisibleToPlayer: 1.0 }),
    ).toBeCloseTo(baseline, 6);
  });

  it("tightens spread over continuous walk-in exposure", () => {
    const fresh = computeAiShotSpread({ ...baseInput, exposureSeconds: 0 });
    const mid = computeAiShotSpread({ ...baseInput, exposureSeconds: 1.3 });
    const locked = computeAiShotSpread({ ...baseInput, exposureSeconds: 4 });

    expect(fresh).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(locked);
  });

  it("gives slower velocity tracking to flank/suppression roles", () => {
    expect(velocityTrackingTauForRole(true, "flank")).toBeGreaterThan(
      velocityTrackingTauForRole(true, "primary"),
    );
    expect(velocityTrackingTauForRole(true, "suppression")).toBeGreaterThan(
      velocityTrackingTauForRole(true, "flank"),
    );
  });
});

describe("computeSuppressionAimOffset", () => {
  it("leads ahead of a moving player's travel path", () => {
    const offset = computeSuppressionAimOffset({
      shooterX: 0,
      shooterZ: 0,
      targetX: 0,
      targetZ: 120,
      targetVelX: 10,
      targetVelZ: 0,
      distance: 120,
      burstShotIndex: 0,
      sideSign: 1,
    });

    // Player is moving along +X at 10 m/s -> offset leads strongly along +X
    expect(offset.offsetX).toBeGreaterThan(6);
  });

  it("aims deliberately wide laterally when the player is stationary", () => {
    const offset = computeSuppressionAimOffset({
      shooterX: 0,
      shooterZ: 0,
      targetX: 0,
      targetZ: 120,
      targetVelX: 0,
      targetVelZ: 0,
      distance: 120,
      burstShotIndex: 0,
      sideSign: 1,
    });

    // Line of fire is along +Z -> lateral offset is along X
    expect(Math.abs(offset.offsetX)).toBeGreaterThanOrEqual(4);
  });
});

describe("AI fire cadence & primary telegraph", () => {
  it("inserts a telegraph phase before bursting for Primary token holders", () => {
    const profile = getAiBurstProfile("dshk");
    const state = createAiFireCadenceState("enemy-primary");

    expect(
      stepAiFireCadence(state, profile, 0.016, true, "player", false, "primary"),
    ).toBe(false);
    expect(state.phase).toBe("acquiring");

    // Finish acquisition -> enters telegraphing and flags telegraphJustStarted
    expect(
      stepAiFireCadence(state, profile, 1.2, true, "player", false, "primary"),
    ).toBe(false);
    expect(state.phase).toBe("telegraphing");
    expect(state.telegraphJustStarted).toBe(true);

    // Mid-telegraph: still not firing, flag cleared
    expect(
      stepAiFireCadence(state, profile, 0.2, true, "player", false, "primary"),
    ).toBe(false);
    expect(state.phase).toBe("telegraphing");
    expect(state.telegraphJustStarted).toBe(false);

    // Telegraph finishes -> enters bursting
    expect(
      stepAiFireCadence(state, profile, 0.5, true, "player", false, "primary"),
    ).toBe(true);
    expect(state.phase).toBe("bursting");

    // Complete burst -> returns true (burst ended) and enters reload pause
    const shots = state.shotsRemaining;
    let ended = false;
    for (let i = 0; i < shots; i += 1) {
      ended = recordAiBurstShot(state, profile);
    }
    expect(ended).toBe(true);
    expect(state.phase).toBe("pausing");
    expect(state.burstJustEnded).toBe(true);
  });

  it("gives suppression gunners longer bursts without a primary telegraph", () => {
    const profile = getAiBurstProfile("zu23");
    const state = createAiFireCadenceState("enemy-supp");

    stepAiFireCadence(state, profile, 0.016, true, "player", false, "suppression");
    expect(
      stepAiFireCadence(state, profile, 1.5, true, "player", false, "suppression"),
    ).toBe(true);
    expect(state.phase).toBe("bursting");
    expect(state.shotsRemaining).toBeGreaterThanOrEqual(
      profile.burstMinShots + 2,
    );
  });

  it("cancels telegraph and resets lock when LOS breaks", () => {
    const profile = getAiBurstProfile("zu23");
    const state = createAiFireCadenceState("enemy-1");

    stepAiFireCadence(state, profile, 0.016, true, "player", false, "primary");
    stepAiFireCadence(state, profile, 1.5, true, "player", false, "primary");
    expect(state.phase).toBe("telegraphing");

    // Losing LOS immediately cancels telegraph
    expect(
      stepAiFireCadence(state, profile, 0.05, false, "player", false, "primary"),
    ).toBe(false);
    expect(state.phase).toBe("idle");

    // Past losResetSec clears exposure
    stepAiFireCadence(state, profile, 2.0, false, "player", false, "primary");
    expect(state.exposureSeconds).toBe(0);
  });

  it("finishes reload pause countdown even while holding no token", () => {
    const profile = getAiBurstProfile("dshk");
    const state = createAiFireCadenceState("enemy-reload");

    stepAiFireCadence(state, profile, 0.016, true, "player", false, "primary");
    stepAiFireCadence(state, profile, 1.2, true, "player", false, "primary");
    stepAiFireCadence(state, profile, 0.6, true, "player", false, "primary");
    while (state.phase === "bursting") {
      recordAiBurstShot(state, profile);
    }
    expect(state.phase).toBe("pausing");

    // Advance without a shot window (token returned while reloading)
    stepAiFireCadence(state, profile, 3.0, false, "player", false, null);
    expect(state.phase).toBe("idle");
  });
});
