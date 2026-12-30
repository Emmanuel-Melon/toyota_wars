// packages/missions/src/missions.types.ts
import { z } from "zod";
import type { ObjectiveType } from "./missions.config";
import type {
  ArenaSchema,
  FailConditionSchema,
  InitialOrderSchema,
  MissionBaseSchema,
  MissionDirectorSchema,
  MissionRewardsSchema,
  MissionSchema,
  MissionWaveConfigSchema,
  MissionZoneSchema,
  ObjectiveSchema,
  PersonalitySchema,
  RoadConfigSchema,
  SpawnLayoutSchema,
  SpawnPointSchema,
  SpawnTriggerSchema,
  SquadSpawnAnchorSchema,
  SquadEffectSchema,
  SquadFireModeSchema,
  SquadFormationSchema,
  SquadSchema,
  SquadUnitSchema,
  TeamSchema,
  Vec2Schema,
} from "./missions.schema";

/** Types only (no runtime code), so importing this file never pulls in zod. */

// ── Primitives ──
export type Vec2 = z.infer<typeof Vec2Schema>;
export type SpawnPoint = z.infer<typeof SpawnPointSchema>;
export type MissionZone = z.infer<typeof MissionZoneSchema>;
export type Personality = z.infer<typeof PersonalitySchema>;
export type InitialOrder = z.infer<typeof InitialOrderSchema>;
export type Team = z.infer<typeof TeamSchema>;
export type SpawnLayout = z.infer<typeof SpawnLayoutSchema>;
export type SquadSpawnAnchor = z.infer<typeof SquadSpawnAnchorSchema>;
export type SquadFormation = z.infer<typeof SquadFormationSchema>;
export type SquadFireMode = z.infer<typeof SquadFireModeSchema>;

// ── Forces ──
export type SpawnTrigger = z.infer<typeof SpawnTriggerSchema>;
export type SquadTrigger = SpawnTrigger;
export type SquadUnit = z.infer<typeof SquadUnitSchema>;
export type Squad = z.infer<typeof SquadSchema>;
/** Parsed effect (all defaults applied). */
export type SquadEffect = z.infer<typeof SquadEffectSchema>;
/** Authoring shape of an effect (what mission files and presets write). */
export type SquadEffectInput = z.input<typeof SquadEffectSchema>;

// ── Objectives & fail conditions ──
export type Objective = z.infer<typeof ObjectiveSchema>;
export type ObjectiveOf<K extends ObjectiveType> = Extract<
  Objective,
  { type: K }
>;
export type FailCondition = z.infer<typeof FailConditionSchema>;

// ── Mission ──
export type RoadConfig = z.infer<typeof RoadConfigSchema>;
export type MissionArena = z.infer<typeof ArenaSchema>;
export type MissionWaveConfig = z.infer<typeof MissionWaveConfigSchema>;
export type MissionDirectorConfig = z.infer<typeof MissionDirectorSchema>;
export type MissionRewards = z.infer<typeof MissionRewardsSchema>;
export type Mission = z.infer<typeof MissionSchema>;
export type MissionInput = z.input<typeof MissionSchema>;

/**
 * Parsed-but-unrefined shape. Validation functions take this so the schema
 * (which calls them) doesn't depend on its own output type.
 */
export type MissionDraft = z.infer<typeof MissionBaseSchema>;
export type SquadDraft = MissionDraft["squads"][number];

export const missionIdSchema = z.string().min(1);
export type MissionId = z.infer<typeof missionIdSchema>;
