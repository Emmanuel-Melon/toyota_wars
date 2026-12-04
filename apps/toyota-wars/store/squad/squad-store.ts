// apps/toyota-wars/store/squad-store.ts
import type { RefObject } from "react";
import { createStore } from "zustand/vanilla";
import type * as THREE from "three";
import type { Obstacle } from "@/lib/movement/movement.types";
import type { Team } from "@toyota/combat";
import type { SquadContact } from "@/lib/squad/squad.perception";
import type { SquadOrderContext } from "@/lib/squad/squad.types";

export interface SquadState {
  team: Team;
  obstacles: readonly Obstacle[];
  targetPositionsRef?: RefObject<Map<string, THREE.Vector3>> | null;
  targetIdsRef?: RefObject<Map<string, string>> | null;
  contactsRef?: RefObject<Map<string, SquadContact>> | null;
  squadOrdersRef?: RefObject<Map<string, SquadOrderContext>> | null;
  retreatOnDamage: boolean;
  attackMode: boolean;
}

export interface SquadStoreState extends SquadState {
  syncSquadState: (next: SquadState) => void;
}

export function createSquadStore(initialState: SquadState) {
  return createStore<SquadStoreState>()((set) => ({
    ...initialState,
    syncSquadState: (next) => set(next),
  }));
}
