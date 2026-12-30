// apps/toyota-wars/components/SalvageIcons.tsx

/**
 * Monochrome side-profile 23mm shell belt / ammo silhouette matching ReconDroneIcon.
 */
export function AmmoSalvageIcon({
  className = "h-4 w-4",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      {/* Three linked 23mm autocannon rounds */}
      <path d="M5.5 3.5 C6.5 3.5 7.2 5.4 7.5 8 H4.5 C4.8 5.4 5.5 3.5 5.5 3.5 Z" />
      <rect x="4.3" y="8.8" width="3.4" height="10.2" rx="0.6" />
      <rect x="4" y="19.6" width="4" height="1.4" rx="0.4" />

      <path d="M12 3.5 C13 3.5 13.7 5.4 14 8 H10 C10.3 5.4 11 3.5 12 3.5 Z" />
      <rect x="10.3" y="8.8" width="3.4" height="10.2" rx="0.6" />
      <rect x="10" y="19.6" width="4" height="1.4" rx="0.4" />

      <path d="M18.5 3.5 C19.5 3.5 20.2 5.4 20.5 8 H16.5 C16.8 5.4 17.5 3.5 18.5 3.5 Z" />
      <rect x="16.8" y="8.8" width="3.4" height="10.2" rx="0.6" />
      <rect x="16.5" y="19.6" width="4" height="1.4" rx="0.4" />

      {/* Belt link bar */}
      <rect x="3" y="12.2" width="18" height="2" rx="0.5" opacity="0.85" />
    </svg>
  );
}

/**
 * Monochrome field wrench silhouette matching ReconDroneIcon.
 */
export function RepairSalvageIcon({
  className = "h-4 w-4",
}: {
  className?: string;
}) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      aria-hidden="true"
      className={className}
    >
      <path d="M20.7 6.8a5.4 5.4 0 0 1-6.9 5.2l-6.6 6.6a2.1 2.1 0 1 1-3-3l6.6-6.6a5.4 5.4 0 0 1 5.2-6.9c.6 0 1.2.1 1.7.3l-2.9 2.9 2.6 2.6 2.9-2.9c.2.5.4 1.1.4 1.8Z" />
    </svg>
  );
}
