"use client";

import { SquadRosterHud } from "./SquadRosterHud";
import { useSquadRoster } from "./use-squad-roster";

export function SquadHudBridge() {
  const {
    activeCharacterId,
    deployedCharacterIds,
    memberStates,
    onSelectCharacter,
  } = useSquadRoster();

  return (
    <SquadRosterHud
      activeCharacterId={activeCharacterId}
      deployedCharacterIds={deployedCharacterIds}
      memberStates={memberStates}
      onSelectCharacter={onSelectCharacter}
    />
  );
}
