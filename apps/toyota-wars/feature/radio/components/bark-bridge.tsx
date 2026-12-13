// apps/toyota-wars/feature/radio/components/bark-bridge.tsx
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { playDialogueLine } from "@/lib/audio/dialogue-audio";
import { CutsceneCaptionBlock } from "@/feature/cutscene/components/CutsceneCaptionBlock";
import type { ResolvedBark } from "@/lib/dialog/barks.types";
import {
  useRadioBarkTriggers,
  useSystemBarkTriggers,
} from "../hooks/use-bark-triggers";

type Props = {
  active: boolean;
  round: number;
};

const BARK_EXIT_BUFFER_MS = 400;

function getBarkPriority(bark: ResolvedBark): number {
  if (bark.kind === "system" && bark.category === "prompt") return 3;
  if (bark.kind === "radio") return 2;
  return 1; // system feedback
}

export function BarkBridge({ active, round }: Props) {
  const flow = useMissionFlow();
  const [activeBark, setActiveBark] = useState<ResolvedBark | null>(null);
  const activeBarkRef = useRef<ResolvedBark | null>(null);
  activeBarkRef.current = activeBark;

  const barkTimerRef = useRef<number | null>(null);
  const isRadioBusy = flow.phase !== "gameplay";

  const speak = useCallback((bark: ResolvedBark | null) => {
    if (!bark) return;
    const current = activeBarkRef.current;
    if (current && getBarkPriority(bark) < getBarkPriority(current)) {
      return;
    }

    if (barkTimerRef.current !== null) {
      window.clearTimeout(barkTimerRef.current);
    }
    setActiveBark(bark);
    barkTimerRef.current = window.setTimeout(() => {
      setActiveBark(null);
      barkTimerRef.current = null;
    }, bark.durationMs + BARK_EXIT_BUFFER_MS);
  }, []);

  useEffect(() => {
    setActiveBark(null);
    if (barkTimerRef.current !== null) {
      window.clearTimeout(barkTimerRef.current);
      barkTimerRef.current = null;
    }
  }, [round]);

  useRadioBarkTriggers({ active, round, isRadioBusy, speak });
  useSystemBarkTriggers({ active, round, isRadioBusy, speak });

  if (!activeBark) return null;

  const speaker = activeBark.kind === "radio" ? activeBark.speaker : null;

  return (
    <div className="pointer-events-none absolute inset-0 z-[13]">
      <CutsceneCaptionBlock
        speaker={speaker}
        caption={activeBark.text}
        onLineEnter={() => {
          if (activeBark.audio) {
            playDialogueLine(activeBark.audio);
          }
        }}
      />
    </div>
  );
}