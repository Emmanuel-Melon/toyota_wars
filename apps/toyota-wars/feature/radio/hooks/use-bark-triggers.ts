// apps/toyota-wars/feature/radio/hooks/use-bark-triggers.ts
import { useEffect, useRef } from "react";
import { useCombatEvents, useCombatHud } from "@/store/combat/combat-selectors";
import {
  usePlayerVitals,
  usePlayerWeaponStatus,
} from "@/store/player/player-selectors";
import { COMBAT_CONFIG } from "@toyota/combat";
import { barks, systemBarks } from "@/lib/dialog/barks";
import type { ResolvedBark } from "@/lib/dialog/barks.types";
import {
  useLatestRef,
  useRisingEdge,
  useRoundReset,
  useValueIncrease,
} from "./use-trigger-helpers";

const HEALTH_RESET_FRACTION = 0.45;

export function useRadioBarkTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
  speak: (bark: ResolvedBark | null) => void;
}) {
  const { active, round, isRadioBusy, speak } = params;
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const { reloading } = usePlayerWeaponStatus();

  const busyRef = useLatestRef(isRadioBusy);
  const speakRef = useLatestRef(speak);
  const dangerLatchedRef = useRef(false);

  useRoundReset(round, () => {
    barks.reset();
    dangerLatchedRef.current = false;
  });

  useEffect(() => {
    if (!active) return;

    const unsubscribe = [
      events.on("takingFire", () => {
        speakRef.current(
          barks.pick("playerTakingFire", {
            cooldownMs: 18000,
            chance: 0.45,
            isRadioBusy: busyRef.current,
          }),
        );
      }),
      events.on("unitDestroyed", ({ killerTeam, victimTeam }) => {
        if (victimTeam !== "enemy" || killerTeam !== "ally") return;
        speakRef.current(
          barks.pick("enemyDestroyed", {
            cooldownMs: 10000,
            chance: 0.6,
            isRadioBusy: busyRef.current,
          }),
        );
      }),
      events.on("unitDamaged", ({ team }) => {
        if (team !== "ally") return;
        speakRef.current(
          barks.pick("allyDamaged", {
            cooldownMs: 12000,
            chance: 0.5,
            isRadioBusy: busyRef.current,
          }),
        );
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, busyRef, speakRef]);

  const healthRatio =
    playerMaxHealth > 0 ? playerHealth / playerMaxHealth : 1;

  useEffect(() => {
    if (!active || playerMaxHealth <= 0) return;
    if (healthRatio >= HEALTH_RESET_FRACTION) {
      dangerLatchedRef.current = false;
    }
  }, [active, healthRatio, playerMaxHealth]);

  useRisingEdge({
    active,
    resetKey: round,
    condition:
      playerMaxHealth > 0 &&
      healthRatio <= COMBAT_CONFIG.PLAYER_DANGER_HEALTH_FRACTION &&
      !dangerLatchedRef.current,
    onEnter: () => {
      dangerLatchedRef.current = true;
      speakRef.current(
        barks.pick("lowHealth", {
          cooldownMs: 30000,
          isRadioBusy: busyRef.current,
        }),
      );
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: reloading,
    onEnter: () => {
      speakRef.current(
        barks.pick("playerReloading", {
          cooldownMs: 25000,
          chance: 0.5,
          isRadioBusy: busyRef.current,
        }),
      );
    },
  });
}

export function useSystemBarkTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
  speak: (bark: ResolvedBark | null) => void;
}) {
  const { active, round, isRadioBusy, speak } = params;
  const { reserveAmmo, winner } = useCombatHud();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();

  const busyRef = useLatestRef(isRadioBusy);
  const speakRef = useLatestRef(speak);
  const dangerLatchedRef = useRef(false);

  useRoundReset(round, () => {
    systemBarks.reset();
    dangerLatchedRef.current = false;
  });

  const healthRatio =
    playerMaxHealth > 0 ? playerHealth / playerMaxHealth : 1;

  useEffect(() => {
    if (!active || playerMaxHealth <= 0) return;
    if (healthRatio >= HEALTH_RESET_FRACTION) {
      dangerLatchedRef.current = false;
    }
  }, [active, healthRatio, playerMaxHealth]);

  useRisingEdge({
    active,
    resetKey: round,
    condition:
      playerMaxHealth > 0 &&
      healthRatio <= COMBAT_CONFIG.PLAYER_DANGER_HEALTH_FRACTION &&
      !dangerLatchedRef.current,
    onEnter: () => {
      dangerLatchedRef.current = true;
      speakRef.current(
        systemBarks.pick("promptRepairHull", {
          cooldownMs: 25000,
          isRadioBusy: busyRef.current,
        }),
      );
    },
  });

  useValueIncrease({
    active: active && playerMaxHealth > 0,
    resetKey: round,
    value: playerHealth,
    minDelta: 5,
    onIncrease: () => {
      speakRef.current(
        systemBarks.pick("feedbackPickedUpRepair", {
          cooldownMs: 3000,
          isRadioBusy: busyRef.current,
        }),
      );
    },
  });

  useValueIncrease({
    active,
    resetKey: round,
    value: reserveAmmo,
    onIncrease: () => {
      speakRef.current(
        systemBarks.pick("feedbackPickedUpAmmo", {
          cooldownMs: 3000,
          isRadioBusy: busyRef.current,
        }),
      );
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: Boolean(winner && winner !== "enemy"),
    onEnter: () => {
      speakRef.current(
        systemBarks.pick("feedbackObjectiveComplete", {
          cooldownMs: 10000,
          isRadioBusy: busyRef.current,
        }),
      );
    },
  });
}