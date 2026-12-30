"use client";

import { useState } from "react";

function initialsFor(name: string): string {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase() ?? "")
    .join("");
}

interface SquadPortraitProps {
  portrait?: string;
  alt: string;
  name: string;
  className?: string;
}

/** Portrait image with an initials fallback when the asset is missing. */
export function SquadPortrait({
  portrait,
  alt,
  name,
  className,
}: SquadPortraitProps) {
  const [failed, setFailed] = useState(false);

  if (!portrait || failed) {
    return (
      <div
        className={className}
        role="img"
        aria-label={alt}
        style={{
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
        }}
      >
        <span className="font-mono text-[13px] font-bold tracking-[0.08em] text-[#D5C9A8]">
          {initialsFor(name)}
        </span>
      </div>
    );
  }

  return (
    <img
      src={`/${portrait}`}
      alt={alt}
      className={className}
      onError={() => setFailed(true)}
    />
  );
}
