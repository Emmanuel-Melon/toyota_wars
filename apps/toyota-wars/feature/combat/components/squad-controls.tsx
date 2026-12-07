"use client";

import { cn } from "@/lib/utils";
import { FormationControls } from "./formation-controls";
import { TacticalControls } from "./tactical-controls";

export function SquadControls({ className }: { className?: string }) {
  return (
    <div className={cn("flex flex-col gap-3", className)}>
      <FormationControls />
      <TacticalControls />
    </div>
  );
}
