// apps/toyota-wars/feature/terrain/components/plains-environment.config.ts
import { TIME_OF_DAY } from "@toyota/missions";

export type EnvironmentPreset = {
  background: string;
  zenithColor: string;
  midSkyColor: string;
  horizonSunColor: string;
  horizonAwayColor: string;
  sunGlowColor: string;
  sunGlowIntensity: number;
  mesaColor: string;
  fogColor: string;
  fogDensity: number;
  hemiSkyColor: string;
  hemiGroundColor: string;
  hemiIntensity: number;
  lightPosition: [number, number, number];
  lightIntensity: number;
  lightColor: string;
  sunPosition: [number, number, number];
};

export const ENVIRONMENT_PRESETS: Record<
  (typeof TIME_OF_DAY)[keyof typeof TIME_OF_DAY],
  EnvironmentPreset
> = {
  [TIME_OF_DAY.DAWN]: {
    background: "#d4a782",
    zenithColor: "#3d4e6b",
    midSkyColor: "#9c7474",
    horizonSunColor: "#f2b679",
    horizonAwayColor: "#c49370",
    sunGlowColor: "#ffe0b5",
    sunGlowIntensity: 0.95,
    mesaColor: "#9a7156",
    fogColor: "#d4a782",
    fogDensity: 0.00078,
    hemiSkyColor: "#7c89a6",
    hemiGroundColor: "#a6794d",
    hemiIntensity: 0.85,
    lightPosition: [-18, 6.2, 12],
    lightIntensity: 2.6,
    lightColor: "#ffd6a0",
    sunPosition: [-18, 6.2, 12],
  },
  [TIME_OF_DAY.DAY]: {
    background: "#d1bc98",
    zenithColor: "#4b79a8",
    midSkyColor: "#8faac2",
    horizonSunColor: "#e3c79e",
    horizonAwayColor: "#cbb28d",
    sunGlowColor: "#fff2cc",
    sunGlowIntensity: 0.65,
    mesaColor: "#a58e6c",
    fogColor: "#d1bc98",
    fogDensity: 0.00062,
    hemiSkyColor: "#9cb7d4",
    hemiGroundColor: "#ad895c",
    hemiIntensity: 0.95,
    lightPosition: [-18, 22, 12],
    lightIntensity: 3.0,
    lightColor: "#ffefc7",
    sunPosition: [-18, 22, 12],
  },
  [TIME_OF_DAY.DUSK]: {
    // Golden-hour / twilight desert palette aligned with desert tactical cover art
    background: "#b88662",
    zenithColor: "#4a3f55",
    midSkyColor: "#7d5b68",
    horizonSunColor: "#e89d5c",
    horizonAwayColor: "#a9785d",
    sunGlowColor: "#ffd29d",
    sunGlowIntensity: 1.0,
    mesaColor: "#8b634b",
    fogColor: "#b88662",
    fogDensity: 0.00082,
    hemiSkyColor: "#6b5b7b",
    hemiGroundColor: "#9c6f44",
    hemiIntensity: 0.85,
    // ~17.5° elevation for low-angle raking sunlight & dramatic vehicle shadows
    lightPosition: [18, 6.8, -12],
    lightIntensity: 2.8,
    lightColor: "#ffd29d",
    sunPosition: [18, 6.8, -12],
  },
  [TIME_OF_DAY.NIGHT]: {
    background: "#101726",
    zenithColor: "#070b16",
    midSkyColor: "#10182b",
    horizonSunColor: "#24304a",
    horizonAwayColor: "#131b2c",
    sunGlowColor: "#9eb8ff",
    sunGlowIntensity: 0.25,
    mesaColor: "#151c2a",
    fogColor: "#101726",
    fogDensity: 0.00092,
    hemiSkyColor: "#24324d",
    hemiGroundColor: "#1c1814",
    hemiIntensity: 0.45,
    lightPosition: [-12, 18, 8],
    lightIntensity: 0.75,
    lightColor: "#9ab4ff",
    sunPosition: [-12, 18, 8],
  },
};
