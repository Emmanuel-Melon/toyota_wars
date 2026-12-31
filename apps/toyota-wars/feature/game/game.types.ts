import type { Dispatch, RefObject, SetStateAction } from "react";
import type { Team } from "@toyota/combat";
import type { CampaignSave } from "@/lib/campaign/campaign-progress";
import type { VehicleLoadout } from "@/lib/vehicles/vehicle.types";

export type GameMode = "menu" | "survival" | "playing" | "settings";

/** UI state + transitions. Returned by `useGameState`. */
export type GameState = {
  mode: GameMode;
  round: number;
  playerLoadout: VehicleLoadout;
  pendingMissionId: string | null;
  hasActiveRound: boolean;
  savedCampaign: CampaignSave | null;
  tutorialActive: boolean;
  tutorialStep: number;
  graphicsReady: boolean;
  shellRef: RefObject<HTMLElement | null>;

  setMode: Dispatch<SetStateAction<GameMode>>;
  setHasActiveRound: Dispatch<SetStateAction<boolean>>;

  startNewCampaign: () => void;
  continueCampaign: () => void;
  recordMissionComplete: (
    completedMissionId: string,
    nextMissionId: string | null,
  ) => void;
  openSurvival: () => void;
  clearPendingMission: () => void;
  restartRound: (missionId: string | null) => void;
  startTutorial: () => void;
  advanceTutorial: () => void;
  endTutorial: () => void;
  markGraphicsReady: () => void;
};

/** Resolved screen to render. Encodes the precedence rules from the
 *  original nested ternary — one place to reason about. */
export type GameScreen =
  | { kind: "failing" }
  | { kind: "mission-result" }
  | { kind: "game-over"; winner: Team }
  | { kind: "playing" }
  | { kind: "survival" }
  | { kind: "main-menu"; subMode: "menu" | "settings" };
