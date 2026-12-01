// apps/toyota-wars/store/store.types.ts
import type { ReactNode } from "react";
import type { StoreApi } from "zustand/vanilla";

/** Runtime contract required by the store infrastructure */
export interface RunnerAdapter<TSnapshot extends object> {
  getSnapshot: () => TSnapshot;
  subscribe: (listener: () => void) => () => void;
  update?: (dt: number) => void;
}

/** Actions added to a feature store */
export type StoreActions = Record<string, unknown>;

/** State exposed by a runner-backed store */
export type RunnerStoreState<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
> = TSnapshot &
  TActions & {
    runner: TRunner;
    syncSnapshot: () => void;
    updateRunner: (dt: number) => void;
  };

/** Store API for a runner-backed store */
export type RunnerStoreApi<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
> = StoreApi<RunnerStoreState<TRunner, TSnapshot, TActions>>;

/** Factory used to construct a runner-backed store */
export type RunnerStoreFactory<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
> = (
  runner: TRunner,
) => RunnerStoreApi<TRunner, TSnapshot, TActions>;

/** Props shared by runner store providers */
export interface RunnerStoreProviderProps<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
> {
  runner: TRunner;
  createStoreFn: RunnerStoreFactory<TRunner, TSnapshot, TActions>;
  children: ReactNode;
}

/** Configuration for creating a runner-backed store */
export interface CreateRunnerStoreOptions<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
> {
  maxDelta?: number;
  actions?: (
    set: RunnerStoreApi<TRunner, TSnapshot, TActions>["setState"],
    get: RunnerStoreApi<TRunner, TSnapshot, TActions>["getState"],
  ) => TActions;
}

/** Internal properties used by runner store infrastructure */
export interface RunnerStoreInternals {
  runner: unknown;
  syncSnapshot: () => void;
  updateRunner: (dt: number) => void;
}
