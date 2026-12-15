"use client";

import React, { useMemo } from "react";
import charactersData from "@/data/world/characters.json";
import squadData from "@/data/world/squad.json";
import { ActiveSquadBanner } from "./ActiveSquadBanner";
import { InactiveSquadBanner } from "./InactiveSquadBanner";
import type {
  CharacterId,
  SquadMemberRuntimeState,
} from "./squad-hud.types";

interface SquadRosterHudProps {
  activeCharacterId: CharacterId;
  memberStates?: Record<string, SquadMemberRuntimeState>;
  onSelectCharacter: (characterId: CharacterId) => void;
}

export function SquadRosterHud({
  activeCharacterId,
  memberStates = {},
  onSelectCharacter,
}: SquadRosterHudProps) {
  const orderedRoster = useMemo(() => {
    const active =
      squadData.members.find((m) => m.characterId === activeCharacterId) ??
      squadData.members[0];

    const others = squadData.members.filter(
      (m) => m.characterId !== active.characterId
    );

    return [active, ...others].map((member) => {
      const id = member.characterId as CharacterId;
      return {
        member,
        character: charactersData[id],
        runtime: memberStates[id],
        isActive: id === active.characterId,
      };
    });
  }, [activeCharacterId, memberStates]);

  return (
    <div
      className="pointer-events-auto flex items-start gap-2.5 select-none"
      aria-label="Squad Roster"
    >
      {orderedRoster.map(({ member, character, runtime, isActive }) =>
        isActive ? (
          <div key={member.characterId} className="mr-0.5">
            <ActiveSquadBanner
              member={member}
              character={character}
              runtime={runtime}
            />
          </div>
        ) : (
          <InactiveSquadBanner
            key={member.characterId}
            member={member}
            character={character}
            runtime={runtime}
            onSelect={onSelectCharacter}
          />
        )
      )}
    </div>
  );
}