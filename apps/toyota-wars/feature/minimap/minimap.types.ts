import type { PlayerStoreState } from "@/store/player/player-store";
import type { ArenaRuntime } from "@/lib/map/arena";
import type { EnemyTarget, HealthMap } from "@toyota/combat";
import type { MissionObjective } from "@toyota/missions";
import type { ReconMark } from "@/store/combat/combat-store";

/** Snapshot read once per frame by the draw loop. */
export type MinimapState = {
  objective: MissionObjective | null;
  playerBody: PlayerStoreState["playerBody"];
  allyTargets: EnemyTarget[];
  enemies: EnemyTarget[];
  enemiesVisible: boolean;
  health: HealthMap;
  arena: ArenaRuntime;
  reconMarks: readonly ReconMark[];
};

/** World-space → canvas-space projection for the current frame. */
export type Projection = {
  size: number;
  scale: number;
  toX: (worldX: number) => number;
  toY: (worldZ: number) => number;
};

/** Everything a draw pass needs. Kept flat so passes stay one-liners. */
export type DrawContext = {
  ctx: CanvasRenderingContext2D;
  time: number;
  size: number;
  projection: Projection;
  state: MinimapState;
};
