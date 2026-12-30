import charactersData from "@/data/world/characters.json";
import squadData from "@/data/world/squad.json";

export type CharacterId = keyof typeof charactersData;
export type CharacterProfile = (typeof charactersData)[CharacterId];
export type SquadMember = (typeof squadData.members)[number];

export interface SquadMemberRuntimeState {
  characterId: CharacterId;
  healthRatio: number; // 0 to 1
  isDowned?: boolean;
  subBadge?: {
    portrait?: string;
    stance?: "moving" | "hold" | "engaging";
  };
}
