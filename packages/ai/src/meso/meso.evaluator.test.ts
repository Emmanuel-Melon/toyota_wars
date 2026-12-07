import { describe, expect, it } from "vitest";
import { MESO_CONFIG } from "./meso.config";
import { MesoEvaluator } from "./meso.evaluator";
import { FIRETEAM_TACTIC, SQUAD_DIRECTIVE } from "./meso.types";

describe("MesoEvaluator splitFire (Phase 0 defaults)", () => {
  it("returns splitFire with flank assignment when gap + splitAllowed + enemies+ref", () => {
    const ev = new MesoEvaluator();
    const res = ev.evaluateTacticalAdaptation({
      fireteamId: "f1",
      macroDirective: SQUAD_DIRECTIVE.ADVANCE,
      members: [
        { id: "a", position: { x: 0, y: 0 }, health: 1, isRetreating: false, canManeuver: true, fireRange: 80, maneuverAptitude: 0.8 },
        { id: "b", position: { x: 2, y: 0 }, health: 1, isRetreating: false, canManeuver: true, fireRange: 80, maneuverAptitude: 0.5 },
      ],
      avgHealth: 1,
      localAlliesCount: 2,
      localEnemiesCount: 2,
      closestEnemyDistance: 120,
      effectiveStrengthRatio: 1.0,
      splitAllowed: true,
      enemies: [
        { x: 200, y: 0 },
        { x: 220, y: 10 },
      ],
      referencePoint: { x: 10, y: 0 },
      now: 1000,
      previousAssignments: [],
    });
    expect(res.adaptedDirective).toBe(SQUAD_DIRECTIVE.ADVANCE);
    expect(res.fireteamTactic).toBe(FIRETEAM_TACTIC.SPLIT_FIRE);
    expect(res.assignments?.length).toBeGreaterThan(0);
    expect(res.assignments?.[0].intent).toBe("flank");
  });

  it("press wins over split even if splitAllowed", () => {
    const ev = new MesoEvaluator();
    const res = ev.evaluateTacticalAdaptation({
      fireteamId: "f1",
      macroDirective: SQUAD_DIRECTIVE.ADVANCE,
      members: [
        { id: "a", position: { x: 0, y: 0 }, health: 1, isRetreating: false, canManeuver: true },
      ],
      avgHealth: 1,
      localAlliesCount: 5,
      localEnemiesCount: 2,
      closestEnemyDistance: 80,
      effectiveStrengthRatio: 3,
      splitAllowed: true,
      enemies: [{ x: 200, y: 0 }],
      referencePoint: { x: 10, y: 0 },
      now: 1000,
    });
    expect(res.fireteamTactic).toBe(FIRETEAM_TACTIC.PRESS);
    expect(res.assignments).toBeUndefined();
  });

  it("keeps commitment: does not reassign too early", () => {
    const ev = new MesoEvaluator();
    const base = {
      fireteamId: "f1",
      macroDirective: SQUAD_DIRECTIVE.ADVANCE,
      members: [
        { id: "a", position: { x: 0, y: 0 }, health: 1, isRetreating: false, canManeuver: true, fireRange: 80 },
      ],
      avgHealth: 1,
      localAlliesCount: 1,
      localEnemiesCount: 2,
      closestEnemyDistance: 120,
      effectiveStrengthRatio: 1.0,
      splitAllowed: true,
      enemies: [{ x: 200, y: 0 }],
      referencePoint: { x: 10, y: 0 },
    };
    const first = ev.evaluateTacticalAdaptation({ ...base, now: 1000, previousAssignments: [] });
    expect(first.fireteamTactic).toBe(FIRETEAM_TACTIC.SPLIT_FIRE);
    const prev = first.assignments ?? [];
    const second = ev.evaluateTacticalAdaptation({
      ...base,
      now: 1000 + MESO_CONFIG.splitMinCommitmentMs - 100,
      previousAssignments: prev,
    });
    expect(second.fireteamTactic).toBe(FIRETEAM_TACTIC.SPLIT_FIRE);
    expect(second.assignments?.[0]?.assignedAt).toBe(prev[0]?.assignedAt);
  });
});