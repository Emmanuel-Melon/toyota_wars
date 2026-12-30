// apps/toyota-wars/feature/map/components/MapControls.tsx
import { FloatingPanel } from "./FloatingPanel";

interface Props {
  onZoomIn: () => void;
  onZoomOut: () => void;
}

export function MapControls({ onZoomIn, onZoomOut }: Props) {
  return (
    <FloatingPanel
      style={{
        right: 12,
        bottom: 12,
        display: "flex",
        flexDirection: "column",
        gap: 4,
      }}
    >
      <button className="sm-btn" aria-label="Zoom in" onClick={onZoomIn}>
        +
      </button>
      <button className="sm-btn" aria-label="Zoom out" onClick={onZoomOut}>
        −
      </button>
    </FloatingPanel>
  );
}
