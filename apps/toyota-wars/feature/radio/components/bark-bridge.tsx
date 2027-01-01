// apps/toyota-wars/feature/radio/components/bark-bridge.tsx
"use client";

import { useMemo } from "react";
import { useMissionFlow } from "@/feature/mission-flow/mission-flow.context";
import { playDialogueLine } from "@/lib/audio/dialogue-audio";
import { CutsceneCaptionBlock } from "@/feature/cutscene/components/CutsceneCaptionBlock";
import { useBarkStoreApi } from "@/store/barks/bark-store-provider";
import { useActiveBark } from "@/store/barks/bark-selectors";
import {
  useCombatControl,
  useCombatHealth,
  useCombatRoster,
} from "@/store/combat/combat-selectors";
import {
  PLAYER_PRIMARY_CHARACTER_ID,
  characterIdForControlledUnit,
  deployedCoreCharacterIds,
} from "@/lib/squad/player-squad";
import { useRoundReset } from "../hooks/use-trigger-helpers";
import {
  useRadioBarkTriggers,
  useSquadBanterTriggers,
  useSquadBarkTriggers,
  useSystemBarkTriggers,
} from "../hooks/use-bark-triggers";

type Props = {
  active: boolean;
  round: number;
};

const HQ_RADIO_SPEAKER_IDS = ["idris-kalen", "salma-obeid"] as const;

export function BarkBridge({ active, round }: Props) {
  const flow = useMissionFlow();
  const activeBark = useActiveBark();
  const barkStore = useBarkStoreApi();
  const { units } = useCombatRoster();
  const { health } = useCombatHealth();
  const { controlledUnitId, playerCompanionId } = useCombatControl();
  const isRadioBusy = flow.phase !== "gameplay";

  const activeCharacterId =
    characterIdForControlledUnit(controlledUnitId, playerCompanionId) ??
    PLAYER_PRIMARY_CHARACTER_ID;

  const deployedLivingCharacterIds = useMemo(
    () =>
      deployedCoreCharacterIds(
        units,
        health,
        controlledUnitId,
        playerCompanionId,
        true,
      ),
    [controlledUnitId, health, playerCompanionId, units],
  );

  const hasDeployedCrew = deployedLivingCharacterIds.length > 1;
  // When core crewmates are deployed, SquadBarkTriggers handles crew combat barks
  // while RadioBarkTriggers stays limited to HQ speakers (and Tariq when solo) so
  // undeployed crewmates never chime in over the radio.
  const radioSpeakerIds = useMemo(
    () =>
      hasDeployedCrew
        ? [...HQ_RADIO_SPEAKER_IDS]
        : [...HQ_RADIO_SPEAKER_IDS, ...deployedLivingCharacterIds],
    [deployedLivingCharacterIds, hasDeployedCrew],
  );

  useRoundReset(round, () => {
    barkStore.getState().resetBarks();
  });

  useRadioBarkTriggers({
    active,
    round,
    isRadioBusy,
    availableSpeakerIds: radioSpeakerIds,
  });
  useSquadBarkTriggers({
    active,
    round,
    isRadioBusy,
    activeCharacterId,
    availableCharacterIds: deployedLivingCharacterIds,
  });
  useSquadBanterTriggers({
    active,
    round,
    isRadioBusy,
    availableCharacterIds: deployedLivingCharacterIds,
  });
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
