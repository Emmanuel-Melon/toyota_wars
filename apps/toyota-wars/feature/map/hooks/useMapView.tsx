// apps/toyota-wars/feature/map/hooks/useMapView.tsx
import {
  useEffect,
  useRef,
  useState,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { MAX_ZOOM } from "../constants";
import { WORLD } from "../drawBaseLayers";

export interface View {
  x: number;
  y: number;
  k: number;
}

function clampView(v: View, w: number, h: number): View {
  const side = WORLD * v.k;
  const x = side <= w ? (w - side) / 2 : Math.min(0, Math.max(w - side, v.x));
  const y = side <= h ? (h - side) / 2 : Math.min(0, Math.max(h - side, v.y));
  return { k: v.k, x, y };
}

function zoomAt(
  v: View,
  cx: number,
  cy: number,
  nextK: number,
  fit: number,
  w: number,
  h: number,
): View {
  const k = Math.min(fit * MAX_ZOOM, Math.max(fit, nextK));
  const wx = (cx - v.x) / v.k;
  const wy = (cy - v.y) / v.k;
  return clampView({ k, x: cx - wx * k, y: cy - wy * k }, w, h);
}

/**
 * Pan and zoom for the map. Attach `containerRef` and `containerProps` to the
 * viewport element, and apply `view` as a CSS transform on the world element.
 */
export function useMapView() {
  const containerRef = useRef<HTMLDivElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [view, setView] = useState<View | null>(null);

  const drag = useRef<{
    sx: number;
    sy: number;
    vx: number;
    vy: number;
    moved: boolean;
  } | null>(null);
  /** True after a drag, so the click that ends it doesn't deselect or select. */
  const didDrag = useRef(false);

  const fit = size.w ? Math.min(size.w, size.h) / WORLD : 1;

  // Track container size.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Initial view, and re-clamp when the container resizes.
  useEffect(() => {
    if (!size.w || !size.h) return;
    setView((v) =>
      clampView(
        v ? { ...v, k: Math.max(v.k, fit) } : { k: fit, x: 0, y: 0 },
        size.w,
        size.h,
      ),
    );
  }, [size, fit]);

  // Wheel zoom needs a non-passive listener to call preventDefault.
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const rect = el.getBoundingClientRect();
      const cx = e.clientX - rect.left;
      const cy = e.clientY - rect.top;
      setView((v) =>
        v
          ? zoomAt(
              v,
              cx,
              cy,
              v.k * Math.exp(-e.deltaY * 0.0015),
              fit,
              rect.width,
              rect.height,
            )
          : v,
      );
    };
    el.addEventListener("wheel", onWheel, { passive: false });
    return () => el.removeEventListener("wheel", onWheel);
  }, [fit]);

  const onPointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if (e.button !== 0 || !view) return;
    didDrag.current = false;
    drag.current = {
      sx: e.clientX,
      sy: e.clientY,
      vx: view.x,
      vy: view.y,
      moved: false,
    };
  };

  const onPointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const d = drag.current;
    if (!d) return;
    const dx = e.clientX - d.sx;
    const dy = e.clientY - d.sy;
    if (!d.moved && Math.hypot(dx, dy) > 4) {
      d.moved = true;
      didDrag.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    if (d.moved) {
      setView((v) =>
        v ? clampView({ ...v, x: d.vx + dx, y: d.vy + dy }, size.w, size.h) : v,
      );
    }
  };

  const endDrag = () => {
    drag.current = null;
  };

  const zoomBy = (factor: number) =>
    setView((v) =>
      v
        ? zoomAt(v, size.w / 2, size.h / 2, v.k * factor, fit, size.w, size.h)
        : v,
    );

  const current = view ?? { x: 0, y: 0, k: fit };

  return {
    containerRef,
    /** Always defined; falls back to an untransformed view until measured. */
    view: current,
    /** False until the container has been measured. */
    ready: view !== null,
    /** Zoom relative to fully zoomed out: 1 = whole map visible. */
    rel: current.k / fit,
    didDrag,
    zoomBy,
    containerProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp: endDrag,
      onPointerCancel: endDrag,
    },
  };
}
