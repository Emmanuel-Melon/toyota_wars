// apps/toyota-wars/feature/map/hooks/useBaseLayer.tsx
import { useEffect, useRef, useState } from "react";
import { drawBaseLayer } from "../drawBaseLayers";
import type { Faction, Knowledge, MapLocation } from "../types";

interface Params {
  locations: MapLocation[];
  factions: Record<string, Faction>;
  knowledge: Record<string, Knowledge>;
  fog: boolean;
  parchmentSrc?: string;
}

/**
 * Returns the ref for the base-layer canvas and keeps it drawn. It redraws
 * when data changes, never on pan or zoom.
 */
export function useBaseLayer({
  locations,
  factions,
  knowledge,
  fog,
  parchmentSrc,
}: Params) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [parchment, setParchment] = useState<HTMLImageElement | null>(null);

  useEffect(() => {
    if (!parchmentSrc) {
      setParchment(null);
      return;
    }
    const img = new Image();
    img.onload = () => setParchment(img);
    img.src = parchmentSrc;
  }, [parchmentSrc]);

  useEffect(() => {
    if (canvasRef.current) {
      drawBaseLayer(canvasRef.current, {
        locations,
        factions,
        knowledge,
        fog,
        parchment,
      });
    }
  }, [locations, factions, knowledge, fog, parchment]);

  return canvasRef;
}
