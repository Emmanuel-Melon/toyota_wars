// packages/models/src/environment/components/location-site.tsx
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Box3,
  BoxGeometry,
  CylinderGeometry,
  InstancedMesh,
  MeshStandardMaterial,
  Object3D,
  Sphere,
  Vector3,
} from "three";
import type { LocationSiteVisual } from "../types";
import {
  DEFAULT_STRUCTURES_MODEL_URL,
  loadStructurePackGltf,
  type LoadedStructurePack,
} from "./structures/structure-gltf";

const WOOD = "#5a4632";
const PLANK_COLOR = "#c9b58a";
const HARDWARE_COLOR = "#3d342a";

type SignBoardSpec = {
  y: number;
  yaw: number;
  length: number;
  height: number;
  thickness: number;
};

const SIGN_BOARDS: readonly SignBoardSpec[] = [
  {
    y: 2.82,
    yaw: 0.4 * Math.PI,
    length: 1.45,
    height: 0.28,
    thickness: 0.05,
  },
  {
    y: 2.38,
    yaw: -0.5 * Math.PI,
    length: 1.25,
    height: 0.26,
    thickness: 0.05,
  },
];

const DUMMY = new Object3D();

function setInstance(
  mesh: InstancedMesh | null,
  index: number,
  x: number,
  y: number,
  z: number,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
  rotationY = 0,
) {
  if (!mesh) return;
  DUMMY.position.set(x, y, z);
  DUMMY.rotation.set(0, rotationY, 0);
  DUMMY.scale.set(scaleX, scaleY, scaleZ);
  DUMMY.updateMatrix();
  mesh.setMatrixAt(index, DUMMY.matrix);
}

