// apps/toyota-wars/lib/dialog/barks.ts
import barkData from "@/data/dialog/barks.json";
import { createBarkResolver } from "./bark.resolver";

export const barks = createBarkResolver({
  data: barkData,
  globalCooldownMs: 8000,
});
