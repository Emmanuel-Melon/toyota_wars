"use client";

import { useReconMarks } from "@/store/combat/combat-selectors";
import { AUTO_RECON_MARK_ID } from "@/store/combat/combat-store";
import { MapMarker } from "./map-marker";

export function ReconMarkMarkers() {
  const marks = useReconMarks().filter(
    (mark) => mark.id !== AUTO_RECON_MARK_ID,
  );
  if (marks.length === 0) return null;
  return (
    <>
      {marks.map((mark) => (
        <MapMarker
          key={mark.id}
          kind="recon"
          point={{ x: mark.x, z: mark.z }}
        />
      ))}
    </>
  );
}
