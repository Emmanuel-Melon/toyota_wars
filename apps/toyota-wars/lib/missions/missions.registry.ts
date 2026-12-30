import type { FlowScript } from "@/lib/cutscenes/cutscene.types";
import {
  DEFAULT_PLAYER_LOADOUT,
  PLAYER_SELECTABLE_VEHICLE_MODEL_IDS,
  createVehicleLoadout,
} from "@/lib/vehicles/vehicle.config";
import type {
  VehicleLoadout,
  VehicleModelId,
} from "@/lib/vehicles/vehicle.types";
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
  /** Preassigned player vehicle for this operation; defaults to DEFAULT_PLAYER_LOADOUT. */
  playerModel?: VehicleModelId;
  tutorial?: boolean;
};

export type GameMissionBundle = {
  mission: MissionInput;
  flow?: FlowScript;
  debrief?: FlowScript;
  outro?: FlowScript;
  playerModel?: VehicleModelId;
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

export function campaignMissions(): Mission[] {
  const tutorialId = tutorialMissionId();
  return allOrderedMissions().filter((mission) => mission.id !== tutorialId);
}

export function firstCampaignMissionId(): string {
  const first = campaignMissions()[0];
  if (!first) {
    throw new Error("[missions] No campaign missions registered.");
  }
  return first.id;
}

export function getMissionPlayerLoadout(id: string): VehicleLoadout {
  const model = missionRegistry.get(id)?.playerModel;
  return model ? createVehicleLoadout(model) : DEFAULT_PLAYER_LOADOUT;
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

/**
 * Resolves a `?mission=` dev query parameter by:
 * - exact mission ID (e.g. `hold-the-line`, `tutorial`)
 * - 1-based campaign index (`1`..`N`, or `0` for tutorial)
 * - partial slug match (e.g. `convoy` -> `stop-the-convoy`)
 */
export function resolveDevMissionParam(raw: string): Mission | undefined {
  const normalized = raw.trim().toLowerCase();
  if (!normalized) return undefined;

  const exact = getMission(normalized);
  if (exact) return exact;

  if (/^\d+$/.test(normalized)) {
    const index = Number.parseInt(normalized, 10);
    if (index === 0) return getMission(tutorialMissionId());
    return campaignMissions()[index - 1];
  }

  return allOrderedMissions().find((mission) =>
    mission.id.toLowerCase().includes(normalized),
  );
}

/** Resolves an optional `?vehicle=` dev query parameter override. */
export function resolveDevVehicleParam(
  raw: string | null,
): VehicleLoadout | undefined {
  if (!raw) return undefined;
  const normalized = raw.trim().toLowerCase();
  const match = PLAYER_SELECTABLE_VEHICLE_MODEL_IDS.find(
    (id) => id === normalized,
  );
  return match ? createVehicleLoadout(match) : undefined;
}
