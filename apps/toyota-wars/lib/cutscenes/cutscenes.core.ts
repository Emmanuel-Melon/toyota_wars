// apps/toyota-wars/lib/cutscenes/cutscenes.core.ts
import type { DialogueLine } from "./cutscene.types";

export const sumDialogueDuration = (
  dialogue?: readonly DialogueLine[],
  fallbackLineMs = 3600,
): number =>
  dialogue?.reduce(
    (total, line) => total + (line.durationMs ?? fallbackLineMs),
    0,
  ) ?? 0;
