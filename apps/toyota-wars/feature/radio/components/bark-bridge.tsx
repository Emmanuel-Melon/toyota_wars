"use client";

import { useEffect, useRef } from "react";
import { useCombatEvents } from "@/store/combat/combat-selectors";
import { usePlayerVitals } from "@/store/player/player-selectors";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { COMBAT_CONFIG } from "@toyota/combat";
import { barks } from "@/lib/dialog/barks";
import { playDialogueLine } from "@/lib/audio/dialogue-audio";
import { transmitRadio } from "@/lib/radio/radio.store";
import { barkTransmission } from "../radio-copy";
import type { ResolvedBark } from "@/lib/dialog/bark.resolver";

type Props = {
  active: boolean;
  round: number;
};

const HEALTH_RESET_FRACTION = 0.45;

export function BarkBridge({ active, round }: Props) {
  const flow = useMissionFlow();
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();

  const lowHealthRef = useRef(false);
  const isRadioBusy = flow.phase !== "gameplay";

  const speak = (bark: ResolvedBark | null) => {
    if (!bark) return;
    playDialogueLine(bark.audio);
    transmitRadio(barkTransmission(round, bark));
  };

  useEffect(() => {
    barks.reset();
    lowHealthRef.current = false;
  }, [round]);

  useEffect(() => {
    if (!active) return;

    const unsubscribe = [
      events.on("takingFire", () => {
        speak(
          barks.pick("playerTakingFire", {
            cooldownMs: 18000,
            chance: 0.45,
            isRadioBusy,
          }),
        );
      }),
      events.on("unitDestroyed", ({ killerTeam, victimTeam }) => {
        if (victimTeam !== "enemy" || killerTeam !== "ally") return;
        speak(
          barks.pick("enemyDestroyed", {
            cooldownMs: 10000,
            chance: 0.6,
            isRadioBusy,
          }),
        );
      }),
    ];

    return () => {
      for (const off of unsubscribe) off();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, events, round, isRadioBusy]);

  useEffect(() => {
    if (!active) return;

    const ratio = playerHealth / playerMaxHealth;

    if (
      ratio <= COMBAT_CONFIG.PLAYER_DANGER_HEALTH_FRACTION &&
      !lowHealthRef.current
    ) {
      lowHealthRef.current = true;
      speak(
        barks.pick("lowHealth", {
          cooldownMs: 30000,
          isRadioBusy,
        }),
      );
    } else if (ratio >= HEALTH_RESET_FRACTION) {
      lowHealthRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, playerHealth, playerMaxHealth, round, isRadioBusy]);

  return null;
}
