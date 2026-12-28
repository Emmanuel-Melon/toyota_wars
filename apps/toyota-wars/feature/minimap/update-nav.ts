import { cardinalBearing, distance2D, formatDistance } from "@toyota/missions";
import type { MinimapState } from "./minimap.types";

/** Writes distance/bearing into the header spans only when the formatted text changes. */
export function updateNav(
  distanceEl: HTMLSpanElement | null,
  bearingEl: HTMLSpanElement | null,
  state: MinimapState,
): void {
  if (!distanceEl || !bearingEl) return;

  const target = state.objective?.targetPoint;
  if (!target) {
    if (distanceEl.textContent !== "—") distanceEl.textContent = "—";
    if (bearingEl.textContent !== "") bearingEl.textContent = "";
    return;
  }

  const { x, z } = state.playerBody.position;
  const nextDistance = formatDistance(distance2D(x, z, target));
  const nextBearing = cardinalBearing(x, z, target);
  if (distanceEl.textContent !== nextDistance) {
    distanceEl.textContent = nextDistance;
  }
  if (bearingEl.textContent !== nextBearing) {
    bearingEl.textContent = nextBearing;
  }
}
