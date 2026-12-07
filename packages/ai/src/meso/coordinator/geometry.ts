export function enemyCentroid(
  enemies: ReadonlyArray<{ x: number; y: number }>,
): { x: number; y: number } | null {
  if (enemies.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const e of enemies) {
    sx += e.x;
    sy += e.y;
  }
  return { x: sx / enemies.length, y: sy / enemies.length };
}

export function dist2(
  a: { x: number; y: number },
  b: { x: number; y: number },
): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return dx * dx + dy * dy;
}

export function dist(a: { x: number; y: number }, b: { x: number; y: number }): number {
  return Math.hypot(a.x - b.x, a.y - b.y);
}

export function supportCentroid(
  members: ReadonlyArray<{ position: { x: number; y: number } }>,
): { x: number; y: number } | null {
  if (members.length === 0) return null;
  let sx = 0;
  let sy = 0;
  for (const m of members) {
    sx += m.position.x;
    sy += m.position.y;
  }
  return { x: sx / members.length, y: sy / members.length };
}
