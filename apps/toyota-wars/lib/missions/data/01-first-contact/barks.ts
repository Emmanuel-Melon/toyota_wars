// apps/toyota-wars/lib/missions/data/01-first-contact/barks.ts
import missionBarkData from "@/data/missions/01-first-contact/barks.json";
import { createBarkResolver } from "@/lib/dialog/bark.resolver";

export const firstContactBarks = createBarkResolver({
  data: missionBarkData,
  globalCooldownMs: 12000,
});
