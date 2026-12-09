import type { FlowScript } from "@/lib/mission-flow/mission-flow.types";
import { loadMissionData } from "../mission-data";
import type { GameMissionBundle } from "../../missions.registry";
import {
  FIRST_CONTACT_EXIT_DRONE_TASK_ID,
  FIRST_CONTACT_FLOW_ID,
  FIRST_CONTACT_RECON_TASK_ID,
} from "./ids";
import {
  briefingCutscene,
  commandWarningCutscene,
  coordinatesConfirmedCutscene,
  enemyApproachCutscene,
} from "./cutscenes";

export const firstContact = loadMissionData("first-contact");

const scoutPoints = firstContact.squads.find((squad) => squad.id === "scouts")
  ?.spawnPoints ?? [{ x: 0, z: -200 }];
const reconTarget = {
  x: scoutPoints.reduce((sum, point) => sum + point.x, 0) / scoutPoints.length,
  z: scoutPoints.reduce((sum, point) => sum + point.z, 0) / scoutPoints.length,
};

export const flow: FlowScript = {
  id: FIRST_CONTACT_FLOW_ID,
  steps: [
    briefingCutscene,
    {
      type: "task",
      id: FIRST_CONTACT_RECON_TASK_ID,
      title: "RECONNAISSANCE",
      caption: "Locate the enemy patrol.",
      objective: "Use drone recon and mark enemy coordinates",
      hint: "Press V to activate drone. Rotate with R, then press M over the contact area to mark and report coordinates.",
      task: {
        kind: "drone-recon-confirm",
        target: reconTarget,
        radius: 140,
      },
    },
    {
      type: "task",
      id: FIRST_CONTACT_EXIT_DRONE_TASK_ID,
      title: "RECONNAISSANCE",
      caption: "Coordinates marked. Return to vehicle control.",
      objective: "Exit drone mode",
      hint: "Press V to exit drone mode and return to your vehicle.",
      task: {
        kind: "exit-drone",
      },
    },
    coordinatesConfirmedCutscene,
    enemyApproachCutscene,
    commandWarningCutscene,
  ],
};

export const firstContactBundle: GameMissionBundle = {
  mission: firstContact,
  flow,
};
