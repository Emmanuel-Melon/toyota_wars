"use client";

import { useEffect } from "react";
import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { useFx } from "@/store/fx/fx-selectors";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { playerHeadingRef, report, WEAPONS } from "@toyota/combat";
import { triggerCameraHitPunch } from "@/feature/camera/camera-punch";

const MAX_RANGE = 260; // metres
const MIN_RANGE = 2; // ignore point-blank self-shots
const AIM_THRESHOLD = 0.85; // ~31° incoming cone
const DIRECT_HIT_RADIUS_SQ = 5.5 * 5.5;
const HIT_ARC_FADE_MS = 600;
const WARN_ARC_FADE_MS = 750;

const _camForward = new THREE.Vector3();

function projectToCameraDots(
  camera: THREE.Camera,
  threatX: number,
  threatZ: number,
): { forwardDot: number; rightDot: number } {
  camera.getWorldDirection(_camForward);
  const fLen = Math.hypot(_camForward.x, _camForward.z);
  const fx = fLen > 1e-5 ? _camForward.x / fLen : 0;
  const fz = fLen > 1e-5 ? _camForward.z / fLen : 1;
  const tLen = Math.hypot(threatX, threatZ);
  if (tLen < 1e-5) return { forwardDot: 1, rightDot: 0 };
  const tx = threatX / tLen;
  const tz = threatZ / tLen;
  // Camera right in Three.js (+Y up): F x Up = (-fz, fx)
  return {
    forwardDot: tx * fx + tz * fz,
    rightDot: tx * -fz + tz * fx,
  };
}

/**
 * Feeds camera-relative enemy incoming fire & direct hit bearings into the
 * damage-warning HUD and triggers damped camera punch kicks on impact.
 * Must live inside <Canvas> (uses the frame loop + camera + player context).
 */
export function DamageWarningBridge() {
  const fx = useFx();
  const playerStoreApi = usePlayerStoreApi();
  const camera = useThree((state) => state.camera);

  // Track camera horizontal (XZ) heading every frame so screenAngle =
  // worldAngle - playerHeadingRef.current === atan2(rightDot, forwardDot).
  useGameFrame(() => {
    camera.getWorldDirection(_camForward);
    if (Math.hypot(_camForward.x, _camForward.z) > 1e-5) {
      playerHeadingRef.current = Math.atan2(-_camForward.x, _camForward.z);
    }
  }, "camera");

  useEffect(() => {
    // Incoming enemy shots aimed toward the player (suppression / near-miss arc)
    const offShot = fx.on("shot", ({ team, origin, direction }) => {
      if (team !== "enemy") return;

      const { playerBody, destroyed } = playerStoreApi.getState();
      if (destroyed) return;

      // Vector from player -> attacker
      const threatX = origin.x - playerBody.position.x;
      const threatZ = origin.z - playerBody.position.z;
      const distSq = threatX * threatX + threatZ * threatZ;
      if (distSq < MIN_RANGE * MIN_RANGE || distSq > MAX_RANGE * MAX_RANGE) {
        return;
      }

      const dist = Math.sqrt(distSq);
      // Unit vector from attacker -> player
      const toPlayerX = -threatX / dist;
      const toPlayerZ = -threatZ / dist;

      const dh = Math.hypot(direction.x, direction.z);
      if (dh < 0.01) return;
      const dxN = direction.x / dh;
      const dzN = direction.z / dh;

      const dot = toPlayerX * dxN + toPlayerZ * dzN;
      if (dot < AIM_THRESHOLD) return;

      const worldAngle = Math.atan2(-threatX, threatZ);
      const proximity = 1 - dist / MAX_RANGE;
      const aim = (dot - AIM_THRESHOLD) / (1 - AIM_THRESHOLD);
      const intensity = Math.max(
        0.34,
        Math.min(0.84, 0.36 + proximity * 0.32 + aim * 0.22),
      );

      report(worldAngle, intensity, WARN_ARC_FADE_MS);
    });

    // Direct hits on the player trigger a crimson 0.6s arc + damped camera punch
    const offImpact = fx.on("impact", ({ team, point, direction, weapon, part }) => {
      if (team !== "enemy" || part === "ground" || part === "rock") return;

      const { playerBody, destroyed } = playerStoreApi.getState();
      if (destroyed) return;

      const dx = point.x - playerBody.position.x;
      const dz = point.z - playerBody.position.z;
      if (dx * dx + dz * dz > DIRECT_HIT_RADIUS_SQ) return;

      const dh = Math.hypot(direction.x, direction.z);
      if (dh < 0.01) return;
      // Incoming projectile travelled along `direction`; attacker lies along `-direction`
      const threatX = -direction.x;
      const threatZ = -direction.z;
      const worldAngle = Math.atan2(-threatX, threatZ);
      report(worldAngle, 1.0, HIT_ARC_FADE_MS);

      const { forwardDot, rightDot } = projectToCameraDots(
        camera,
        threatX,
        threatZ,
      );
      const weaponDamage = WEAPONS[weapon]?.projectile.damage ?? 20;
      triggerCameraHitPunch(weaponDamage, rightDot, forwardDot);
    });

    // Nearby enemy rocket/blast detonations also kick the camera & flash directional arc
    const offExplosion = fx.on("explosion", ({ team, position, weapon }) => {
      if (team !== "enemy") return;

      const { playerBody, destroyed } = playerStoreApi.getState();
      if (destroyed) return;

      const spec = WEAPONS[weapon]?.explosion;
      const blastRadius = spec?.radius ?? 16;
      const threatX = position.x - playerBody.position.x;
      const threatZ = position.z - playerBody.position.z;
      const dist = Math.hypot(threatX, threatZ);
      if (dist > blastRadius) return;

      const worldAngle = Math.atan2(-threatX, threatZ);
      report(worldAngle, 1.0, HIT_ARC_FADE_MS);

      const { forwardDot, rightDot } = projectToCameraDots(
        camera,
        threatX,
        threatZ,
      );
      const falloff = 1 - dist / Math.max(1, blastRadius);
      const blastDamage = (spec?.damage ?? 75) * (0.35 + 0.65 * falloff);
      triggerCameraHitPunch(blastDamage, rightDot, forwardDot);
    });

    return () => {
      offShot?.();
      offImpact?.();
      offExplosion?.();
    };
  }, [camera, fx, playerStoreApi]);

  return null;
}
