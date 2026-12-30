"use client";

import { useEffect, useMemo, useRef } from "react";
import {
  BufferGeometry,
  CylinderGeometry,
  Float32BufferAttribute,
  LineBasicMaterial,
  MeshBasicMaterial,
  RingGeometry,
} from "three";
import type * as THREE from "three";
import { useGameFrame } from "@/render-loop";
import { useArenaRuntime } from "@/store/arena/arena-selectors";
import { useBattle } from "@/store/battle/battle-selectors";

export type MapMarkerKind = "move" | "target" | "recon";

type MarkerStyle = {
  color: string;
  accentColor: string;
  ringOpacity: number;
  beamOpacity: number;
  beamHeight: number;
  radius: number;
};

const STYLES: Record<MapMarkerKind, MarkerStyle> = {
  move: {
    color: "#4fd1c5",
    accentColor: "#99f6e4",
    ringOpacity: 0.9,
    beamOpacity: 0.28,
    beamHeight: 10,
    radius: 2.5,
  },
  target: {
    color: "#ff7a3d",
    accentColor: "#fbbf24",
    ringOpacity: 0.92,
    beamOpacity: 0.34,
    beamHeight: 11,
    radius: 2.6,
  },
  recon: {
    color: "#ffd166",
    accentColor: "#fef08a",
    ringOpacity: 0.95,
    beamOpacity: 0.35,
    beamHeight: 12.5,
    radius: 2.75,
  },
};

const OUTER_RING_GEOMETRY = new RingGeometry(2.35, 2.6, 48);
const PULSE_RING_GEOMETRY = new RingGeometry(2.45, 2.7, 48);
const BEAM_GEOMETRY = new CylinderGeometry(0.055, 0.055, 1, 8);
const CENTER_PIP_GEOMETRY = new CylinderGeometry(0.18, 0.18, 0.08, 12);

/**
 * Builds XZ-plane LineSegments for 4 corner brackets + 4 cardinal crosshair ticks
 * modeled after the DroneRoamReticle / SceneReticle targeting brackets.
 */
function createReticleLinesGeometry(radius: number): BufferGeometry {
  const inner = radius * 0.72;
  const bracketLen = radius * 0.28;
  const tickInner = radius * 0.88;
  const tickOuter = radius * 1.16;

  const segments: number[] = [];
  const pushSeg = (x1: number, z1: number, x2: number, z2: number) => {
    segments.push(x1, 0, z1, x2, 0, z2);
  };

  // Four corner brackets (top-left, top-right, bottom-right, bottom-left in XZ)
  pushSeg(-inner, -inner, -inner + bracketLen, -inner);
  pushSeg(-inner, -inner, -inner, -inner + bracketLen);

  pushSeg(inner, -inner, inner - bracketLen, -inner);
  pushSeg(inner, -inner, inner, -inner + bracketLen);

  pushSeg(inner, inner, inner - bracketLen, inner);
  pushSeg(inner, inner, inner, inner - bracketLen);

  pushSeg(-inner, inner, -inner + bracketLen, inner);
  pushSeg(-inner, inner, -inner, inner - bracketLen);

  // Four cardinal ticks (N, S, E, W)
  pushSeg(0, -tickOuter, 0, -tickInner);
  pushSeg(0, tickInner, 0, tickOuter);
  pushSeg(tickInner, 0, tickOuter, 0);
  pushSeg(-tickOuter, 0, -tickInner, 0);

  const geometry = new BufferGeometry();
  geometry.setAttribute("position", new Float32BufferAttribute(segments, 3));
  return geometry;
}

const DEPLOY_DURATION_SEC = 0.35;
const PULSE_PERIOD_SEC = 1.6;

