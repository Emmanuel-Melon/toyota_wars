"use client";

import { SquadRosterHud } from "./SquadRosterHud";
import { useSquadRoster } from "./use-squad-roster";

export function SquadHudBridge() {
  const { activeCharacterId, memberStates, onSelectCharacter } =
    useSquadRoster();

  return (
    <SquadRosterHud
      activeCharacterId={activeCharacterId}
      memberStates={memberStates}
      onSelectCharacter={onSelectCharacter}
    />
  );
}
