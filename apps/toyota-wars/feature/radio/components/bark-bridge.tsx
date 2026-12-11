"use client";

import { useEffect, useRef, useState } from "react";
import { useCombatEvents } from "@/store/combat/combat-selectors";
import { usePlayerVitals } from "@/store/player/player-selectors";
import { usePlayerWeaponStatus } from "@/store/player/player-selectors";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { COMBAT_CONFIG } from "@toyota/combat";
import { barks } from "@/lib/dialog/barks";
import { playDialogueLine } from "@/lib/audio/dialogue-audio";
import { CutsceneCaptionBlock } from "@/feature/cutscene/components/CutsceneCaptionBlock";
import type { ResolvedBark } from "@/lib/dialog/bark.resolver";

type Props = {
  active: boolean;
  round: number;
};

const HEALTH_RESET_FRACTION = 0.45;
const BARK_EXIT_BUFFER_MS = 400;

export function BarkBridge({ active, round }: Props) {
  const flow = useMissionFlow();
  const { events } = useCombatEvents();
  const { playerHealth, playerMaxHealth } = usePlayerVitals();
  const { reloading } = usePlayerWeaponStatus();

  const [activeBark, setActiveBark] = useState<ResolvedBark | null>(null);
  const lowHealthRef = useRef(false);
  const reloadingRef = useRef(false);
  const barkTimerRef = useRef<number | null>(null);
  const isRadioBusy = flow.phase !== "gameplay";

  const speak = (bark: ResolvedBark | null) => {
    if (!bark) return;
    if (barkTimerRef.current !== null) {
      window.clearTimeout(barkTimerRef.current);
    }
    setActiveBark(bark);
    barkTimerRef.current = window.setTimeout(() => {
      setActiveBark(null);
      barkTimerRef.current = null;
    }, bark.durationMs + BARK_EXIT_BUFFER_MS);
  };

  useEffect(() => {
    barks.reset();
    lowHealthRef.current = false;
    reloadingRef.current = false;
    setActiveBark(null);
    if (barkTimerRef.current !== null) {
      window.clearTimeout(barkTimerRef.current);
      barkTimerRef.current = null;
    }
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
      events.on("unitDamaged", ({ team }) => {
        if (team !== "ally") return;
        speak(
          barks.pick("allyDamaged", {
            cooldownMs: 12000,
            chance: 0.5,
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

  useEffect(() => {
    if (!active) return;

    if (reloading && !reloadingRef.current) {
      reloadingRef.current = true;
      speak(
        barks.pick("playerReloading", {
          cooldownMs: 25000,
          chance: 0.5,
          isRadioBusy,
        }),
      );
    } else if (!reloading) {
      reloadingRef.current = false;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [active, reloading, round, isRadioBusy]);

  if (!activeBark) return null;

  return (
    <div className="pointer-events-none absolute inset-0 z-[13]">
      <CutsceneCaptionBlock
        speaker={activeBark.speaker}
        caption={activeBark.text}
        onLineEnter={() => playDialogueLine(activeBark.audio)}
      />
    </div>
  );
}