export function LocationSites({
  locations,
  structuresModelUrl = DEFAULT_STRUCTURES_MODEL_URL,
}: {
  locations: readonly LocationSiteVisual[];
  structuresModelUrl?: string;
}) {
  const [structurePack, setStructurePack] =
    useState<LoadedStructurePack | null>(null);

  useEffect(() => {
    let cancelled = false;
    setStructurePack(null);
    if (!structuresModelUrl) return undefined;

    loadStructurePackGltf(structuresModelUrl)
      .then((loaded) => {
        if (!cancelled) setStructurePack(loaded);
      })
      .catch(() => {
        if (!cancelled) setStructurePack(null);
      });

    return () => {
      cancelled = true;
    };
  }, [structuresModelUrl]);

  const crossroads = useMemo(
    () => locations.filter((loc) => loc.kind === "crossroads"),
    [locations],
  );
  const siteCount = crossroads.length;
  const boardCount = siteCount * SIGN_BOARDS.length;
  const glbSignpost = structurePack?.meshes.Signpost_Crossroads;
  const useGlbSignpost = Boolean(structurePack && glbSignpost);

  const geometries = useMemo(
    () => ({
      post: new CylinderGeometry(0.068, 0.095, 3.2, 10),
      cap: new CylinderGeometry(0.082, 0.072, 0.08, 10),
      baseCollar: new CylinderGeometry(0.12, 0.16, 0.14, 10),
      plank: new BoxGeometry(1, 1, 1),
      bracket: new BoxGeometry(0.14, 0.18, 0.11),
    }),
    [],
  );

  const materials = useMemo(
    () => ({
      post: new MeshStandardMaterial({
        color: WOOD,
        roughness: 0.9,
        metalness: 0.02,
      }),
      cap: new MeshStandardMaterial({
        color: HARDWARE_COLOR,
        roughness: 0.72,
        metalness: 0.25,
      }),
      baseCollar: new MeshStandardMaterial({
        color: "#6b5d4b",
        roughness: 0.96,
        metalness: 0.0,
      }),
      plank: new MeshStandardMaterial({
        color: PLANK_COLOR,
        roughness: 0.82,
        metalness: 0.02,
      }),
      bracket: new MeshStandardMaterial({
        color: HARDWARE_COLOR,
        roughness: 0.65,
        metalness: 0.35,
      }),
    }),
    [],
  );

  const glbRef = useRef<InstancedMesh | null>(null);
  const baseRef = useRef<InstancedMesh | null>(null);
  const postRef = useRef<InstancedMesh | null>(null);
  const capRef = useRef<InstancedMesh | null>(null);
  const plankRef = useRef<InstancedMesh | null>(null);
  const bracketRef = useRef<InstancedMesh | null>(null);

  useLayoutEffect(() => {
    const bounds = new Box3();
    const point = new Vector3();

    if (useGlbSignpost) {
      const mesh = glbRef.current;
      if (!mesh) return;
      for (let i = 0; i < crossroads.length; i += 1) {
        const location = crossroads[i];
        const [offsetX, offsetZ] = location.siteOffset ?? [0, 0];
        const x = location.x + offsetX;
        const z = location.z + offsetZ;
        bounds.expandByPoint(point.set(x, location.y, z));
        bounds.expandByPoint(point.set(x, location.y + 3.5, z));
        setInstance(mesh, i, x, location.y, z);
      }
      mesh.count = crossroads.length;
      if (mesh.count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        const sphere = bounds.expandByScalar(2).getBoundingSphere(new Sphere());
        if (!mesh.boundingSphere) {
          mesh.boundingSphere = sphere;
        } else {
          mesh.boundingSphere.copy(sphere);
        }
      }
      mesh.frustumCulled = true;
      return;
    }

    let boardIndex = 0;
    for (let i = 0; i < crossroads.length; i += 1) {
      const location = crossroads[i];
      const [offsetX, offsetZ] = location.siteOffset ?? [0, 0];
      const x = location.x + offsetX;
      const z = location.z + offsetZ;
      bounds.expandByPoint(point.set(x, location.y, z));
      bounds.expandByPoint(point.set(x, location.y + 3.5, z));
      setInstance(baseRef.current, i, x, location.y + 0.07, z);
      setInstance(postRef.current, i, x, location.y + 1.6, z);
      setInstance(capRef.current, i, x, location.y + 3.23, z);
      for (const board of SIGN_BOARDS) {
        const reachOffset = board.length * 0.42;
        const cos = Math.cos(board.yaw);
        const sin = Math.sin(board.yaw);
        setInstance(
          bracketRef.current,
          boardIndex,
          x + cos * 0.03,
          location.y + board.y,
          z + sin * 0.03,
          1,
          1,
          1,
          board.yaw,
        );
        setInstance(
          plankRef.current,
          boardIndex,
          x + cos * reachOffset,
          location.y + board.y,
          z + sin * reachOffset,
          board.length,
          board.height,
          board.thickness,
          board.yaw,
        );
        boardIndex += 1;
      }
    }
    const boundingSphere =
      crossroads.length > 0
        ? bounds.expandByScalar(2).getBoundingSphere(new Sphere())
        : null;
    [baseRef, postRef, capRef, plankRef, bracketRef].forEach((ref) => {
      const mesh = ref.current;
      if (!mesh) return;
      mesh.count =
        ref === plankRef || ref === bracketRef ? boardIndex : crossroads.length;
      if (mesh.count > 0) {
        mesh.instanceMatrix.needsUpdate = true;
        if (boundingSphere) {
          if (!mesh.boundingSphere) {
            mesh.boundingSphere = boundingSphere.clone();
          } else {
            mesh.boundingSphere.copy(boundingSphere);
          }
          mesh.frustumCulled = true;
        }
      } else {
        mesh.frustumCulled = true;
      }
    });
  }, [crossroads, useGlbSignpost]);

  useEffect(
    () => () => {
      Object.values(geometries).forEach((g) => g.dispose());
      Object.values(materials).forEach((m) => m.dispose());
    },
    [geometries, materials],
  );

  if (siteCount === 0) return null;

  if (structurePack && glbSignpost) {
    return (
      <instancedMesh
        key={`signpost-glb:${siteCount}`}
        ref={glbRef}
        args={[glbSignpost, structurePack.material, siteCount]}
        castShadow
        receiveShadow
      />
    );
  }

  return (
    <group>
      <instancedMesh
        key={`base:${siteCount}`}
        ref={baseRef}
        args={[geometries.baseCollar, materials.baseCollar, siteCount]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        key={`post:${siteCount}`}
        ref={postRef}
        args={[geometries.post, materials.post, siteCount]}
        castShadow
        receiveShadow
      />
      <instancedMesh
        key={`cap:${siteCount}`}
        ref={capRef}
        args={[geometries.cap, materials.cap, siteCount]}
        castShadow
      />
      <instancedMesh
        key={`bracket:${boardCount}`}
        ref={bracketRef}
        args={[geometries.bracket, materials.bracket, boardCount]}
        castShadow
      />
      <instancedMesh
        key={`plank:${boardCount}`}
        ref={plankRef}
        args={[geometries.plank, materials.plank, boardCount]}
        castShadow
        receiveShadow
      />
    </group>
  );
}

export function LocationSite({ location }: { location: LocationSiteVisual }) {
  const locations = useMemo(() => [location], [location]);
  return <LocationSites locations={locations} />;
}
