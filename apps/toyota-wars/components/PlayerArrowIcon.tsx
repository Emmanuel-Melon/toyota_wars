export function PlayerArrowIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* Primary directional chevron arrowhead */}
      <path d="M16 3.5 L25.2 23.8 L16 19.2 L6.8 23.8 Z" />
      {/* Subtle rear bearing pip matching ReconMarkTracker */}
      <circle cx="16" cy="26.8" r="1.65" opacity="0.65" />
    </svg>
  );
}
