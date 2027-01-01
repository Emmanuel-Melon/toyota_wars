"use client";

import React, { useMemo } from "react";
import charactersData from "@/data/world/characters.json";
import squadData from "@/data/world/squad.json";
import { useHudPeek } from "@/lib/hud/hud-peek";
import { InactiveSquadBanner } from "./InactiveSquadBanner";
import type { CharacterId, SquadMemberRuntimeState } from "./squad-hud.types";

interface SquadRosterHudProps {
  activeCharacterId: CharacterId;
  deployedCharacterIds?: readonly CharacterId[];
  memberStates?: Record<string, SquadMemberRuntimeState>;
  onSelectCharacter: (characterId: CharacterId) => void;
}

/**
 * Top-right tactical squad plates — displays deployed allied core squad members
 * only (the player's own vehicle hull lives in the dynamic bottom-center bar).
 */
export function SquadRosterHud({
  activeCharacterId,
  deployedCharacterIds,
  memberStates = {},
  onSelectCharacter,
}: SquadRosterHudProps) {
  const peeking = useHudPeek();

  const allies = useMemo(() => {
    const deployedSet = deployedCharacterIds
      ? new Set<string>(deployedCharacterIds)
      : null;
    return squadData.members
      .filter(
        (m) =>
          m.characterId !== activeCharacterId &&
          (!deployedSet || deployedSet.has(m.characterId)),
      )
      .map((member) => {
        const id = member.characterId as CharacterId;
        return {
          member,
          character: charactersData[id],
          runtime: memberStates[id],
        };
      });
  }, [activeCharacterId, deployedCharacterIds, memberStates]);

  if (allies.length === 0) return null;

  return (
    <div
      className="pointer-events-auto flex flex-col items-end gap-1.5 select-none"
      aria-label="Allied Squad"
    >
      {allies.map(({ member, character, runtime }) => (
        <InactiveSquadBanner
          key={member.characterId}
          member={member}
          character={character}
          runtime={runtime}
          expanded={peeking}
          onSelect={onSelectCharacter}
        />
      ))}
    </div>
  );
}
