// packages/models/src/static-batch.tsx
"use client";

import { useLayoutEffect, useRef, type ReactNode } from "react";
import {
  BufferGeometry,
  Color,
  Float32BufferAttribute,
  Group,
  Material,
  Matrix4,
  Mesh,
  Object3D,
} from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

export const STATIC_BATCH_SKIP = "staticBatchSkip";
export const STATIC_BATCH_NO_SHADOW = "staticBatchNoShadow";
export const STATIC_BATCH_COLOR = "staticBatchColor";
export const STATIC_BATCH_MATERIAL = "staticBatchMaterial";
const STATIC_BATCH_ROOT = "staticBatchRoot";

type Bucket = {
  material: Material;
  castShadow: boolean;
  receiveShadow: boolean;
  frustumCulled: boolean;
  renderOrder: number;
  geometries: BufferGeometry[];
  meshes: Map<Mesh, boolean>;
  forceMerge: boolean;
  hasVertexColors: boolean;
};

function addSolidVertexColor(geometry: BufferGeometry, color: Color): void {
  const count = geometry.attributes.position.count;
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i += 1) {
    colors[i * 3] = color.r;
    colors[i * 3 + 1] = color.g;
    colors[i * 3 + 2] = color.b;
  }
  geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
}

function attributeKey(geometry: BufferGeometry): string {
  return Object.keys(geometry.attributes)
    .sort()
    .map((name) => {
      const attribute = geometry.attributes[name];
      return `${name}:${attribute.itemSize}:${attribute.normalized ? 1 : 0}`;
    })
    .join("|");
}

function canBatch(mesh: Mesh): boolean {
  const geometry = mesh.geometry as BufferGeometry | undefined;
  if (!geometry?.attributes?.position) return false;
  if (Array.isArray(mesh.material) || !mesh.material) return false;
  if ((mesh as { isInstancedMesh?: boolean }).isInstancedMesh) return false;
  if ((mesh as { isSkinnedMesh?: boolean }).isSkinnedMesh) return false;
  if (Object.keys(geometry.morphAttributes).length > 0) return false;
  if (mesh.userData[STATIC_BATCH_SKIP]) return false;
  return true;
}

export function StaticBatch({
  children,
  batchKey,
}: {
  children: ReactNode;
  batchKey?: unknown;
}) {
  const groupRef = useRef<Group>(null);

  useLayoutEffect(() => {
    const group = groupRef.current;
    if (!group) return;

    group.updateWorldMatrix(true, true);
    const inverse = new Matrix4().copy(group.matrixWorld).invert();
    const relativeMatrix = new Matrix4();
    const scratchColor = new Color();
    const buckets = new Map<string, Bucket>();
    const mergedMeshes: Mesh[] = [];

    const walk = (object: Object3D, suppressShadow: boolean) => {
      if (object !== group) {
        if (!object.visible) return;
        if (object.userData[STATIC_BATCH_SKIP]) return;
        if (object.userData[STATIC_BATCH_ROOT]) return;
      }

      const noShadow =
        suppressShadow || Boolean(object.userData[STATIC_BATCH_NO_SHADOW]);

      const mesh = object as Mesh;
      if (mesh.isMesh && canBatch(mesh)) {
        const meshMaterial = mesh.material as Material;
        const geometry = (mesh.geometry as BufferGeometry).clone();
        relativeMatrix.multiplyMatrices(inverse, mesh.matrixWorld);
        geometry.applyMatrix4(relativeMatrix);

        const batchColor = (mesh.userData[STATIC_BATCH_COLOR] ??
          meshMaterial.userData?.[STATIC_BATCH_COLOR]) as string | undefined;
        const material = (mesh.userData[STATIC_BATCH_MATERIAL] ??
          meshMaterial.userData?.[STATIC_BATCH_MATERIAL] ??
          meshMaterial) as Material;
        const expectsVertexColors =
          Boolean(batchColor) ||
          Boolean(
            (material as { vertexColors?: boolean }).vertexColors,
          );
        if (batchColor) {
          scratchColor.set(batchColor);
          addSolidVertexColor(geometry, scratchColor);
        } else if (expectsVertexColors && !geometry.attributes.color) {
          scratchColor.setRGB(1, 1, 1);
          addSolidVertexColor(geometry, scratchColor);
        }

        const castShadow = noShadow ? false : mesh.castShadow;
        const key = [
          material.uuid,
          castShadow ? 1 : 0,
          mesh.frustumCulled ? 1 : 0,
          mesh.renderOrder,
          attributeKey(geometry),
        ].join(":");

        let bucket = buckets.get(key);
        if (!bucket) {
          bucket = {
            material,
            castShadow,
            receiveShadow: mesh.receiveShadow,
            frustumCulled: mesh.frustumCulled,
            renderOrder: mesh.renderOrder,
            geometries: [],
            meshes: new Map(),
            forceMerge: false,
            hasVertexColors: expectsVertexColors,
          };
          buckets.set(key, bucket);
        } else {
          bucket.receiveShadow ||= mesh.receiveShadow;
        }
        bucket.geometries.push(geometry);
        bucket.meshes.set(mesh, mesh.visible);
        if (batchColor || (noShadow && mesh.castShadow)) {
          bucket.forceMerge = true;
        }
      }

      for (const child of [...object.children]) walk(child, noShadow);
    };

    walk(group, false);

    for (const bucket of buckets.values()) {
      if (bucket.geometries.length < 2 && !bucket.forceMerge) {
        for (const geometry of bucket.geometries) geometry.dispose();
        continue;
      }
      const allIndexed = bucket.geometries.every((g) => Boolean(g.index));
      const someIndexed =
        !allIndexed && bucket.geometries.some((g) => Boolean(g.index));
      if (someIndexed) {
        for (let i = 0; i < bucket.geometries.length; i += 1) {
          const g = bucket.geometries[i];
          if (g.index) {
            const flat = g.toNonIndexed();
            g.dispose();
            bucket.geometries[i] = flat;
          }
        }
      }
      const merged = mergeGeometries(bucket.geometries, false);
      for (const geometry of bucket.geometries) geometry.dispose();
      if (!merged) continue;

      const mesh = new Mesh(merged, bucket.material);
      mesh.castShadow = bucket.castShadow;
      mesh.receiveShadow = bucket.receiveShadow;
      mesh.frustumCulled = bucket.frustumCulled;
      mesh.renderOrder = bucket.renderOrder;
      group.add(mesh);
      mergedMeshes.push(mesh);
      for (const source of bucket.meshes.keys()) source.visible = false;
    }

    return () => {
      for (const mesh of mergedMeshes) {
        group.remove(mesh);
        (mesh.geometry as BufferGeometry).dispose();
      }
      for (const bucket of buckets.values()) {
        for (const [mesh, visible] of bucket.meshes) mesh.visible = visible;
      }
    };
  }, [batchKey]);

  return (
    <group ref={groupRef} userData={{ [STATIC_BATCH_ROOT]: true }}>
      {children}
    </group>
  );
}
