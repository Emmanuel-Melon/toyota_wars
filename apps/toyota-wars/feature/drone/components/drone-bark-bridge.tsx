"use client";

import { useEffect, useRef, useState } from "react";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { useMission } from "@/store/missions/mission-selectors";
import { usePlayerGates } from "@/store/player/player-selectors";
import { firstContactBarks } from "@/lib/missions/data/01-first-contact/barks";
import { playDialogueLine } from "@/lib/audio/dialogue-audio";
import { CutsceneCaptionBlock } from "@/feature/cutscene/components/CutsceneCaptionBlock";
import type { ResolvedBark } from "@/lib/dialog/bark.resolver";

const INITIAL_DELAY_MS = 12_000;
const REPEAT_DELAY_MS = 12_000;
const BARK_EXIT_BUFFER_MS = 400;

export function DroneBarkBridge({
  hidden = false,
  round,
}: {
  hidden?: boolean;
  round: number;
}) {
  const flow = useMissionFlow();
  const { mission } = useMission();
  const { paused, destroyed } = usePlayerGates();

  const [activeBark, setActiveBark] = useState<ResolvedBark | null>(null);
  const barkTimerRef = useRef<number | null>(null);

  const task = flow.task;
  const isRecon =
    mission?.id === "first-contact" &&
    flow.phase === "gameplay" &&
    !!task &&
    !task.completed &&
    task.kind === "drone-recon-confirm" &&
    !paused &&
    !destroyed &&
    !hidden;

  const isRadioBusy = flow.phase !== "gameplay";

  useEffect(() => {
    firstContactBarks.reset();
    setActiveBark(null);
    if (barkTimerRef.current !== null) {
      window.clearTimeout(barkTimerRef.current);
      barkTimerRef.current = null;
    }
  }, [round, mission?.id]);

  useEffect(() => {
    if (!isRecon) {
      setActiveBark(null);
      if (barkTimerRef.current !== null) {
        window.clearTimeout(barkTimerRef.current);
        barkTimerRef.current = null;
      }
      return;
    }

    let cancelled = false;
    let intervalId: number | null = null;
    let timeoutId: number | null = null;

    const speak = () => {
      if (cancelled) return;
      const bark = firstContactBarks.pick("drone-recon-confirm", {
        cooldownMs: REPEAT_DELAY_MS,
        isRadioBusy,
      });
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

    timeoutId = window.setTimeout(() => {
      speak();
      intervalId = window.setInterval(speak, REPEAT_DELAY_MS);
    }, INITIAL_DELAY_MS);

    return () => {
      cancelled = true;
      if (timeoutId !== null) window.clearTimeout(timeoutId);
      if (intervalId !== null) window.clearInterval(intervalId);
      if (barkTimerRef.current !== null) {
        window.clearTimeout(barkTimerRef.current);
        barkTimerRef.current = null;
      }
    };
  }, [isRecon, isRadioBusy, round]);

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
