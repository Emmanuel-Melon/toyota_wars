import { cardinalBearing, distance2D, formatDistance } from "@toyota/missions";
import type { MinimapState } from "./minimap.types";

/** Writes distance/bearing into the footer spans only when the formatted text changes. */
export function updateNav(
  distanceEl: HTMLSpanElement | null,
  bearingEl: HTMLSpanElement | null,
  state: MinimapState,
): void {
  if (!distanceEl || !bearingEl) return;

  const target = state.objective?.targetPoint ?? state.reconMarks[0] ?? null;
  const container = distanceEl.parentElement;
  if (!target) {
    if (container && container.style.display !== "none") {
      container.style.display = "none";
    }
    if (distanceEl.textContent !== "") distanceEl.textContent = "";
    if (bearingEl.textContent !== "") bearingEl.textContent = "";
    return;
  }

  if (container && container.style.display !== "inline-flex") {
    container.style.display = "inline-flex";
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
