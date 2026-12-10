"use client";

import { useReconMarks } from "@/store/combat/combat-selectors";
import { MapMarker } from "./map-marker";

export function ReconMarkMarkers() {
  const marks = useReconMarks();
  if (marks.length === 0) return null;
  return (
    <>
      {marks.map((mark) => (
        <MapMarker key={mark.id} kind="recon" point={{ x: mark.x, z: mark.z }} />
      ))}
    </>
  );
}
