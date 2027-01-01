// apps/toyota-wars/feature/combat/components/health-bar.tsx
"use client";

import { useEffect, useMemo, useRef } from "react";
import { Billboard } from "@react-three/drei";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import type { Team } from "@toyota/combat";

/** Curved overhead tactical arc dimensions (world meters at base scale 1.0). */
const RADIUS = 1.65;
const SPAN = (74 * Math.PI) / 180;
const THICKNESS = 0.16;
const SEGMENTS = 48;
const TOP = Math.PI / 2;
const ARC_OFFSET_Y = -RADIUS;

const DAMAGE_LAG_HOLD_SEC = 0.32;
const HIT_FLASH_DURATION_SEC = 0.16;
const FADE_START_DIST = 190;
const FADE_END_DIST = 260;

const FACTION_COLORS = {
  ally: {
    primary: new THREE.Color("#88cfe3"),
    edge: new THREE.Color("#cceef8"),
    critical: new THREE.Color("#f0a846"),
  },
  coreSquad: {
    primary: new THREE.Color("#e8bc64"),
    edge: new THREE.Color("#fff0c4"),
    critical: new THREE.Color("#e85b42"),
  },
  enemy: {
    primary: new THREE.Color("#e05a4a"),
    edge: new THREE.Color("#ff9587"),
    critical: new THREE.Color("#ff4733"),
  },
} as const;

export type SquadBadgeInfo = {
  slot: number;
  label: string;
};

const BADGE_WIDTH = 1.62;
const BADGE_HEIGHT = 0.405;
const BADGE_OFFSET_Y = 0.36;
const SHARED_BADGE_GEOMETRY = new THREE.PlaneGeometry(
  BADGE_WIDTH,
  BADGE_HEIGHT,
);
const SQUAD_BADGE_TEXTURE_CACHE = new Map<string, THREE.CanvasTexture>();

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

function getSquadBadgeTexture(
  slot: number,
  label: string,
): THREE.CanvasTexture | null {
  if (typeof document === "undefined") return null;
  const key = `${slot}:${label}`;
  const cached = SQUAD_BADGE_TEXTURE_CACHE.get(key);
  if (cached) return cached;

  const width = 256;
  const height = 64;
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  ctx.clearRect(0, 0, width, height);

  // Dark olive-charcoal glass backing matching tactical HUD plates
  const pad = 4;
  const boxW = width - pad * 2;
  const boxH = height - pad * 2;
  drawRoundedRect(ctx, pad, pad, boxW, boxH, 7);
  ctx.fillStyle = "rgba(22, 27, 19, 0.9)";
  ctx.fill();

  // Warm tactical gold border
  ctx.strokeStyle = "rgba(232, 188, 100, 0.72)";
  ctx.lineWidth = 2.5;
  ctx.stroke();

  // Left amber-gold accent stripe
  drawRoundedRect(ctx, pad, pad, 8, boxH, 4);
  ctx.fillStyle = "#f0a846";
  ctx.fill();

  // Slot number box
  const slotX = pad + 18;
  const slotY = pad + 11;
  const slotSize = boxH - 22;
  drawRoundedRect(ctx, slotX, slotY, slotSize, slotSize, 4);
  ctx.fillStyle = "rgba(240, 168, 70, 0.2)";
  ctx.fill();
  ctx.strokeStyle = "rgba(240, 168, 70, 0.85)";
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = "#f9edd0";
  ctx.font = "700 24px ui-monospace, SFMono-Regular, Menlo, monospace";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText(String(slot), slotX + slotSize / 2, slotY + slotSize / 2 + 1);

  // Crew callsign / surname
  ctx.fillStyle = "#f7f3e8";
  ctx.font =
    '700 26px system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif';
  ctx.textAlign = "left";
  ctx.textBaseline = "middle";
  ctx.shadowColor = "rgba(0, 0, 0, 0.75)";
  ctx.shadowBlur = 4;
  ctx.fillText(label, slotX + slotSize + 14, height / 2 + 1);
  ctx.shadowBlur = 0;

  // Small gold diamond pip on the right end
  const pipX = width - pad - 18;
  const pipY = height / 2;
  const pipR = 5.5;
  ctx.fillStyle = "#f0be5b";
  ctx.beginPath();
  ctx.moveTo(pipX, pipY - pipR);
  ctx.lineTo(pipX + pipR, pipY);
  ctx.lineTo(pipX, pipY + pipR);
  ctx.lineTo(pipX - pipR, pipY);
  ctx.closePath();
  ctx.fill();

  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  SQUAD_BADGE_TEXTURE_CACHE.set(key, texture);
  return texture;
}

