import { dist } from "./geometry";

export function computeFlankAnchor(params: {
  referencePoint: { x: number; y: number };
  enemyCentroid: { x: number; y: number };
  memberId: string;
  gapThreshold: number;
}): { x: number; y: number } {
  const { referencePoint: rp, enemyCentroid: ec, memberId, gapThreshold } = params;
  const dx = ec.x - rp.x;
  const dy = ec.y - rp.y;
  const len = Math.hypot(dx, dy) || 1;
  const ux = dx / len;
  const uy = dy / len;
  let px = -uy;
  let py = ux;
  let h = 0;
  for (let i = 0; i < memberId.length; i++) h = (h * 31 + memberId.charCodeAt(i)) | 0;
  if ((Math.abs(h) % 2) === 0) {
    px = -px;
    py = -py;
  }
  const d = Math.max(gapThreshold, dist(rp, ec) * 0.35);
  return { x: rp.x + px * d, y: rp.y + py * d };
}
