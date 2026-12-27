import * as THREE from "three";
import type { PerfSceneBreakdown, PerfSceneGroup } from "./perf-metrics";

/**
 * Debug-only estimate of where draw calls and triangles come from.
 *
 * Mirrors three's own culling rules: visible objects, `frustumCulled` sphere
 * test against the camera, and for the shadow pass `castShadow` + the light's
 * shadow frustum. Objects are grouped by their nearest named ancestor, so
 * `<group name="env:trees">` wrappers make the report readable.
 */

const MAX_GROUPS = 40;
const MAX_NAME_DEPTH = 32;

const cameraFrustum = new THREE.Frustum();
const projScreen = new THREE.Matrix4();

type Drawable = THREE.Object3D & {
  geometry: THREE.BufferGeometry;
  material: THREE.Material | THREE.Material[];
};

type ShadowLight = THREE.Light & { shadow: THREE.LightShadow };

function isDrawable(object: THREE.Object3D): object is Drawable {
  const candidate = object as Partial<Drawable> & {
    isMesh?: boolean;
    isLine?: boolean;
    isPoints?: boolean;
  };
  return (
    (candidate.isMesh === true ||
      candidate.isLine === true ||
      candidate.isPoints === true) &&
    candidate.geometry !== undefined &&
    candidate.material !== undefined
  );
}

function isShadowLight(object: THREE.Object3D): object is ShadowLight {
  const light = object as Partial<ShadowLight> & { isLight?: boolean };
  return (
    light.isLight === true && light.castShadow === true && !!light.shadow
  );
}

function elementCount(geometry: THREE.BufferGeometry): number {
  const index = geometry.index;
  const position = geometry.getAttribute("position");
  const base = index ? index.count : position ? position.count : 0;
  const start = Math.max(0, geometry.drawRange.start);
  const end = Math.min(base, start + geometry.drawRange.count);
  return Math.max(0, end - start);
}

function instanceCount(object: Drawable): number {
  const instanced = object as Partial<THREE.InstancedMesh>;
  if (instanced.isInstancedMesh) return instanced.count ?? 0;
  const geometry = object.geometry as Partial<THREE.InstancedBufferGeometry> & {
    _maxInstanceCount?: number;
  };
  if (geometry.isInstancedBufferGeometry) {
    const requested = geometry.instanceCount ?? 0;
    const max = geometry._maxInstanceCount ?? requested;
    return Number.isFinite(requested) ? Math.min(requested, max) : max;
  }
  return 1;
}

function callsPerDraw(object: Drawable): number {
  if (!Array.isArray(object.material)) return 1;
  const groups = object.geometry.groups;
  return groups.length > 0 ? groups.length : 0;
}

function trianglesPerDraw(object: Drawable): number {
  if (!(object as Partial<THREE.Mesh>).isMesh) return 0;
  return Math.floor(elementCount(object.geometry) / 3);
}

function groupName(object: Drawable): string {
  let node: THREE.Object3D | null = object;
  for (let depth = 0; node && depth < MAX_NAME_DEPTH; depth += 1) {
    if (node.name) return node.name;
    node = node.parent;
  }
  return `~${object.type}/${object.geometry.type}`;
}

function inFrustum(object: Drawable, frustum: THREE.Frustum): boolean {
  if (!object.frustumCulled) return true;
  return frustum.intersectsObject(object);
}

export function collectSceneBreakdown(
  scene: THREE.Scene,
  camera: THREE.Camera,
): PerfSceneBreakdown {
  projScreen.multiplyMatrices(
    camera.projectionMatrix,
    camera.matrixWorldInverse,
  );
  cameraFrustum.setFromProjectionMatrix(projScreen);

  const drawables: Drawable[] = [];
  const shadowFrustums: THREE.Frustum[] = [];
  scene.traverseVisible((object) => {
    if (isDrawable(object)) drawables.push(object);
    else if (isShadowLight(object)) {
      shadowFrustums.push(object.shadow.getFrustum());
    }
  });

  const groups = new Map<string, PerfSceneGroup>();
  let calls = 0;
  let triangles = 0;
  let shadowCalls = 0;
  let shadowTriangles = 0;
  let culledObjects = 0;

  for (const object of drawables) {
    const instances = instanceCount(object);
    const drawCalls = instances > 0 ? callsPerDraw(object) : 0;
    if (drawCalls === 0) continue;
    const drawTriangles = trianglesPerDraw(object) * instances;

    const visible = inFrustum(object, cameraFrustum);
    let shadowPasses = 0;
    if (object.castShadow) {
      for (const frustum of shadowFrustums) {
        if (inFrustum(object, frustum)) shadowPasses += 1;
      }
    }
    if (!visible && shadowPasses === 0) {
      culledObjects += 1;
      continue;
    }

    const name = groupName(object);
    let group = groups.get(name);
    if (!group) {
      group = {
        name,
        objects: 0,
        calls: 0,
        triangles: 0,
        shadowCalls: 0,
        shadowTriangles: 0,
      };
      groups.set(name, group);
    }

    group.objects += 1;
    if (visible) {
      group.calls += drawCalls;
      group.triangles += drawTriangles;
      calls += drawCalls;
      triangles += drawTriangles;
    }
    if (shadowPasses > 0) {
      group.shadowCalls += drawCalls * shadowPasses;
      group.shadowTriangles += drawTriangles * shadowPasses;
      shadowCalls += drawCalls * shadowPasses;
      shadowTriangles += drawTriangles * shadowPasses;
    }
  }

  const sorted = Array.from(groups.values())
    .sort(
      (a, b) =>
        b.calls + b.shadowCalls - (a.calls + a.shadowCalls) ||
        b.triangles + b.shadowTriangles - (a.triangles + a.shadowTriangles),
    )
    .slice(0, MAX_GROUPS);

  return {
    calls,
    triangles,
    shadowCalls,
    shadowTriangles,
    culledObjects,
    groups: sorted,
  };
}
