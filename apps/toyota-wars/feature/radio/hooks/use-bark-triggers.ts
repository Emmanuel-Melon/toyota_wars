// apps/toyota-wars/feature/radio/hooks/use-bark-triggers.ts
import { useEffect, useRef } from "react";
import {
  useCombatBarkState,
  useCombatEvents,
} from "@/store/combat/combat-selectors";
import {
  usePlayerOverheated,
  usePlayerReloading,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import { COMBAT_CONFIG } from "@toyota/combat";
import { useBarkActions } from "@/store/barks/bark-selectors";
import {
  useLatestRef,
  useRisingEdge,
  useRoundReset,
  useValueIncrease,
} from "./use-trigger-helpers";
import squadData from "@/data/dialog/squad-barks.json";

const HEALTH_RESET_FRACTION = 0.45;

export function useRadioBarkTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
}) {
  const { active, round, isRadioBusy } = params;
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const reloading = usePlayerReloading();
  const { triggerRadioBark } = useBarkActions();

  const busyRef = useLatestRef(isRadioBusy);
  const triggerRef = useLatestRef(triggerRadioBark);
  const dangerLatchedRef = useRef(false);

  useRoundReset(round, () => {
    dangerLatchedRef.current = false;
  });

  useEffect(() => {
    if (!active) return;

    const unsubscribe = [
      events.on("takingFire", () => {
        triggerRef.current("playerTakingFire", {
          cooldownMs: 18000,
          chance: 0.45,
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDestroyed", ({ killerTeam, victimTeam }) => {
        if (victimTeam !== "enemy" || killerTeam !== "ally") return;
        triggerRef.current("enemyDestroyed", {
          cooldownMs: 10000,
          chance: 0.6,
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDamaged", ({ team }) => {
        if (team !== "ally") return;
        triggerRef.current("allyDamaged", {
          cooldownMs: 12000,
          chance: 0.5,
          isRadioBusy: busyRef.current,
        });
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, busyRef, triggerRef]);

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
      triggerRef.current("lowHealth", {
        cooldownMs: 30000,
        isRadioBusy: busyRef.current,
      });
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: reloading,
    onEnter: () => {
      triggerRef.current("playerReloading", {
        cooldownMs: 25000,
        chance: 0.5,
        isRadioBusy: busyRef.current,
      });
    },
  });
}

export function useSystemBarkTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
}) {
  const { active, round, isRadioBusy } = params;
  const { reserveAmmo, winner } = useCombatBarkState();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const overheated = usePlayerOverheated();
  const { triggerSystemBark } = useBarkActions();

  const busyRef = useLatestRef(isRadioBusy);
  const triggerRef = useLatestRef(triggerSystemBark);
  const dangerLatchedRef = useRef(false);

  useRoundReset(round, () => {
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
      triggerRef.current("promptRepairHull", {
        cooldownMs: 25000,
        isRadioBusy: busyRef.current,
      });
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: overheated,
    onEnter: () => {
      triggerRef.current("promptWeaponOverheated", {
        cooldownMs: 8000,
        isRadioBusy: busyRef.current,
      });
    },
  });

  useValueIncrease({
    active: active && playerMaxHealth > 0,
    resetKey: round,
    value: playerHealth,
    minDelta: 5,
    onIncrease: () => {
      triggerRef.current("feedbackPickedUpRepair", {
        cooldownMs: 3000,
        isRadioBusy: busyRef.current,
      });
    },
  });

  useValueIncrease({
    active,
    resetKey: round,
    value: reserveAmmo,
    onIncrease: () => {
      triggerRef.current("feedbackPickedUpAmmo", {
        cooldownMs: 3000,
        isRadioBusy: busyRef.current,
      });
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: Boolean(winner && winner !== "enemy"),
    onEnter: () => {
      triggerRef.current("feedbackObjectiveComplete", {
        cooldownMs: 10000,
        isRadioBusy: busyRef.current,
      });
    },
  });
}

const SQUAD_MEMBER_IDS = Object.keys(squadData.speakers);

export function useSquadBarkTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
  activeCharacterId: string;
}) {
  const { active, round, isRadioBusy, activeCharacterId } = params;
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const reloading = usePlayerReloading();
  const { triggerSquadBark } = useBarkActions();

  const busyRef = useLatestRef(isRadioBusy);
  const triggerRef = useLatestRef(triggerSquadBark);
  const activeCharRef = useLatestRef(activeCharacterId);
  const prevCharRef = useRef(activeCharacterId);
  const dangerLatchedRef = useRef(false);

  const getOtherSquadmates = () =>
    SQUAD_MEMBER_IDS.filter((id) => id !== activeCharRef.current);

  useRoundReset(round, () => {
    dangerLatchedRef.current = false;
    prevCharRef.current = activeCharacterId;
  });

  // Catchphrase when switching to a squadmate
  useEffect(() => {
    if (!active) {
      prevCharRef.current = activeCharacterId;
      return;
    }
    if (prevCharRef.current !== activeCharacterId) {
      prevCharRef.current = activeCharacterId;
      triggerRef.current("squadSwitched", {
        cooldownMs: 3000,
        chance: 1,
        availableSpeakerIds: [activeCharacterId],
        isRadioBusy: busyRef.current,
      });
    }
  }, [active, activeCharacterId, busyRef, triggerRef]);

  useEffect(() => {
    if (!active) return;

    const unsubscribe = [
      events.on("takingFire", () => {
        triggerRef.current("playerTakingFire", {
          cooldownMs: 16000,
          chance: 0.55,
          availableSpeakerIds: getOtherSquadmates(),
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDestroyed", ({ killerTeam, victimTeam }) => {
        if (victimTeam !== "enemy" || killerTeam !== "ally") return;
        triggerRef.current("enemyDestroyed", {
          cooldownMs: 10000,
          chance: 0.65,
          availableSpeakerIds: getOtherSquadmates(),
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDamaged", ({ team }) => {
        if (team !== "ally") return;
        triggerRef.current("allyDamaged", {
          cooldownMs: 12000,
          chance: 0.5,
          availableSpeakerIds: getOtherSquadmates(),
          isRadioBusy: busyRef.current,
        });
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, busyRef, triggerRef]);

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
      triggerRef.current("lowHealth", {
        cooldownMs: 30000,
        availableSpeakerIds: getOtherSquadmates(),
        isRadioBusy: busyRef.current,
      });
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: reloading,
    onEnter: () => {
      triggerRef.current("playerReloading", {
        cooldownMs: 25000,
        chance: 0.5,
        availableSpeakerIds: [activeCharRef.current],
        isRadioBusy: busyRef.current,
      });
    },
  });
}