export function HullHealthIcon({
  className = "h-5 w-5",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* Armored tactical hull shield with crisp negative-space cross cutout */}
      <path
        fillRule="evenodd"
        d="M18 3 L30.5 7.4 C31.4 7.7 32 8.5 32 9.5 V17.2 C32 24.4 26.2 30 18 33 C9.8 30 4 24.4 4 17.2 V9.5 C4 8.5 4.6 7.7 5.5 7.4 Z M15.6 10.8 V15.4 H11 V20.2 H15.6 V24.8 H20.4 V20.2 H25 V15.4 H20.4 V10.8 Z"
      />
      {/* Subtle top armor brow accent */}
      <path
        d="M13 6.3 L18 4.6 L23 6.3"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.2"
        strokeLinecap="round"
        opacity="0.45"
      />
    </svg>
  );
}
