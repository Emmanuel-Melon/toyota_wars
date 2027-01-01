import { assertKnownCrew, MissionCatalogSchema } from "@toyota/missions";
import { PLAYER_SUPPORT_CHARACTER_IDS } from "../squad/player-squad";

import {
  applyMissionLayout,
  resolveMissionSpawnAnchors,
} from "../map/mission-layout";
import {
  cutTheHeadBundle,
  firstContactBundle,
  holdTheLineBundle,
  secureTheCrossroadsBundle,
  stopTheConvoyBundle,
  tutorialBundle,
  vipEscortBundle,
} from "./data";
import { assertMissionTemplates } from "./data/templates";
import { registerMission } from "./missions.registry";

const bundles = [
  tutorialBundle,
  firstContactBundle,
  holdTheLineBundle,
  cutTheHeadBundle,
  secureTheCrossroadsBundle,
  vipEscortBundle,
  stopTheConvoyBundle,
];

const missions = MissionCatalogSchema.parse(
  bundles.map((bundle) =>
    bundle.mission.arena?.layout === "authored"
      ? resolveMissionSpawnAnchors(bundle.mission)
      : applyMissionLayout(bundle.mission),
  ),
);

assertMissionTemplates(missions);
assertKnownCrew(missions, PLAYER_SUPPORT_CHARACTER_IDS);

missions.forEach((mission, index) => {
  const bundle = bundles[index];
  registerMission({
    mission,
    flow: bundle.flow,
    debrief: bundle.debrief,
    outro: bundle.outro,
    playerModel: bundle.playerModel,
    tutorial: bundle.tutorial,
  });
});
