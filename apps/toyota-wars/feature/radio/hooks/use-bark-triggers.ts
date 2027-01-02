// apps/toyota-wars/feature/radio/hooks/use-bark-triggers.ts
import { useEffect, useMemo, useRef } from "react";
import {
  useCombatBarkState,
  useCombatEvents,
} from "@/store/combat/combat-selectors";
import {
  usePlayerBody,
  usePlayerGates,
  usePlayerIdentity,
  usePlayerOverheated,
  usePlayerReloading,
  usePlayerVitals,
} from "@/store/player/player-selectors";
import { COMBAT_CONFIG, isCombatActive } from "@toyota/combat";
import { useBarkActions } from "@/store/barks/bark-selectors";
import { useMission } from "@/store/missions/mission-selectors";
import { createBanterResolver } from "@/lib/dialog/banter.resolver";
import { getRadioSnapshot } from "@/lib/radio/radio.store";
import {
  useLatestRef,
  useRisingEdge,
  useRoundReset,
  useValueIncrease,
} from "./use-trigger-helpers";
import squadData from "@/data/dialog/squad-barks.json";
import squadBanterData from "@/data/dialog/squad-banter.json";

const HEALTH_RESET_FRACTION = 0.45;

export function useRadioBarkTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
  availableSpeakerIds?: readonly string[];
}) {
  const { active, round, isRadioBusy, availableSpeakerIds } = params;
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const reloading = usePlayerReloading();
  const { triggerRadioBark } = useBarkActions();

  const busyRef = useLatestRef(isRadioBusy);
  const triggerRef = useLatestRef(triggerRadioBark);
  const speakersRef = useLatestRef(availableSpeakerIds);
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
          availableSpeakerIds: speakersRef.current,
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDestroyed", ({ killerTeam, victimTeam }) => {
        if (victimTeam !== "enemy" || killerTeam !== "ally") return;
        triggerRef.current("enemyDestroyed", {
          cooldownMs: 10000,
          chance: 0.6,
          availableSpeakerIds: speakersRef.current,
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDamaged", ({ team }) => {
        if (team !== "ally") return;
        triggerRef.current("allyDamaged", {
          cooldownMs: 12000,
          chance: 0.5,
          availableSpeakerIds: speakersRef.current,
          isRadioBusy: busyRef.current,
        });
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, busyRef, speakersRef, triggerRef]);

  const healthRatio = playerMaxHealth > 0 ? playerHealth / playerMaxHealth : 1;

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
        availableSpeakerIds: speakersRef.current,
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
        availableSpeakerIds: speakersRef.current,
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
  const { controlledUnitId } = usePlayerIdentity();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const unitResetKey = `${round}:${controlledUnitId}`;
  const overheated = usePlayerOverheated();
  const { triggerSystemBark } = useBarkActions();

  const busyRef = useLatestRef(isRadioBusy);
  const triggerRef = useLatestRef(triggerSystemBark);
  const dangerLatchedRef = useRef(false);

  useRoundReset(round, () => {
    dangerLatchedRef.current = false;
  });

  const healthRatio = playerMaxHealth > 0 ? playerHealth / playerMaxHealth : 1;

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
    resetKey: unitResetKey,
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
    resetKey: unitResetKey,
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
  availableCharacterIds?: readonly string[];
}) {
  const {
    active,
    round,
    isRadioBusy,
    activeCharacterId,
    availableCharacterIds = SQUAD_MEMBER_IDS,
  } = params;
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const reloading = usePlayerReloading();
  const { triggerSquadBark } = useBarkActions();

  const busyRef = useLatestRef(isRadioBusy);
  const triggerRef = useLatestRef(triggerSquadBark);
  const activeCharRef = useLatestRef(activeCharacterId);
  const availableCharsRef = useLatestRef(availableCharacterIds);
  const prevCharRef = useRef(activeCharacterId);
  const dangerLatchedRef = useRef(false);

  const getOtherSquadmates = () =>
    availableCharsRef.current.filter((id) => id !== activeCharRef.current);

  useRoundReset(round, () => {
    dangerLatchedRef.current = false;
    prevCharRef.current = activeCharacterId;
  });

  // Catchphrase when switching to a deployed squadmate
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
        const others = getOtherSquadmates();
        if (others.length === 0) return;
        triggerRef.current("playerTakingFire", {
          cooldownMs: 16000,
          chance: 0.55,
          availableSpeakerIds: others,
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDestroyed", ({ killerTeam, victimTeam }) => {
        if (victimTeam !== "enemy" || killerTeam !== "ally") return;
        const others = getOtherSquadmates();
        if (others.length === 0) return;
        triggerRef.current("enemyDestroyed", {
          cooldownMs: 10000,
          chance: 0.65,
          availableSpeakerIds: others,
          isRadioBusy: busyRef.current,
        });
      }),
      events.on("unitDamaged", ({ team }) => {
        if (team !== "ally") return;
        const others = getOtherSquadmates();
        if (others.length === 0) return;
        triggerRef.current("allyDamaged", {
          cooldownMs: 12000,
          chance: 0.5,
          availableSpeakerIds: others,
          isRadioBusy: busyRef.current,
        });
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, busyRef, triggerRef]);

  const healthRatio = playerMaxHealth > 0 ? playerHealth / playerMaxHealth : 1;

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
      const others = getOtherSquadmates();
      if (others.length === 0) return;
      dangerLatchedRef.current = true;
      triggerRef.current("lowHealth", {
        cooldownMs: 30000,
        availableSpeakerIds: others,
        isRadioBusy: busyRef.current,
      });
    },
  });

  useRisingEdge({
    active,
    resetKey: round,
    condition: reloading,
    onEnter: () => {
      if (availableCharsRef.current.length < 2) return;
      triggerRef.current("playerReloading", {
        cooldownMs: 25000,
        chance: 0.5,
        availableSpeakerIds: [activeCharRef.current],
        isRadioBusy: busyRef.current,
      });
    },
  });
}

