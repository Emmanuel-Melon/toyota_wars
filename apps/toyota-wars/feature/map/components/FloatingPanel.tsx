// apps/toyota-wars/feature/map/components/FloatingPanel.tsx.    

import type { CSSProperties, ReactNode } from "react";

interface Props {
  style: CSSProperties;
  children: ReactNode;
}

/** HUD box over the map. Pointer events stop here so they never pan or deselect. */
export function FloatingPanel({ style, children }: Props) {
  return (
    <div
      style={{ position: "absolute", ...style }}
      onPointerDown={(e) => e.stopPropagation()}
      onClick={(e) => e.stopPropagation()}
    >
      {children}
    </div>
  );
}