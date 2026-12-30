"use client";

import { useEffect, type RefObject } from "react";
import type { ArenaRuntime } from "@/lib/map/arena";
import type { DrawContext, MinimapState } from "./minimap.types";
import { createProjection } from "./projection";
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
  drawCompass,
} from "./draw";
import { updateNav } from "./update-nav";

const MINIMAP_FRAME_MS = 33;

type Params = {
  canvasRef: RefObject<HTMLCanvasElement | null>;
  distanceRef: RefObject<HTMLSpanElement | null>;
  bearingRef: RefObject<HTMLSpanElement | null>;
  stateRef: RefObject<MinimapState>;
};

/**
 * Owns the canvas lifecycle (size, DPR, rAF) and runs the draw passes in
 * order. Static terrain/roads/obstacles layers are cached onto an offscreen
 * canvas and only redrawn when the arena or canvas dimensions change.
 */
export function useMinimapRender({
  canvasRef,
  distanceRef,
  bearingRef,
  stateRef,
}: Params): void {
  useEffect(() => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (!canvas || !ctx) return;

    const staticCanvas = document.createElement("canvas");
    const staticCtx = staticCanvas.getContext("2d");

    let requestId = 0;
    let size = 0;
    let dpr = 1;
    let cachedArena: ArenaRuntime | null = null;
    let cachedSize = 0;
    let cachedDpr = 0;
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

    const ensureStaticCache = (state: MinimapState, time: number) => {
      if (!staticCtx) return false;
      if (
        cachedArena === state.arena &&
        cachedSize === size &&
        cachedDpr === dpr
      ) {
        return true;
      }
      const pixels = Math.round(size * dpr);
      if (staticCanvas.width !== pixels || staticCanvas.height !== pixels) {
        staticCanvas.width = pixels;
        staticCanvas.height = pixels;
      }
      staticCtx.setTransform(dpr, 0, 0, dpr, 0, 0);
      const projection = createProjection(state.arena.bound, size);
      const staticFrame: DrawContext = {
        ctx: staticCtx,
        time,
        size,
        projection,
        state,
      };
      drawBackground(staticFrame);
      drawGrid(staticFrame);
      drawRoads(staticFrame);
      drawObstacles(staticFrame);
      cachedArena = state.arena;
      cachedSize = size;
      cachedDpr = dpr;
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
      const projection = createProjection(state.arena.bound, size);
      const frame: DrawContext = { ctx, time, size, projection, state };

      if (ensureStaticCache(state, time)) {
        ctx.drawImage(staticCanvas, 0, 0, size, size);
      } else {
        drawBackground(frame);
        drawGrid(frame);
        drawRoads(frame);
        drawObstacles(frame);
      }
      drawObjective(frame);
      drawUnits(frame);
      drawReconMark(frame);
      drawDirectorGizmos(frame);
      drawPlayer(frame);
      drawCompass(frame);

      updateNav(distanceRef.current, bearingRef.current, state);
    };

    requestId = requestAnimationFrame(draw);

    return () => {
      cancelAnimationFrame(requestId);
      observer?.disconnect();
    };
  }, [canvasRef, distanceRef, bearingRef, stateRef]);
}
