export function TacticalRadioIcon({
  className = "h-8 w-11",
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
      {/* Flexible tactical whip antenna & collar */}
      <path d="M18.6 3.5 C18.6 2.8 20.4 2.8 20.4 3.5 L20.7 13.5 H18.3 Z" />
      <rect x="17.2" y="13" width="4.6" height="2.6" rx="0.7" />

      {/* Rotary channel & volume knobs on top deck */}
      <rect x="25.5" y="12.2" width="4.2" height="3.4" rx="0.8" />
      <rect x="31.8" y="13.2" width="3.4" height="2.4" rx="0.7" />

      {/* Side PTT grip rail */}
      <rect x="12.5" y="19" width="2.4" height="9.5" rx="1" />

      {/* Rugged PRC field transceiver chassis with LCD screen & speaker cutouts */}
      <path
        fillRule="evenodd"
        d="M17.5 15.5 H35.5 C37.2 15.5 38.5 16.8 38.5 18.5 V37.8 C38.5 39.5 37.2 40.8 35.5 40.8 H17.5 C15.8 40.8 14.5 39.5 14.5 37.8 V18.5 C14.5 16.8 15.8 15.5 17.5 15.5 Z M18.5 19.2 H34.5 V25.2 H18.5 Z M18.8 28.4 H34.2 V30.1 H18.8 Z M18.8 32.1 H34.2 V33.8 H18.8 Z M18.8 35.8 H29.2 V37.5 H18.8 Z"
      />

      {/* Signal indicator pip inside screen */}
      <rect x="20.5" y="21.2" width="7.5" height="2" rx="0.6" />
      <circle cx="31.5" cy="22.2" r="1.2" />

      {/* Radiating RF transmission wave arcs */}
      <path
        d="M42.8 13.8 C45.8 16.4 45.8 21.8 42.8 24.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
      />
      <path
        d="M47.4 10.2 C52.2 14.6 52.2 23.6 47.4 28.0"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.3"
        strokeLinecap="round"
        opacity="0.82"
      />
      <path
        d="M52.2 6.8 C58.6 13.0 58.6 25.2 52.2 31.4"
        fill="none"
        stroke="currentColor"
        strokeWidth="2.2"
        strokeLinecap="round"
        opacity="0.54"
      />
    </svg>
  );
}