export function MapMarker({
  kind,
  point,
  targetId,
}: {
  kind: MapMarkerKind;
  point?: { x: number; z: number } | null;
  targetId?: string | null;
}) {
  const arena = useArenaRuntime();
  const { registry } = useBattle();

  const markerRef = useRef<THREE.Group>(null);
  const reticleGroupRef = useRef<THREE.Group>(null);
  const pulseRingRef = useRef<THREE.Mesh>(null);
  const beamRef = useRef<THREE.Mesh>(null);
  const deployElapsedRef = useRef(0);
  const prevElapsedRef = useRef<number | null>(null);
  const anchorKeyRef = useRef<string>("");

  const style = STYLES[kind];
  const anchorKey = `${kind}:${targetId ?? ""}:${point ? `${point.x.toFixed(2)},${point.z.toFixed(2)}` : ""}`;

  if (anchorKey !== anchorKeyRef.current) {
    anchorKeyRef.current = anchorKey;
    deployElapsedRef.current = 0;
  }

  const {
    reticleGeometry,
    reticleMaterial,
    outerRingMaterial,
    pulseRingMaterial,
    beamMaterial,
    pipMaterial,
  } = useMemo(() => {
    const rGeom = createReticleLinesGeometry(style.radius);
    const rMat = new LineBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: 0.95,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const oMat = new MeshBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: style.ringOpacity,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const pMat = new MeshBasicMaterial({
      color: style.accentColor,
      transparent: true,
      opacity: style.ringOpacity * 0.75,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const bMat = new MeshBasicMaterial({
      color: style.color,
      transparent: true,
      opacity: style.beamOpacity,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });
    const cMat = new MeshBasicMaterial({
      color: style.accentColor,
      transparent: true,
      opacity: 0.95,
      toneMapped: false,
      depthWrite: false,
      depthTest: false,
      fog: false,
    });

    return {
      reticleGeometry: rGeom,
      reticleMaterial: rMat,
      outerRingMaterial: oMat,
      pulseRingMaterial: pMat,
      beamMaterial: bMat,
      pipMaterial: cMat,
    };
  }, [
    style.accentColor,
    style.beamOpacity,
    style.color,
    style.radius,
    style.ringOpacity,
  ]);

  useEffect(() => {
    return () => {
      reticleGeometry.dispose();
      reticleMaterial.dispose();
      outerRingMaterial.dispose();
      pulseRingMaterial.dispose();
      beamMaterial.dispose();
      pipMaterial.dispose();
    };
  }, [
    beamMaterial,
    outerRingMaterial,
    pipMaterial,
    pulseRingMaterial,
    reticleGeometry,
    reticleMaterial,
  ]);

  useGameFrame(({ clock }) => {
    const marker = markerRef.current;
    if (!marker) return;

    const tracked = targetId ? registry.get(targetId) : undefined;
    if (!tracked && !point) return;

    const x = tracked?.position.x ?? point?.x ?? 0;
    const z = tracked?.position.z ?? point?.z ?? 0;
    const y = tracked?.position.y ?? arena.terrain.getHeight(x, z);
    marker.position.set(x, y, z);

    const elapsed = clock.elapsedTime;
    const rawDelta =
      prevElapsedRef.current === null
        ? 0
        : Math.max(0, elapsed - prevElapsedRef.current);
    prevElapsedRef.current = elapsed;

    // 1. Deploy / spawn animation (eased out scale + beam rise)
    deployElapsedRef.current = Math.min(
      DEPLOY_DURATION_SEC,
      deployElapsedRef.current + Math.min(rawDelta, 0.05),
    );
    const rawT = deployElapsedRef.current / DEPLOY_DURATION_SEC;
    const easedDeploy = 1 - Math.pow(1 - rawT, 3);

    const breathe = 1 + Math.sin(elapsed * 3.5) * 0.045;
    marker.scale.setScalar((0.35 + 0.65 * easedDeploy) * breathe);

    if (beamRef.current) {
      const currentHeight = style.beamHeight * easedDeploy;
      beamRef.current.scale.set(1, Math.max(0.001, currentHeight), 1);
      beamRef.current.position.y = currentHeight / 2;
      beamMaterial.opacity = style.beamOpacity * easedDeploy;
    }

    if (reticleGroupRef.current) {
      if (kind === "recon") {
        reticleGroupRef.current.rotation.y = elapsed * 0.45;
      } else if (kind === "target") {
        reticleGroupRef.current.rotation.y = Math.sin(elapsed * 2) * 0.08;
      } else {
        reticleGroupRef.current.rotation.y = 0;
      }
    }

    // 2. Continuous map pulse wave (expanding ring + fading opacity)
    if (pulseRingRef.current) {
      const pulsePhase = (elapsed % PULSE_PERIOD_SEC) / PULSE_PERIOD_SEC;
      const pulseScale = 0.85 + pulsePhase * 0.65;
      const pulseFade = Math.pow(1 - pulsePhase, 1.6);
      pulseRingRef.current.scale.setScalar(pulseScale);
      pulseRingMaterial.opacity =
        style.ringOpacity * 0.75 * pulseFade * easedDeploy;
    }

    outerRingMaterial.opacity =
      style.ringOpacity * (0.82 + 0.18 * Math.sin(elapsed * 5)) * easedDeploy;
    reticleMaterial.opacity = 0.95 * easedDeploy;
    pipMaterial.opacity = (0.75 + 0.25 * Math.sin(elapsed * 8)) * easedDeploy;
  }, "presentation");

  if (!point && !targetId) return null;

  return (
    <group ref={markerRef}>
      <group ref={reticleGroupRef} position={[0, 0.08, 0]}>
        <lineSegments
          geometry={reticleGeometry}
          material={reticleMaterial}
          renderOrder={12}
        />

        <mesh
          rotation-x={-Math.PI / 2}
          renderOrder={12}
          geometry={OUTER_RING_GEOMETRY}
          material={outerRingMaterial}
        />

        <mesh
          ref={pulseRingRef}
          rotation-x={-Math.PI / 2}
          renderOrder={12}
          geometry={PULSE_RING_GEOMETRY}
          material={pulseRingMaterial}
        />

        <mesh
          renderOrder={12}
          geometry={CENTER_PIP_GEOMETRY}
          material={pipMaterial}
        />
      </group>

      <mesh
        ref={beamRef}
        position={[0, style.beamHeight / 2, 0]}
        scale={[1, style.beamHeight, 1]}
        renderOrder={12}
        geometry={BEAM_GEOMETRY}
        material={beamMaterial}
      />
    </group>
  );
}
