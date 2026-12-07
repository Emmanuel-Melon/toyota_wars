import { MESO_CONFIG } from "./meso.config";
import { allocateSplitAssignments } from "./coordinator/role-allocator";
import {
  FIRETEAM_TACTIC,
  SQUAD_DIRECTIVE,
  type FireteamContext,
  type SquadDirective,
  type TacticalAdaptationResult,
} from "./meso.types";

export class MesoEvaluator {
  /**
   * Evaluates local fireteam telemetry and determines whether macro directives
   * should be locally overridden (e.g., turning a general retreat into a counter-ambush).
   */
  public evaluateTacticalAdaptation(
    context: FireteamContext,
  ): TacticalAdaptationResult {
    const {
      macroDirective,
      localAlliesCount,
      localEnemiesCount,
      avgHealth,
      closestEnemyDistance,
      effectiveStrengthRatio,
      splitAllowed,
      enemies,
      referencePoint,
      now,
      previousAssignments,
    } = context;
    const superiorityRatio = localAlliesCount / Math.max(1, localEnemiesCount);
    const strengthRatio = effectiveStrengthRatio ?? superiorityRatio;
    const hasLocalAdvantage =
      localEnemiesCount > 0 &&
      localEnemiesCount <= MESO_CONFIG.pressMaxLocalEnemies &&
      (superiorityRatio >= MESO_CONFIG.pressSuperiorityRatio ||
        strengthRatio >= MESO_CONFIG.pressEffectiveStrengthRatio);

    // 1. Check for Counter-Ambush Condition during Retreat
    if (
      macroDirective === SQUAD_DIRECTIVE.GENERAL_RETREAT ||
      macroDirective === SQUAD_DIRECTIVE.FIGHTING_RETREAT
    ) {
      if (
        closestEnemyDistance <= MESO_CONFIG.localAwarenessRadius &&
        superiorityRatio >= MESO_CONFIG.counterAmbushSuperiorityRatio &&
        avgHealth >= MESO_CONFIG.minHealthForCounterAttack
      ) {
        return {
          adaptedDirective: SQUAD_DIRECTIVE.ADVANCE,
          fireteamTactic: FIRETEAM_TACTIC.COUNTER_AMBUSH,
        };
      }
    }

    // 2. Default mapping based on macro directive
    switch (macroDirective) {
      case SQUAD_DIRECTIVE.FLANK:
        return {
          adaptedDirective: macroDirective,
          fireteamTactic: FIRETEAM_TACTIC.FLANK_HOOK,
        };
      case SQUAD_DIRECTIVE.ADVANCE: {
        if (hasLocalAdvantage) {
          return {
            adaptedDirective: macroDirective,
            fireteamTactic: FIRETEAM_TACTIC.PRESS,
          };
        }
        if (
          splitAllowed &&
          enemies &&
          enemies.length > 0 &&
          referencePoint &&
          typeof now === "number"
        ) {
          const assignments = allocateSplitAssignments({
            members: context.members,
            enemies,
            referencePoint,
            now,
            previousAssignments,
          });
          if (assignments.length > 0) {
            return {
              adaptedDirective: macroDirective,
              fireteamTactic: FIRETEAM_TACTIC.SPLIT_FIRE,
              assignments,
            };
          }
        }
        return {
          adaptedDirective: macroDirective,
          fireteamTactic: FIRETEAM_TACTIC.SUPPRESS_ANVIL,
        };
      }
      case SQUAD_DIRECTIVE.FIGHTING_RETREAT:
      case SQUAD_DIRECTIVE.GENERAL_RETREAT:
        return {
          adaptedDirective: macroDirective,
          fireteamTactic: FIRETEAM_TACTIC.BOUNDING_RETREAT,
        };
      default:
        return {
          adaptedDirective: macroDirective,
          fireteamTactic: FIRETEAM_TACTIC.HOLD_FORMATION,
        };
    }
  }
}
