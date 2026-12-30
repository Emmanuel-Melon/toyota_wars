// toyota-wars/lib/tactics/tactics.formation.ts
export type FormationType = "column" | "wedge" | "line";

/**
 * Returns local-space [right, forward] offset in meters for a squad slot.
 * Slot 0 is the leader anchor ([0, 0]); wing/trailing slots use vehicular spacing
 * that respects truck width and turning radii so allies never bump door-to-door.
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
      // Explicit 3-ally Wedge (V) slots:
      //   Slot 1 (Left Wing):  -18m lateral, -14m behind
      //   Slot 2 (Right Wing): +18m lateral, -14m behind
      //   Slot 3 (Rear Guard):   0m lateral, -28m behind
      if (index === 1) return [-18 * scale, -14 * scale];
      if (index === 2) return [18 * scale, -14 * scale];
      if (index === 3) return [0, -28 * scale];

      const extra = index - 3;
      const side = extra % 2 === 1 ? -1 : 1;
      const row = Math.ceil(extra / 2) + 1;
      return [side * (18 + (row - 1) * 14) * scale, -row * 14 * scale];
    }

    case "column": {
      // Staggered column: alternating ±6m lateral offset keeps forward sightlines clear.
      const stagger = index % 2 === 1 ? -6 : 6;
      return [stagger * scale, -index * 16 * scale];
    }

    case "line": {
      const side = index % 2 === 1 ? -1 : 1;
      const rank = Math.ceil(index / 2);
      return [side * rank * 18 * scale, -4 * scale];
    }
  }
}
