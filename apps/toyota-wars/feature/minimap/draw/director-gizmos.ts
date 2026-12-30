// apps/toyota-wars/feature/minimap/draw/director-gizmos.ts
import type { DrawContext } from "../minimap.types";
import { TAU } from "../colors";
import { directorDebug } from "@/feature/debug/director-debug";

/**
 * Draws diegetic arrival radar pings (always active when convoys approach)
 * plus SpawnResolver debug gizmos (min/max rings, camera frustum + buffer cone,
 * and color-coded spawn candidates) when the F4 Director overlay is toggled on.
 */
export function drawDirectorGizmos({
  ctx,
  projection,
  time,
}: DrawContext): void {
  const { toX, toY, scale } = projection;

  // 1. Diegetic arrival radar pings (always shown briefly before convoy crests)
  const pings = directorDebug.getActiveArrivalPings();
  for (let i = 0; i < pings.length; i += 1) {
    const ping = pings[i];
    const total = Math.max(1, ping.expiresAt - ping.createdAt);
    const t = Math.max(
      0,
      Math.min(1, (performance.now() - ping.createdAt) / total),
    );
    const x = toX(ping.x);
    const y = toY(ping.z);
    const ringRadius = 4 + ((time * 0.015 + i * 3) % 10);
    const alpha = Math.max(0, 1 - t);

    ctx.save();
    ctx.strokeStyle = ping.isAmbush
      ? `rgba(255, 130, 50, ${(alpha * 0.9).toFixed(2)})`
      : `rgba(251, 191, 36, ${(alpha * 0.85).toFixed(2)})`;
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.arc(x, y, ringRadius, 0, TAU);
    ctx.stroke();

    ctx.fillStyle = `rgba(255, 180, 70, ${(alpha * 0.9).toFixed(2)})`;
    ctx.beginPath();
    ctx.arc(x, y, 2.2, 0, TAU);
    ctx.fill();
    ctx.restore();
  }

  // 2. SpawnResolver debug gizmos (visible only when F4 Director HUD is open)
  if (!directorDebug.isEnabled()) return;
  const res = directorDebug.getReport().resolver;
  if (!res) return;

  const px = toX(res.playerX);
  const py = toY(res.playerZ);

  ctx.save();
  // Annulus minDist / maxDist rings
  ctx.setLineDash([4, 4]);
  ctx.lineWidth = 1;
  ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
  ctx.beginPath();
  ctx.arc(px, py, res.minDist * scale, 0, TAU);
  ctx.stroke();

  ctx.strokeStyle = res.fallbackActive
    ? "rgba(251, 191, 36, 0.55)"
    : "rgba(56, 189, 248, 0.35)";
  ctx.beginPath();
  ctx.arc(px, py, res.maxDist * scale, 0, TAU);
  ctx.stroke();
  ctx.setLineDash([]);

  // Camera frustum + buffer cone
  const cx = toX(res.cameraX);
  const cy = toY(res.cameraZ);
  const fwdAngle = Math.atan2(res.cameraForwardZ, res.cameraForwardX);
  const coneRadius = res.maxDist * scale;
  ctx.fillStyle = "rgba(239, 68, 68, 0.08)";
  ctx.strokeStyle = "rgba(239, 68, 68, 0.45)";
  ctx.lineWidth = 1;
  ctx.beginPath();
  ctx.moveTo(cx, cy);
  ctx.arc(
    cx,
    cy,
    coneRadius,
    fwdAngle - res.halfFovWithBufferRad,
    fwdAngle + res.halfFovWithBufferRad,
  );
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  // Candidate points (red = LOS, orange = slope/clearance, green = valid, cyan = chosen)
  for (let i = 0; i < res.candidates.length; i += 1) {
    const c = res.candidates[i];
    const x = toX(c.x);
    const y = toY(c.z);

    if (c.status === "chosen") {
      ctx.fillStyle = "#22d3ee";
      ctx.beginPath();
      ctx.arc(x, y, 3.6, 0, TAU);
      ctx.fill();
      ctx.strokeStyle = "#cffafe";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(x, y, 6, 0, TAU);
      ctx.stroke();
      continue;
    }

    if (c.status === "valid") {
      ctx.fillStyle = "#4ade80";
    } else if (c.status === "rejected-los") {
      ctx.fillStyle = "#ef4444";
    } else {
      ctx.fillStyle = "#f97316";
    }
    ctx.beginPath();
    ctx.arc(x, y, 2, 0, TAU);
    ctx.fill();
  }

  ctx.restore();
}
