import { describe, expect, it } from "vitest";
import {
  computeAiShotSpread,
  createAiFireCadenceState,
  getAiBurstProfile,
  recordAiBurstShot,
  stepAiFireCadence,
  velocityTrackingTauForRole,
  type AiSpreadInput,
} from "./ai-aim";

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

  it("varies accuracy across primary, secondary, and suppressor roles", () => {
    const primary = computeAiShotSpread({ ...baseInput, role: "primary" });
    const secondary = computeAiShotSpread({ ...baseInput, role: "secondary" });
    const suppressor = computeAiShotSpread({
      ...baseInput,
      role: "suppressor",
    });

    expect(secondary).toBeGreaterThan(primary);
    expect(suppressor).toBeGreaterThan(secondary);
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
  });

  it("tightens spread over continuous walk-in exposure", () => {
    const fresh = computeAiShotSpread({ ...baseInput, exposureSeconds: 0 });
    const mid = computeAiShotSpread({ ...baseInput, exposureSeconds: 1.4 });
    const locked = computeAiShotSpread({ ...baseInput, exposureSeconds: 4 });

    expect(fresh).toBeGreaterThan(mid);
    expect(mid).toBeGreaterThan(locked);
  });

  it("gives slower velocity tracking to secondary/suppressor roles", () => {
    expect(velocityTrackingTauForRole(true, "secondary")).toBeGreaterThan(
      velocityTrackingTauForRole(true, "primary"),
    );
    expect(velocityTrackingTauForRole(true, "suppressor")).toBeGreaterThan(
      velocityTrackingTauForRole(true, "secondary"),
    );
  });
});

describe("AI fire cadence", () => {
  it("waits for reaction delay, fires a finite burst, pauses, and resets on LOS loss", () => {
    const profile = getAiBurstProfile("zu23");
    const state = createAiFireCadenceState("enemy-1");

    // First frame enters acquisition delay
    expect(stepAiFireCadence(state, profile, 0.016, true, "player")).toBe(
      false,
    );
    expect(state.phase).toBe("acquiring");

    // Advance past max reaction time -> bursting
    expect(stepAiFireCadence(state, profile, 1.5, true, "player")).toBe(true);
    expect(state.phase).toBe("bursting");

    // Fire the entire burst -> enters pause
    const shots = state.shotsRemaining;
    for (let i = 0; i < shots; i += 1) {
      recordAiBurstShot(state, profile);
    }
    expect(state.phase).toBe("pausing");
    expect(stepAiFireCadence(state, profile, 0.1, true, "player")).toBe(false);

    // Losing LOS past losResetSec resets to idle and clears exposure lock
    expect(stepAiFireCadence(state, profile, 2.0, false, "player")).toBe(false);
    expect(state.phase).toBe("idle");
    expect(state.exposureSeconds).toBe(0);
  });
});
