// apps/toyota-wars/store/runner-store-provider.tsx
"use client";

import { useEffect } from "react";

import { createScopedStoreBinding } from "./scoped-store-provider";
import type {
  RunnerAdapter,
  RunnerStoreProviderProps,
  RunnerStoreState,
  StoreActions,
} from "./store.types";

export function createRunnerStoreBinding<
  TRunner extends RunnerAdapter<TSnapshot>,
  TSnapshot extends object,
  TActions extends StoreActions = {},
>(featureName: string) {
  type StoreState = RunnerStoreState<TRunner, TSnapshot, TActions>;
  const scoped = createScopedStoreBinding<StoreState>(featureName);

  function RunnerSubscriptionSync() {
    const storeApi = scoped.useStoreApi();

    useEffect(() => {
      const runner = storeApi.getState().runner;
      const unsubscribe = runner.subscribe(() => {
        storeApi.getState().syncSnapshot();
      });
      storeApi.getState().syncSnapshot();
      return unsubscribe;
    }, [storeApi]);

    return null;
  }

  function RunnerStoreProvider({
    runner,
    createStoreFn,
    children,
  }: RunnerStoreProviderProps<TRunner, TSnapshot, TActions>) {
    return (
      <scoped.ScopedStoreProvider createStoreFn={() => createStoreFn(runner)}>
        <RunnerSubscriptionSync />
        {children}
      </scoped.ScopedStoreProvider>
    );
  }

  function useRunner(): TRunner {
    return scoped.useSelector((state) => state.runner);
  }

  return {
    RunnerStoreProvider,
    useStoreApi: scoped.useStoreApi,
    useSelector: scoped.useSelector,
    useShallowSelector: scoped.useShallowSelector,
    useRunner,
  };
}
