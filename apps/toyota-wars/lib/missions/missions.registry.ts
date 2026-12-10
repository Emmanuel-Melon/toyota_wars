import type { FlowScript } from "@/lib/cutscenes/cutscene.types";
import {
  createMissionsRegistry,
  type Mission,
  type MissionInput,
} from "@toyota/missions";

export type GameMissionEntry = {
  mission: Mission;
  flow?: FlowScript;
  debrief?: FlowScript;
  /** End-of-mission cinematic played on success; missions with an outro
   *  auto-advance to the next mission once it finishes. */
  outro?: FlowScript;
  tutorial?: boolean;
};

export type GameMissionBundle = {
  mission: MissionInput;
  flow?: FlowScript;
  debrief?: FlowScript;
  outro?: FlowScript;
  tutorial?: boolean;
};

export const missionRegistry = createMissionsRegistry<GameMissionEntry>();

export function registerMission(entry: GameMissionEntry): void {
  missionRegistry.register(entry.mission.id, entry);
}

export function getMission(id: string): Mission | undefined {
  return missionRegistry.get(id)?.mission;
}

export function requireMission(id: string): Mission {
  return missionRegistry.require(id).mission;
}

export function allMissions(): Mission[] {
  return missionRegistry.all().map((entry) => entry.mission);
}

export function allOrderedMissions(): Mission[] {
  return allMissions().sort((a, b) => a.order - b.order);
}

export function getMissionFlow(id: string): FlowScript | undefined {
  return missionRegistry.get(id)?.flow;
}

export function getMissionDebrief(id: string): FlowScript | undefined {
  return missionRegistry.get(id)?.debrief;
}

export function getMissionOutro(id: string): FlowScript | undefined {
  return missionRegistry.get(id)?.outro;
}

export function tutorialMissionId(): string {
  const tutorial = missionRegistry.all().find((entry) => entry.tutorial);
  if (!tutorial) {
    throw new Error("[missions] No tutorial mission registered.");
  }
  return tutorial.mission.id;
}
