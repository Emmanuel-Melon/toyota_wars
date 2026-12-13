import barkData from "@/data/dialog/barks.json";
import systemBarkData from "@/data/dialog/system-barks.json";
import {
  createBarkResolver,
  createSystemBarkResolver,
} from "./bark.resolver";

export * from "./barks.types";

export const barks = createBarkResolver({
  data: barkData,
  globalCooldownMs: 8000,
});

export const systemBarks = createSystemBarkResolver({
  data: systemBarkData,
  globalCooldownMs: 1500,
});