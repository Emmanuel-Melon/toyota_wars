"use client";

import { useThree } from "@react-three/fiber";
import * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { projectWorldToScreen, type ScreenPosition } from "@toyota/combat";
import { useDropDirector } from "@/store/battle/battle-selectors";
import { useCombatStoreApi } from "@/store/combat/combat-store-provider";
import { usePlayerStoreApi } from "@/store/player/player-store-provider";
import { MAX_PICKUPS } from "@/lib/salvage/drop-director";
import { AmmoSalvageIcon, RepairSalvageIcon } from "@/components/SalvageIcons";
import styles from "./wreck-markers.module.css";

const MAX_VISIBLE_DIST = 85;
const MID_VISIBLE_DIST = 45;
const NEAR_FADE_END = 6;
const NEAR_FADE_START = 3.5;
const RETICLE_OCCLUSION_PX = 120;
const MARKER_HEIGHT_OFFSET = 1.15;
const OFFSCREEN_MARGIN = 24;

const SLOT_INDICES = Array.from({ length: MAX_PICKUPS }, (_, i) => i);
const salvageMarkerElements: Array<HTMLDivElement | null> = new Array(
  MAX_PICKUPS,
).fill(null);

const scratchWorld = new THREE.Vector3();
const screenPos: ScreenPosition = { x: 0, y: 0, visible: false };

function smoothstep(edge0: number, edge1: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * 4 pooled DOM/SVG silhouette marker nodes mounted in the HUD overlay.
 * Updated imperatively in `WreckMarkers` via transform: translate3d(...) with
 * zero WebGL draw calls and zero per-frame React re-renders.
 */
export function SalvageMarkerLayer() {
  return (
    <div className={styles.layer} aria-hidden="true">
      {SLOT_INDICES.map((slot) => (
        <div
          key={slot}
          ref={(el) => {
            salvageMarkerElements[slot] = el;
          }}
          className={styles.marker}
          data-type="ammo"
          data-urgent="false"
        >
          <span className={styles.iconAmmo}>
            <AmmoSalvageIcon className="h-[17px] w-[17px]" />
          </span>
          <span className={styles.iconRepair}>
            <RepairSalvageIcon className="h-[17px] w-[17px]" />
          </span>
        </div>
      ))}
    </div>
  );
}

/**
 * Projects active DropDirector salvage slots onto the 4 pooled DOM markers
 * with 85m distance gating, gentle near-range bob, and <120px reticle fade.
 */
export function WreckMarkers() {
  const { camera, size } = useThree();
  const dropDirector = useDropDirector();
  const playerApi = usePlayerStoreApi();
  const combatApi = useCombatStoreApi();

  useGameFrame(() => {
    const {
      playerBody,
      playerAmmo,
      reserveAmmo,
      playerWeapon,
      playerMaxHealth,
      destroyed,
    } = playerApi.getState();

    if (destroyed) {
      for (let i = 0; i < MAX_PICKUPS; i += 1) {
        const el = salvageMarkerElements[i];
        if (el) el.style.display = "none";
      }
      return;
    }

    const { health, controlledUnitId } = combatApi.getState();
    const hpRatio =
      (health[controlledUnitId] ?? playerMaxHealth) /
      Math.max(1, playerMaxHealth);
    const totalAmmoCap = Math.max(
      1,
      playerWeapon.ammo.magSize + playerWeapon.ammo.reserveCapacity,
    );
    const ammoRatio = (playerAmmo.current + reserveAmmo.current) / totalAmmoCap;
    const lowHp = hpRatio < 0.4;
    const lowAmmo = ammoRatio < 0.25;

    const nowSec = performance.now() * 0.001;
    const centerX = size.width * 0.5;
    const centerY = size.height * 0.5;
    const slots = dropDirector.slots;

    camera.updateMatrixWorld();

    for (let i = 0; i < slots.length; i += 1) {
      const el = salvageMarkerElements[i];
      if (!el) continue;

      const slot = slots[i];
      if (slot.state !== "idle" || slot.alpha <= 0.01) {
        el.style.display = "none";
        continue;
      }

      const dx = slot.x - playerBody.position.x;
      const dz = slot.z - playerBody.position.z;
      const dist = Math.hypot(dx, dz);

      if (dist > MAX_VISIBLE_DIST) {
        el.style.display = "none";
        continue;
      }

      const bob =
        dist <= MID_VISIBLE_DIST
          ? Math.sin(nowSec * 2.6 + i * 1.7) * 0.16
          : 0;
      scratchWorld.set(slot.x, slot.y + MARKER_HEIGHT_OFFSET + bob, slot.z);

      projectWorldToScreen(
        scratchWorld,
        camera,
        size.width,
        size.height,
        screenPos,
      );

      if (
        !screenPos.visible ||
        screenPos.x < -OFFSCREEN_MARGIN ||
        screenPos.x > size.width + OFFSCREEN_MARGIN ||
        screenPos.y < -OFFSCREEN_MARGIN ||
        screenPos.y > size.height + OFFSCREEN_MARGIN
      ) {
        el.style.display = "none";
        continue;
      }

      // Distance opacity & scale gating
      let distOpacity: number;
      let scale: number;
      if (dist > MID_VISIBLE_DIST) {
        const farT =
          (dist - MID_VISIBLE_DIST) / (MAX_VISIBLE_DIST - MID_VISIBLE_DIST);
        distOpacity = 0.45 - farT * 0.2; // 0.45 -> 0.25
        scale = 0.75;
      } else if (dist < NEAR_FADE_END) {
        distOpacity = smoothstep(NEAR_FADE_START, NEAR_FADE_END, dist) * 0.95;
        scale = 0.85 + 0.15 * smoothstep(NEAR_FADE_START, NEAR_FADE_END, dist);
      } else {
        distOpacity = 0.95;
        scale = 1.0;
      }

      // Reticle occlusion fade (<120px from center crosshair drops to 0.15)
      const reticleDist = Math.hypot(
        screenPos.x - centerX,
        screenPos.y - centerY,
      );
      const reticleFactor =
        reticleDist < RETICLE_OCCLUSION_PX
          ? 0.15 + 0.85 * smoothstep(28, RETICLE_OCCLUSION_PX, reticleDist)
          : 1.0;

      const finalOpacity = distOpacity * reticleFactor * slot.alpha;
      if (finalOpacity <= 0.02) {
        el.style.display = "none";
        continue;
      }

      const urgent =
        (slot.type === "repair" && lowHp) || (slot.type === "ammo" && lowAmmo);
      if (el.dataset.type !== slot.type) el.dataset.type = slot.type;
      const urgentStr = urgent ? "true" : "false";
      if (el.dataset.urgent !== urgentStr) el.dataset.urgent = urgentStr;

      el.style.display = "flex";
      el.style.opacity = finalOpacity.toFixed(3);
      el.style.transform = `translate3d(${screenPos.x.toFixed(1)}px, ${screenPos.y.toFixed(1)}px, 0) scale(${scale.toFixed(2)})`;
    }
  }, "reticles");

  return null;
}
