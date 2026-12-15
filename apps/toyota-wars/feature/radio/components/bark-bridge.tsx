// apps/toyota-wars/feature/radio/components/bark-bridge.tsx
"use client";

import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { playDialogueLine } from "@/lib/audio/dialogue-audio";
import { CutsceneCaptionBlock } from "@/feature/cutscene/components/CutsceneCaptionBlock";
import { useBarkStoreApi } from "@/store/barks/bark-store-provider";
import { useActiveBark } from "@/store/barks/bark-selectors";
import { useRoundReset } from "../hooks/use-trigger-helpers";
import {
  useRadioBarkTriggers,
  useSystemBarkTriggers,
} from "../hooks/use-bark-triggers";

type Props = {
  active: boolean;
  round: number;
};

export function BarkBridge({ active, round }: Props) {
  const flow = useMissionFlow();
  const activeBark = useActiveBark();
  const barkStore = useBarkStoreApi();
  const isRadioBusy = flow.phase !== "gameplay";

  useRoundReset(round, () => {
    barkStore.getState().resetBarks();
  });

  useRadioBarkTriggers({ active, round, isRadioBusy });
  useSystemBarkTriggers({ active, round, isRadioBusy });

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
