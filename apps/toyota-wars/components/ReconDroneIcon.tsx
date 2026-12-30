export function ReconDroneIcon({
  className = "h-10 w-14",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 64 44"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* Rotors & motor pods */}
      <path d="M3 10.5 11.5 9.4 13 8.5 14.5 9.4 23 10.5 14.5 11.6 11.5 11.6 Z" />
      <rect x="11.5" y="11.5" width="3" height="4.5" rx="0.8" />
      <path d="M41 10.5 49.5 9.4 51 8.5 52.5 9.4 61 10.5 52.5 11.6 49.5 11.6 Z" />
      <rect x="49.5" y="11.5" width="3" height="4.5" rx="0.8" />

      {/* Arms & central fuselage */}
      <path d="M10 15.5 H17 C20 15.5 23 13.5 32 13.5 C41 13.5 44 15.5 47 15.5 H54 V18.2 C54 19 53.2 19.5 52.2 19.5 H45.5 C43.5 22.5 41.5 24.5 39 24.5 H25 C22.5 24.5 20.5 22.5 18.5 19.5 H11.8 C10.8 19.5 10 19 10 18.2 Z" />

      {/* Landing skids */}
      <path d="M23.5 23.5 C21 27.5 19.5 32 19 37 C19 37.8 20.8 38.2 21.4 37.3 C22.5 33 24 28.5 26.5 24.5 Z" />
      <path d="M40.5 23.5 C43 27.5 44.5 32 45 37 C45 37.8 43.2 38.2 42.6 37.3 C41.5 33 40 28.5 37.5 24.5 Z" />

      {/* Gimbal mount & camera housing with lens cutout */}
      <rect x="30" y="24" width="4" height="2.5" />
      <path
        fillRule="evenodd"
        d="M28.5 26 H35.5 Q37 26 37 27.5 V33 Q37 34.5 35.5 34.5 H28.5 Q27 34.5 27 33 V27.5 Q27 26 28.5 26 Z M32 27.65 A2.6 2.6 0 1 0 32 32.85 A2.6 2.6 0 1 0 32 27.65 Z"
      />
      <circle cx="32" cy="30.25" r="1.15" />
    </svg>
  );
}
