"use client";

import { useEffect, type RefObject } from "react";
import type { ArenaRuntime } from "@/lib/map/arena";
import type { DrawContext, MinimapState } from "./minimap.types";
import {
  RADAR_RANGE_METERS,
  createPlayerCenteredProjection,
  createProjection,
} from "./projection";
import {
  drawBackground,
  drawGrid,
  drawRoads,
  drawObstacles,
  drawObjective,
  drawUnits,
  drawReconMark,
  drawDirectorGizmos,
  drawPlayer,
} from "./draw";
import { TAU } from "./colors";
import { updateNav } from "./update-nav";

const MINIMAP_FRAME_MS = 33;

type Params = {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  playerArrowRef: RefObject<HTMLDivElement | null>;
  distanceRef: RefObject<HTMLSpanElement | null>;
  bearingRef: RefObject<HTMLSpanElement | null>;
  stateRef: RefObject<MinimapState>;
};

/**
 * Owns the canvas lifecycle (size, DPR, rAF) and runs the draw passes in
 * order. Static world roads/obstacles are cached once per arena onto an
 * offscreen world canvas at radar scale, then blitted with a player-centered
 * offset each frame so movement streams smoothly beneath the centered player
 * SVG arrow.
 */
export function useMinimapRender({
  canvasRef,
  playerArrowRef,
  distanceRef,
  bearingRef,
  stateRef,
}: Params): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const worldCanvas = document.createElement("canvas");
    const worldCtx = worldCanvas.getContext("2d");

    let requestId = 0;
    let size = 0;
    let dpr = 1;
    let cachedArena: ArenaRuntime | null = null;
    let cachedSize = 0;
    let cachedDpr = 0;
    let cachedWorldCssSize = 0;
    let lastDrawAt = -Infinity;

    const resize = () => {
      const next = canvas.clientWidth;
      if (!next) return;
      const nextDpr = Math.min(window.devicePixelRatio || 1, 2);
      const pixels = Math.round(next * nextDpr);
      if (canvas.width !== pixels || canvas.height !== pixels) {
        canvas.width = pixels;
        canvas.height = pixels;
      }
      ctx.setTransform(nextDpr, 0, 0, nextDpr, 0, 0);
      size = next;
      dpr = nextDpr;
    };

    const ensureWorldCache = (state: MinimapState, time: number) => {
      if (!worldCtx || size <= 0) return false;
      if (
        cachedArena === state.arena &&
        cachedSize === size &&
        cachedDpr === dpr
      ) {
        return true;
      }
      const radarScale = (size * 0.5) / RADAR_RANGE_METERS;
      const worldCssSize = Math.max(
        size,
        Math.round(state.arena.bound * 2 * radarScale),
      );
      const cacheDpr = Math.min(dpr, 1.5);
      const pixels = Math.round(worldCssSize * cacheDpr);
      if (worldCanvas.width !== pixels || worldCanvas.height !== pixels) {
        worldCanvas.width = pixels;
        worldCanvas.height = pixels;
      }
      worldCtx.setTransform(cacheDpr, 0, 0, cacheDpr, 0, 0);
      worldCtx.clearRect(0, 0, worldCssSize, worldCssSize);

      const worldProjection = createProjection(state.arena.bound, worldCssSize);
      const worldFrame: DrawContext = {
        ctx: worldCtx,
        time,
        size: worldCssSize,
        projection: worldProjection,
        state,
      };
      drawRoads(worldFrame);
      drawObstacles(worldFrame);

      cachedArena = state.arena;
      cachedSize = size;
      cachedDpr = dpr;
      cachedWorldCssSize = worldCssSize;
      return true;
    };

    const observer =
      typeof ResizeObserver === "undefined" ? null : new ResizeObserver(resize);
    observer?.observe(canvas);
    resize();

    const draw = (time: number) => {
      requestId = requestAnimationFrame(draw);
      if (size === 0) return;
      if (time - lastDrawAt < MINIMAP_FRAME_MS) return;
      lastDrawAt = time;

      const state = stateRef.current;
      const { x: px, z: pz } = state.playerBody.position;
      const projection = createPlayerCenteredProjection(
        px,
        pz,
        size,
        RADAR_RANGE_METERS,
      );
      const frame: DrawContext = { ctx, time, size, projection, state };

      const half = size * 0.5;
      ctx.save();
      ctx.beginPath();
      ctx.arc(half, half, half - 4, 0, TAU);
      ctx.clip();

      drawBackground(frame);
      drawGrid(frame);

      if (ensureWorldCache(state, time) && cachedWorldCssSize > 0) {
        const bound = state.arena.bound;
        const worldScale = cachedWorldCssSize / (bound * 2);
        const destX = half - (px + bound) * worldScale;
        const destY = half - (pz + bound) * worldScale;
        ctx.drawImage(
          worldCanvas,
          destX,
          destY,
          cachedWorldCssSize,
          cachedWorldCssSize,
        );
      } else {
        drawRoads(frame);
        drawObstacles(frame);
      }

      drawObjective(frame);
      drawUnits(frame);
      drawReconMark(frame);
      drawDirectorGizmos(frame);
      drawPlayer(frame);
      ctx.restore();

      // Rotate the centered SVG player arrow directly (zero React re-renders).
      // Heading 0 = +Z (down), PI = -Z (up), PI/2 = +X (right).
      if (playerArrowRef.current) {
        const deg = ((Math.PI - state.playerBody.heading) * 180) / Math.PI;
        playerArrowRef.current.style.transform = `translate(-50%, -50%) rotate(${deg.toFixed(1)}deg)`;
      }

      updateNav(distanceRef.current, bearingRef.current, state);
    };

    requestId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(requestId);
      observer?.disconnect();
    };
  }, [canvasRef, playerArrowRef, distanceRef, bearingRef, stateRef]);
}