const BANTER_CHECK_INTERVAL_MS = 2000;
const BANTER_INITIAL_GRACE_MS = 10000;
const BANTER_COMBAT_QUIET_MS = 12000;
const BANTER_MIN_COOLDOWN_MS = 26000;
const BANTER_MAX_COOLDOWN_MS = 40000;
const BANTER_MOVING_SPEED_MPS = 2.0;
const BANTER_IDLE_ROAM_MS = 18000;

function randomCooldownMs(): number {
  return (
    BANTER_MIN_COOLDOWN_MS +
    Math.random() * (BANTER_MAX_COOLDOWN_MS - BANTER_MIN_COOLDOWN_MS)
  );
}

/**
 * Triggers multi-line back-and-forth crew banter while driving toward mission
 * locations or free-roaming out of combat. Only picks exchanges whose speakers
 * are all currently deployed and alive, and immediately cancels banter when
 * combat or a cutscene begins.
 */
export function useSquadBanterTriggers(params: {
  active: boolean;
  round: number;
  isRadioBusy: boolean;
  availableCharacterIds: readonly string[];
}) {
  const { active, round, isRadioBusy, availableCharacterIds } = params;
  const { events } = useCombatEvents();
  const playerBody = usePlayerBody();
  const { paused, destroyed } = usePlayerGates();
  const { activeObjective } = useMission();
  const { speakSequence, cancelBanter } = useBarkActions();

  const resolver = useMemo(() => createBanterResolver(squadBanterData), []);
  const busyRef = useLatestRef(isRadioBusy);
  const pausedRef = useLatestRef(paused);
  const destroyedRef = useLatestRef(destroyed);
  const speakersRef = useLatestRef(availableCharacterIds);
  const objectiveRef = useLatestRef(activeObjective);
  const bodyRef = useLatestRef(playerBody);
  const speakSeqRef = useLatestRef(speakSequence);
  const cancelRef = useLatestRef(cancelBanter);

  const nextAllowedAtRef = useRef(0);
  const lastCombatAtRef = useRef(0);
  const quietSinceRef = useRef(0);

  useRoundReset(round, () => {
    resolver.reset();
    const now = Date.now();
    nextAllowedAtRef.current = now + BANTER_INITIAL_GRACE_MS;
    lastCombatAtRef.current = 0;
    quietSinceRef.current = now;
  });

  // Cancel any ongoing banter immediately if cutscenes, pause, or death intervene.
  useEffect(() => {
    if (!active || isRadioBusy || paused || destroyed) {
      cancelRef.current();
    }
  }, [active, isRadioBusy, paused, destroyed, cancelRef]);

  // Combat interrupts casual banter and resets the post-combat quiet timer.
  useEffect(() => {
    if (!active) return;

    const onCombatEvent = () => {
      const now = Date.now();
      lastCombatAtRef.current = now;
      quietSinceRef.current = now;
      cancelRef.current();
    };

    const unsubscribe = [
      events.on("takingFire", onCombatEvent),
      events.on("unitDamaged", onCombatEvent),
      events.on("unitDestroyed", onCombatEvent),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
  }, [active, events, round, cancelRef]);

  useEffect(() => {
    if (!active) return;

    const nowInit = Date.now();
    if (nextAllowedAtRef.current === 0) {
      nextAllowedAtRef.current = nowInit + BANTER_INITIAL_GRACE_MS;
      quietSinceRef.current = nowInit;
    }

    const timer = setInterval(() => {
      if (busyRef.current || pausedRef.current || destroyedRef.current) return;
      if (speakersRef.current.length < 2) return;
      if (getRadioSnapshot().length > 0) return;

      const now = Date.now();
      if (now < nextAllowedAtRef.current) return;
      if (
        lastCombatAtRef.current > 0 &&
        now - lastCombatAtRef.current < BANTER_COMBAT_QUIET_MS
      ) {
        return;
      }
      if (isCombatActive(COMBAT_CONFIG.COMBAT_ACTIVITY_WINDOW_MS)) {
        lastCombatAtRef.current = now;
        quietSinceRef.current = now;
        return;
      }

      const body = bodyRef.current;
      const isMoving = Math.abs(body.speed) >= BANTER_MOVING_SPEED_MPS;
      const longQuietRoam = now - quietSinceRef.current >= BANTER_IDLE_ROAM_MS;
      if (!isMoving && !longQuietRoam) return;

      const target = objectiveRef.current?.targetPoint ?? null;
      const targetRadius = objectiveRef.current?.radius ?? 0;
      const distanceToObjective = target
        ? Math.hypot(body.position.x - target.x, body.position.z - target.z)
        : 0;
      const inTransit =
        isMoving &&
        target !== null &&
        distanceToObjective > Math.max(85, targetRadius + 35);

      const steps = resolver.pick({
        context: inTransit ? "transit" : "roam",
        availableSpeakerIds: speakersRef.current,
      });
      if (!steps || steps.length === 0) return;

      const started = speakSeqRef.current(steps);
      if (started) {
        const exchangeDurationMs = steps.reduce(
          (sum, step) => sum + step.bark.durationMs + step.pauseAfterMs,
          0,
        );
        nextAllowedAtRef.current = now + exchangeDurationMs + randomCooldownMs();
        quietSinceRef.current = now + exchangeDurationMs;
      }
    }, BANTER_CHECK_INTERVAL_MS);

    return () => clearInterval(timer);
  }, [
    active,
    round,
    resolver,
    bodyRef,
    busyRef,
    destroyedRef,
    objectiveRef,
    pausedRef,
    speakSeqRef,
    speakersRef,
  ]);
}
