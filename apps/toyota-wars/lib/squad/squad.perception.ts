import * as THREE from "three";
import {
  COMBAT_CONFIG,
  type HealthMap,
  type PotentialTarget,
} from "@toyota/combat";
import type { Obstacle } from "@/lib/movement/movement.types";
import { canObserveTarget } from "../agents/vision.sense";
import { visionProfileForWeapon } from "../agents/vision.config";
import type { Unit } from "./squad.registry";

export type SquadContact = {
  position: THREE.Vector3;
  lastSeenAt: number;
  expiresAt: number;
};

export type UpdateSquadContactsInput = {
  observers: readonly Unit[];
  targets: readonly Unit[];
  health: HealthMap;
  contacts: Map<string, SquadContact>;
  obstacles: readonly Obstacle[];
  now: number;
  out?: PotentialTarget[];
};

const targetIdsScratch = new Set<string>();

export function updateSquadContacts({
  observers,
  targets,
  health,
  contacts,
  obstacles,
  now,
  out,
}: UpdateSquadContactsInput): PotentialTarget[] {
  for (const observer of observers) {
    if ((health[observer.id] ?? COMBAT_CONFIG.MAX_HEALTH) <= 0) continue;
    const profile = visionProfileForWeapon(observer.loadout?.weapon);
    for (const target of targets) {
      if ((health[target.id] ?? COMBAT_CONFIG.MAX_HEALTH) <= 0) continue;
      if (
        !canObserveTarget({
          origin: observer.body.position,
          heading: observer.body.heading,
          targetPosition: target.position,
          profile,
          obstacles,
        })
      ) {
        continue;
      }

      const existing = contacts.get(target.id);
      if (existing) {
        existing.position.copy(target.position);
        existing.lastSeenAt = now;
        existing.expiresAt = now + profile.memoryMs;
      } else {
        contacts.set(target.id, {
          position: target.position.clone(),
          lastSeenAt: now,
          expiresAt: now + profile.memoryMs,
        });
      }
    }
  }

  targetIdsScratch.clear();
  for (let i = 0; i < targets.length; i += 1) {
    targetIdsScratch.add(targets[i].id);
  }
  const perceived: PotentialTarget[] = out ?? [];
  perceived.length = 0;
  for (const [id, contact] of contacts) {
    if (
      !targetIdsScratch.has(id) ||
      (health[id] ?? COMBAT_CONFIG.MAX_HEALTH) <= 0 ||
      contact.expiresAt <= now
    ) {
      contacts.delete(id);
      continue;
    }
    perceived.push({ id, position: contact.position });
  }
  return perceived;
}
