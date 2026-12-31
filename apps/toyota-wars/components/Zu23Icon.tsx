export function Zu23Icon({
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
      {/* Elevated twin-barrel assembly, receiver, optic & ammo box */}
      <g transform="rotate(-22 24 24)">
        {/* Optical sight */}
        <rect x="17" y="13.2" width="5.5" height="2.4" rx="0.6" />
        <rect x="19" y="15.2" width="1.6" height="2.3" />

        {/* Upper barrel & conical flash suppressor */}
        <rect x="25" y="16.4" width="28.5" height="2.2" rx="0.5" />
        <path d="M53.2 16.4 58.2 15.5 V19.5 L53.2 18.6 Z" />

        {/* Lower barrel & conical flash suppressor */}
        <rect x="24" y="20.2" width="30.5" height="2.6" rx="0.6" />
        <path d="M54.2 20.2 59.8 19.2 V23.8 L54.2 22.8 Z" />

        {/* Twin-barrel stabilizer clamp */}
        <rect x="37" y="17.2" width="2.6" height="4.8" rx="0.5" />

        {/* Main breech & receiver block */}
        <path d="M13.5 17.5 H26.5 C27.3 17.5 28 18.2 28 19 V23.5 C28 24.3 27.3 25 26.5 25 H14.5 L12.5 23.2 V18.8 C12.5 18.1 13 17.5 13.5 17.5 Z" />

        {/* Side-mounted 23mm ammo box */}
        <rect x="20.5" y="25.8" width="9.5" height="5.4" rx="0.9" />
      </g>

      {/* Gunner seat & frame */}
      <path d="M7.5 24 H9.8 V29.8 H15.5 V32 H7.5 Z" />
      <rect x="13" y="31.5" width="4.5" height="2.2" />

      {/* Turret trunnion cradle with elevation handwheel cutout */}
      <path
        fillRule="evenodd"
        d="M19 25.5 H29 L31.5 34.5 H16.5 Z M24 27.3 A2.6 2.6 0 1 0 24 32.5 A2.6 2.6 0 1 0 24 27.3 Z"
      />
      <circle cx="24" cy="29.9" r="1.1" />

      {/* Pedestal turret ring / mounting base */}
      <path d="M12.5 35.5 H35.5 C36.6 35.5 37.5 36.4 37.5 37.5 V39 H10.5 V37.5 C10.5 36.4 11.4 35.5 12.5 35.5 Z" />
    </svg>
  );
}
