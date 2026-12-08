// apps/toyota-wars/store/runner-store.ts
import { createStore } from "zustand/vanilla";

import type {
  RunnerAdapter,
  RunnerStoreState,
  CreateRunnerStoreOptions,
  StoreActions,
} from "./store.types";

export function createRunnerStore<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
>(
  runner: TRunner,
  options?: CreateRunnerStoreOptions<TRunner, TSnapshot, TActions>,
) {
  const maxDelta = options?.maxDelta ?? 0.1;

  return createStore<RunnerStoreState<TRunner, TSnapshot, TActions>>()(
    (set, get) => ({
      runner,
      ...runner.getSnapshot(),
      ...(options?.actions ? options.actions(set, get) : ({} as TActions)),

      syncSnapshot: () => {
        set(get().runner.getSnapshot());
      },

      updateRunner: (dt) => {
        get().runner.update?.(Math.min(dt, maxDelta));
      },
    }),
  );
}