const _worldPos = new THREE.Vector3();

/**
 * Builds one shared curved arc BufferGeometry with polar UVs:
 * - u ∈ [0, 1] left-to-right along the arc
 * - v ∈ [0, 1] inner-to-outer across the band thickness
 */
function createArcGeometry(): THREE.BufferGeometry {
  const innerR = RADIUS - THICKNESS * 0.5;
  const outerR = RADIUS + THICKNESS * 0.5;
  const leftAngle = TOP + SPAN * 0.5;

  const vertCount = (SEGMENTS + 1) * 2;
  const positions = new Float32Array(vertCount * 3);
  const uvs = new Float32Array(vertCount * 2);
  const indices: number[] = [];

  for (let i = 0; i <= SEGMENTS; i += 1) {
    const u = i / SEGMENTS;
    const angle = leftAngle - u * SPAN;
    const cos = Math.cos(angle);
    const sin = Math.sin(angle);

    const vInner = i * 2;
    const vOuter = vInner + 1;

    positions[vInner * 3] = cos * innerR;
    positions[vInner * 3 + 1] = sin * innerR;
    positions[vInner * 3 + 2] = 0;
    uvs[vInner * 2] = u;
    uvs[vInner * 2 + 1] = 0;

    positions[vOuter * 3] = cos * outerR;
    positions[vOuter * 3 + 1] = sin * outerR;
    positions[vOuter * 3 + 2] = 0;
    uvs[vOuter * 2] = u;
    uvs[vOuter * 2 + 1] = 1;

    if (i < SEGMENTS) {
      const a = vInner;
      const b = vOuter;
      const c = vInner + 2;
      const d = vOuter + 2;
      // Counter-clockwise winding facing +Z (toward the billboard camera)
      indices.push(a, c, b, b, c, d);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  geo.setAttribute("uv", new THREE.BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeBoundingSphere();
  return geo;
}

const SHARED_ARC_GEOMETRY = createArcGeometry();

const ARC_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const ARC_FRAGMENT_SHADER = /* glsl */ `
  uniform float uFill;
  uniform float uGhost;
  uniform float uFlash;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uColorEdge;
  uniform vec3 uGhostColor;

  varying vec2 vUv;

  void main() {
    if (uOpacity <= 0.005) discard;

    // Outer dark-glass housing with soft anti-aliased edge
    float edgeU = min(vUv.x, 1.0 - vUv.x);
    float edgeV = min(vUv.y, 1.0 - vUv.y);
    float outerAlpha = smoothstep(0.0, 0.012, edgeU) * smoothstep(0.0, 0.09, edgeV);
    if (outerAlpha <= 0.005) discard;

    // Hairline bezel border matching ActionPromptCard / PlayerHealthBar
    float borderMask =
      1.0 - smoothstep(0.014, 0.022, edgeU) * smoothstep(0.12, 0.2, edgeV);

    // Recessed inner channel
    float padU = 0.022;
    float padV = 0.2;
    float innerMask =
      smoothstep(padU - 0.005, padU + 0.005, vUv.x) *
      smoothstep(padU - 0.005, padU + 0.005, 1.0 - vUv.x) *
      smoothstep(padV - 0.04, padV + 0.04, vUv.y) *
      smoothstep(padV - 0.04, padV + 0.04, 1.0 - vUv.y);

    float normU = clamp((vUv.x - padU) / (1.0 - padU * 2.0), 0.0, 1.0);
    float normV = clamp((vUv.y - padV) / (1.0 - padV * 2.0), 0.0, 1.0);

    // Subtle 5-segment tactical dividers matching top-right squad plates
    float segPos = fract(normU * 5.0);
    float segGap =
      (normU > 0.04 && normU < 0.96)
        ? 1.0 - smoothstep(0.0, 0.032, min(segPos, 1.0 - segPos))
        : 0.0;

    float fillMask = innerMask * (1.0 - smoothstep(uFill - 0.006, uFill + 0.006, normU));
    float ghostMask = innerMask * (1.0 - smoothstep(uGhost - 0.006, uGhost + 0.006, normU)) * (1.0 - fillMask);

    // Base dark olive-charcoal glass track
    vec3 trackCol = vec3(0.085, 0.10, 0.075);
    vec3 borderCol = mix(vec3(0.74, 0.70, 0.56), uColorEdge, 0.35 + uFlash * 0.65);

    // Subtle vertical specular gradient across live fill
    vec3 liveCol = mix(uColor * 0.86, uColorEdge, smoothstep(0.15, 0.95, normV));
    liveCol = mix(liveCol, vec3(1.0, 0.97, 0.9), uFlash * 0.72);

    vec3 col = trackCol;
    float alpha = 0.74;

    // Border rim
    col = mix(col, borderCol, borderMask * (0.42 + uFlash * 0.55));
    alpha = max(alpha, borderMask * 0.85);

    // Damage-lag ghost bar (warm luminous amber-white)
    col = mix(col, uGhostColor, ghostMask * (1.0 - segGap * 0.55));
    alpha = max(alpha, ghostMask * 0.95);

    // Live health fill
    col = mix(col, liveCol, fillMask * (1.0 - segGap * 0.65));
    alpha = max(alpha, fillMask * 0.98);

    // Subtle segment cut lines inside the recessed bar
    col = mix(col, vec3(0.04, 0.05, 0.035), innerMask * segGap * 0.55);

    gl_FragColor = vec4(col, alpha * outerAlpha * uOpacity);
  }
`;

export function HealthBar({
  value,
  max,
  team = "enemy",
  color,
  squadBadge = null,
  position = [0, 2.25, 0],
}: {
  value: number;
  max: number;
  team?: Team;
  /** Optional color override; defaults to faction cyan (ally), gold (core squad), or crimson (enemy). */
  color?: string;
  /** When set, renders a core-squad tactical slot + callsign badge above the arc. */
  squadBadge?: SquadBadgeInfo | null;
  position?: [number, number, number];
}) {
  const targetRatio = Math.max(0, Math.min(1, value / Math.max(1, max)));
  const paletteKey = squadBadge && team === "ally" ? "coreSquad" : team;

  const billboardRef = useRef<THREE.Group>(null);
  const displayFillRef = useRef(targetRatio);
  const ghostFillRef = useRef(targetRatio);
  const lagTimerRef = useRef(0);
  const flashTimerRef = useRef(0);
  const prevTargetRef = useRef(targetRatio);

  // Trigger damage-lag hold & impact flash whenever health drops
  useEffect(() => {
    const prev = prevTargetRef.current;
    prevTargetRef.current = targetRatio;

    if (targetRatio < prev - 0.002) {
      lagTimerRef.current = DAMAGE_LAG_HOLD_SEC;
      flashTimerRef.current = HIT_FLASH_DURATION_SEC;
    } else if (targetRatio > prev + 0.002) {
      // Healing snaps ghost upward cleanly
      if (ghostFillRef.current < targetRatio) {
        ghostFillRef.current = targetRatio;
      }
    }
  }, [targetRatio]);

  const material = useMemo(() => {
    const palette = FACTION_COLORS[paletteKey];
    const baseCol = color ? new THREE.Color(color) : palette.primary.clone();
    const edgeCol = color
      ? baseCol.clone().lerp(new THREE.Color("#ffffff"), 0.45)
      : palette.edge.clone();

    return new THREE.ShaderMaterial({
      vertexShader: ARC_VERTEX_SHADER,
      fragmentShader: ARC_FRAGMENT_SHADER,
      uniforms: {
        uFill: { value: targetRatio },
        uGhost: { value: targetRatio },
        uFlash: { value: 0 },
        uOpacity: { value: 1 },
        uColor: { value: baseCol },
        uColorEdge: { value: edgeCol },
        uGhostColor: { value: new THREE.Color("#f7dfb0") },
      },
      transparent: true,
      depthWrite: false,
      depthTest: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [paletteKey, color]);

  const badgeMaterial = useMemo(() => {
    if (!squadBadge) return null;
    const texture = getSquadBadgeTexture(squadBadge.slot, squadBadge.label);
    if (!texture) return null;
    return new THREE.MeshBasicMaterial({
      map: texture,
      transparent: true,
      opacity: 1,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
    });
  }, [squadBadge?.slot, squadBadge?.label]);

  useEffect(() => {
    return () => {
      material.dispose();
    };
  }, [material]);

  useEffect(() => {
    return () => {
      badgeMaterial?.dispose();
    };
  }, [badgeMaterial]);

  useFrame((state, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);

    // 1. Smoothly animate live health reduction (progressive visual decrement)
    displayFillRef.current = THREE.MathUtils.damp(
      displayFillRef.current,
      targetRatio,
      14,
      dt,
    );
    if (Math.abs(displayFillRef.current - targetRatio) < 0.001) {
      displayFillRef.current = targetRatio;
    }

    // 2. Hold ghost bar briefly after impact, then drain smoothly toward live fill
    if (lagTimerRef.current > 0) {
      lagTimerRef.current = Math.max(0, lagTimerRef.current - dt);
    } else if (ghostFillRef.current > displayFillRef.current) {
      ghostFillRef.current = THREE.MathUtils.damp(
        ghostFillRef.current,
        displayFillRef.current,
        6.5,
        dt,
      );
      if (ghostFillRef.current - displayFillRef.current < 0.002) {
        ghostFillRef.current = displayFillRef.current;
      }
    } else {
      ghostFillRef.current = displayFillRef.current;
    }

    // 3. Impact flash decay
    if (flashTimerRef.current > 0) {
      flashTimerRef.current = Math.max(0, flashTimerRef.current - dt);
    }
    const flash =
      HIT_FLASH_DURATION_SEC > 0
        ? flashTimerRef.current / HIT_FLASH_DURATION_SEC
        : 0;

    // 4. Distance-aware readable scale + horizon fade
    let opacity = 1;
    const billboard = billboardRef.current;
    if (billboard) {
      billboard.getWorldPosition(_worldPos);
      const dist = _worldPos.distanceTo(state.camera.position);
      const distScale = THREE.MathUtils.clamp(0.78 + dist * 0.0095, 0.85, 2.25);
      billboard.scale.setScalar(distScale);
      if (dist > FADE_START_DIST) {
        opacity =
          1 -
          THREE.MathUtils.clamp(
            (dist - FADE_START_DIST) / (FADE_END_DIST - FADE_START_DIST),
            0,
            1,
          );
      }
    }

    // Subtle critical-hull pulse when below 28%
    const palette = FACTION_COLORS[paletteKey];
    if (!color) {
      const targetCol =
        displayFillRef.current <= 0.28 ? palette.critical : palette.primary;
      material.uniforms.uColor.value.lerp(targetCol, Math.min(1, dt * 10));
    }

    material.uniforms.uFill.value = displayFillRef.current;
    material.uniforms.uGhost.value = Math.max(
      displayFillRef.current,
      ghostFillRef.current,
    );
    material.uniforms.uFlash.value = flash;
    material.uniforms.uOpacity.value = opacity;
    if (badgeMaterial) {
      badgeMaterial.opacity = opacity;
    }
  });

  return (
    <Billboard ref={billboardRef} position={position}>
      <mesh
        position={[0, ARC_OFFSET_Y, 0]}
        renderOrder={12}
        geometry={SHARED_ARC_GEOMETRY}
        material={material}
        frustumCulled={false}
      />
      {badgeMaterial ? (
        <mesh
          position={[0, BADGE_OFFSET_Y, 0]}
          renderOrder={13}
          geometry={SHARED_BADGE_GEOMETRY}
          material={badgeMaterial}
          frustumCulled={false}
        />
      ) : null}
    </Billboard>
  );
}
