// apps/toyota-wars/store/missions/mission-store.ts
import type { MissionRunner, MissionSnapshot } from "@toyota/missions";
import type { RunnerStoreState } from "../store.types";
import { createRunnerStore } from "../runner-store";

import type { RunnerStoreApi } from "../store.types";

export type MissionStoreState = RunnerStoreState<
  MissionRunner,
  MissionSnapshot
>;
export type MissionStoreApi = RunnerStoreApi<MissionRunner, MissionSnapshot>;

export function createMissionStore(runner: MissionRunner): MissionStoreApi {
  return createRunnerStore<MissionRunner, MissionSnapshot>(runner, {
    maxDelta: 0.1,
  });
}
