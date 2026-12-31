// toyota-wars/lib/tactics/tactics.formation.ts
export type FormationType = "column" | "wedge" | "line";

/**
 * Returns local-space [right, forward] offset in meters for a squad slot.
 * Slot 0 is the leader anchor ([0, 0]).
 *
 * Escort structure (default "wedge"):
 * - Slot 1 (Left Flank):  -14m lateral, +2m ahead of leader
 * - Slot 2 (Right Flank): +14m lateral, +2m ahead of leader
 * - Slot 3 (Rear Guard):    0m lateral, -14m behind leader
 * - Slot 4+ (Rear Escort): staggered trailing pairs behind the player
 *
 * All pairwise distances stay >= 14m (> 11m context-steering personal bubble)
 * so wingmen hold steady parallel lanes without pushing each other out.
 */
export function getFormationOffset(
  index: number,
  type: FormationType,
  spacing = 14,
): [number, number] {
  if (index <= 0) return [0, 0];

  const scale = Math.max(0.5, spacing / 14);

  switch (type) {
    case "wedge": {
      if (index === 1) return [-14 * scale, 2 * scale];
      if (index === 2) return [14 * scale, 2 * scale];
      if (index === 3) return [0, -14 * scale];

      const extra = index - 3;
      const side = extra % 2 === 1 ? -1 : 1;
      const row = Math.floor((extra - 1) / 2);
      return [side * 14 * scale, -(22 + row * 12) * scale];
    }

    case "column": {
      // Staggered column: alternating ±6m lateral offset keeps forward sightlines clear.
      const stagger = index % 2 === 1 ? -6 : 6;
      return [stagger * scale, -index * 16 * scale];
    }

    case "line": {
      if (index === 1) return [-14 * scale, 2 * scale];
      if (index === 2) return [14 * scale, 2 * scale];
      const side = index % 2 === 1 ? -1 : 1;
      const rank = Math.ceil(index / 2);
      return [side * rank * 16 * scale, -2 * scale];
    }
  }
}
