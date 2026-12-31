"use client";

import { useEffect } from "react";
import { useGameFrame } from "@/render-loop";
import { useFx } from "@/store/fx/fx-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { playerHeadingRef, report } from "@toyota/combat";

const MAX_RANGE = 260; // metres
const MIN_RANGE = 2; // ignore point-blank self-shots
const AIM_THRESHOLD = 0.85; // ~31° incoming cone
const DIRECT_HIT_RADIUS_SQ = 5.5 * 5.5;

/**
 * Feeds enemy incoming fire & direct hit bearings into the damage-warning store.
 * Must live inside <Canvas> (uses the frame loop + player context).
 */
export function DamageWarningBridge() {
  const fx = useFx();
  const playerStoreApi = usePlayerStoreApi();

  // Track heading every frame so the HUD can rotate threat arcs smoothly.
  // KinematicTankBody.heading has forward = (sin h, cos h); playerHeadingRef
  // wants worldAngle = atan2(fwd.x, -fwd.z) = atan2(sin h, -cos h).
  useGameFrame(() => {
    const h = playerStoreApi.getState().playerBody.heading;
    playerHeadingRef.current = Math.atan2(Math.sin(h), -Math.cos(h));
  }, "postSimSync");

  useEffect(() => {
    // Incoming enemy shots aimed toward the player (suppression / near-miss arc)
    const offShot = fx.on("shot", ({ team, origin, direction }) => {
      if (team !== "enemy") return;

      const { playerBody, destroyed } = playerStoreApi.getState();
      if (destroyed) return;

      const dx = playerBody.position.x - origin.x;
      const dz = playerBody.position.z - origin.z;
      const distSq = dx * dx + dz * dz;
      if (distSq < MIN_RANGE * MIN_RANGE || distSq > MAX_RANGE * MAX_RANGE) {
        return;
      }

      const dist = Math.sqrt(distSq);
      const ux = dx / dist;
      const uz = dz / dist;

      const dh = Math.hypot(direction.x, direction.z);
      if (dh < 0.01) return;
      const dxN = direction.x / dh;
      const dzN = direction.z / dh;

      const dot = ux * dxN + uz * dzN;
      if (dot < AIM_THRESHOLD) return;

      const worldAngle = Math.atan2(-dx, dz);
      const proximity = 1 - dist / MAX_RANGE;
      const aim = (dot - AIM_THRESHOLD) / (1 - AIM_THRESHOLD);
      const intensity = Math.max(
        0.34,
        Math.min(0.84, 0.36 + proximity * 0.32 + aim * 0.22),
      );

      report(worldAngle, intensity, 950);
    });

    // Direct hits on/next to the player trigger a sharper crimson hit-confirm arc
    const offImpact = fx.on("impact", ({ team, point, direction }) => {
      if (team !== "enemy") return;

      const { playerBody, destroyed } = playerStoreApi.getState();
      if (destroyed) return;

      const dx = point.x - playerBody.position.x;
      const dz = point.z - playerBody.position.z;
      if (dx * dx + dz * dz > DIRECT_HIT_RADIUS_SQ) return;

      const dh = Math.hypot(direction.x, direction.z);
      if (dh < 0.01) return;
      // Incoming projectile travelled along `direction`; threat is along `-direction`
      const worldAngle = Math.atan2(-direction.x, direction.z);
      report(worldAngle, 1.0, 1300);
    });

    return () => {
      offShot?.();
      offImpact?.();
    };
  }, [fx, playerStoreApi]);

  return null;
}
