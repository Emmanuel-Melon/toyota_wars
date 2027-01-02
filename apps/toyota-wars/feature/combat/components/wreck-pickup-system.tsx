"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import {
  partHealthRatio,
  projectPartHealth,
  VEHICLE_PARTS,
} from "@toyota/combat";
import { useDropDirector } from "@/store/battle/battle-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import {
  MAX_PICKUPS,
  REPAIR_HULL_FRACTION,
  type CollectedPickupInfo,
} from "@/lib/salvage/drop-director";
import { emitPickupFeedback } from "@/lib/salvage/pickup-feedback";
import { ProceduralAudio } from "@/lib/audio/audio.procedural";
import {
  GlbCrateVisualAdapter,
  PickupPulseRingPool,
} from "./pickup-visuals";

const SCRATCH_POS = new THREE.Vector3();

export function WreckPickupSystem() {
  const dropDirector = useDropDirector();
  const combatApi = useCombatStoreApi();
  const playerApi = usePlayerStoreApi();

  const visuals = useMemo(() => new GlbCrateVisualAdapter(), []);
  const pulseRings = useMemo(() => new PickupPulseRingPool(), []);
  const seenSeqs = useRef<Int32Array>(new Int32Array(MAX_PICKUPS));

  useEffect(() => {
    return () => {
      visuals.dispose();
      pulseRings.dispose();
    };
  }, [pulseRings, visuals]);

  useGameFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    pulseRings.step(dt);

    const {
      playerBody,
      reserveAmmo,
      playerMaxHealth,
      playerWeapon,
      refillAmmo,
      playerControlsLocked,
    } = playerApi.getState();

    const { health, partHealth, controlledUnitId, roster } =
      combatApi.getState();
    const playerHealth = health[controlledUnitId] ?? playerMaxHealth;
    const projectedParts = projectPartHealth(
      partHealth,
      controlledUnitId,
      playerMaxHealth,
    );
    const canCollectRepair =
      !playerControlsLocked &&
      (playerHealth < playerMaxHealth ||
        VEHICLE_PARTS.some(
          (part) =>
            partHealthRatio(projectedParts[part], part, playerMaxHealth) < 1,
        ));
    const canCollectAmmo =
      !playerControlsLocked &&
      reserveAmmo.current < playerWeapon.ammo.reserveCapacity;

    const handleCollected = (info: CollectedPickupInfo) => {
      visuals.despawn(info.slot);
      seenSeqs.current[info.slot] = 0;
      pulseRings.trigger(info.originX, info.originY, info.originZ, info.type);
      ProceduralAudio.playSalvagePickup(info.type);

      if (info.type === "ammo") {
        const added = refillAmmo(playerWeapon.ammo.pickupRefill);
        if (added > 0) {
          emitPickupFeedback(
            "ammo",
            `+${added} ${playerWeapon.label.toLowerCase()}`,
          );
        }
        return;
      }

      const healed = roster.healUnit(controlledUnitId, info.amount);
      if (healed > 0) {
        const pct = Math.max(
          1,
          Math.round(
            (healed / Math.max(1, playerMaxHealth)) * 100 ||
              REPAIR_HULL_FRACTION * 100,
          ),
        );
        emitPickupFeedback("repair", `+${pct}% hull`);
      }
    };

    dropDirector.step(
      dt,
      playerBody.position.x,
      playerBody.position.y,
      playerBody.position.z,
      canCollectAmmo,
      canCollectRepair,
      handleCollected,
    );

    // Sync world-space salvage visuals (zero allocations)
    const slots = dropDirector.slots;
    for (let i = 0; i < slots.length; i += 1) {
      const slot = slots[i];
      if (slot.state === "empty") {
        if (seenSeqs.current[i] !== 0) {
          seenSeqs.current[i] = 0;
          visuals.despawn(i);
        }
        continue;
      }
      SCRATCH_POS.set(slot.x, slot.y, slot.z);
      if (seenSeqs.current[i] !== slot.seq) {
        seenSeqs.current[i] = slot.seq;
        visuals.spawn(i, slot.type, SCRATCH_POS);
      } else {
        visuals.update(i, SCRATCH_POS, slot.scale, slot.alpha);
      }
    }
  }, "postSimSync");

  return (
    <>
      <primitive object={visuals.object} />
      <primitive object={pulseRings.group} />
    </>
  );
}
