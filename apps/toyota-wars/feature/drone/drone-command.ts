import * as THREE from "three";
import { projectWorldToScreen, type ScreenPosition } from "@toyota/combat";
import type { TerrainSampler } from "@/lib/map/map.terrain";

export type DroneCommandIntent = "auto" | "move" | "attack" | "type63" | "mark";

export type DroneCommandEnemy = {
  id: string;
  position: Readonly<THREE.Vector3>;
};

export type DroneCommandPoint = { x: number; z: number };

export type DroneCommand =
  | { kind: "target"; targetId: string; point: DroneCommandPoint }
  | { kind: "move"; point: DroneCommandPoint };

export type ResolveDroneCommandInput = {
  camera: THREE.Camera;
  width: number;
  height: number;
  screenX: number;
  screenY: number;
  intent: DroneCommandIntent;
  enemies: readonly DroneCommandEnemy[];
  terrain: TerrainSampler;
  bound: number;
  targetRadiusPx?: number;
  maxDistance?: number;
};

const screenPosition: ScreenPosition = { x: 0, y: 0, visible: false };
const cameraForward = new THREE.Vector3();
const raycaster = new THREE.Raycaster();
const ndc = new THREE.Vector2();

function clampToBound(value: number, bound: number): number {
  const limit = Math.max(1, bound - 1);
  return Math.min(limit, Math.max(-limit, value));
}

function pickEnemy({
  camera,
  width,
  height,
  screenX,
  screenY,
  enemies,
  targetRadiusPx = 32,
}: ResolveDroneCommandInput): DroneCommandEnemy | null {
  camera.updateMatrixWorld();
  camera.getWorldDirection(cameraForward);

  let best: DroneCommandEnemy | null = null;
  let bestDistanceSq = targetRadiusPx * targetRadiusPx;

  for (const enemy of enemies) {
    const toTarget = enemy.position.clone().sub(camera.position);
    if (toTarget.dot(cameraForward) <= 0) continue;

    projectWorldToScreen(enemy.position, camera, width, height, screenPosition);
    if (!screenPosition.visible) continue;

    const dx = screenPosition.x - screenX;
    const dy = screenPosition.y - screenY;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq > bestDistanceSq) continue;

    best = enemy;
    bestDistanceSq = distanceSq;
  }

  return best;
}

function pickGround({
  camera,
  width,
  height,
  screenX,
  screenY,
  terrain,
  bound,
  maxDistance = 4000,
}: ResolveDroneCommandInput): DroneCommandPoint | null {
  if (width <= 0 || height <= 0) return null;

  camera.updateMatrixWorld();
  ndc.set((screenX / width) * 2 - 1, -(screenY / height) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);

  const { origin, direction } = raycaster.ray;
  if (direction.y >= -0.0001) return null;

  const step = 4;
  let previousT = 0;

  for (let t = step; t <= maxDistance; t += step) {
    const x = origin.x + direction.x * t;
    const y = origin.y + direction.y * t;
    const z = origin.z + direction.z * t;

    if (y > terrain.getHeight(x, z)) {
      previousT = t;
      continue;
    }

    let low = previousT;
    let high = t;
    for (let i = 0; i < 12; i++) {
      const mid = (low + high) * 0.5;
      const midX = origin.x + direction.x * mid;
      const midY = origin.y + direction.y * mid;
      const midZ = origin.z + direction.z * mid;
      if (midY <= terrain.getHeight(midX, midZ)) {
        high = mid;
      } else {
        low = mid;
      }
    }

    return {
      x: clampToBound(origin.x + direction.x * high, bound),
      z: clampToBound(origin.z + direction.z * high, bound),
    };
  }

  return null;
}

export function resolveDroneCommand(
  input: ResolveDroneCommandInput,
): DroneCommand | null {
  if (input.intent === "mark") {
    const enemy = pickEnemy(input);
    if (enemy) {
      return {
        kind: "target",
        targetId: enemy.id,
        point: { x: enemy.position.x, z: enemy.position.z },
      };
    }
    const point = pickGround(input);
    return point ? { kind: "move", point } : null;
  }

  if (input.intent !== "move") {
    const enemy = pickEnemy(input);
    if (enemy) {
      return {
        kind: "target",
        targetId: enemy.id,
        point: { x: enemy.position.x, z: enemy.position.z },
      };
    }
    if (input.intent === "attack") return null;
  }

  const point = pickGround(input);
  return point ? { kind: "move", point } : null;
}
