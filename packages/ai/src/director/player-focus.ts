export type PlayerFocusConfig = {
  fraction: number;
  minTargets: number;
  maxTargets: number;
  minAllyAvailability: number;
  maxAllyAvailability: number;
  minEnemyPressure: number;
  maxEnemyPressure: number;
};

export type PlayerFocusInput = {
  enemyVehicles: number;
  allyVehicles: number;
  allyStrength: number;
  enemyStrength: number;
  config: PlayerFocusConfig;
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

export function computePlayerFocusQuota({
  enemyVehicles,
  allyVehicles,
  allyStrength,
  enemyStrength,
  config,
}: PlayerFocusInput): number {
  const enemyCount = Math.max(0, Math.floor(enemyVehicles));
  if (enemyCount === 0) return 0;

  const allyAvailability = clamp(
    Math.max(0, allyVehicles) / Math.max(1, enemyCount),
    config.minAllyAvailability,
    config.maxAllyAvailability,
  );
  const enemyPressure =
    allyStrength > 0
      ? clamp(
          Math.max(0, enemyStrength) / allyStrength,
          config.minEnemyPressure,
          config.maxEnemyPressure,
        )
      : config.minEnemyPressure;
  const raw = Math.round(
    enemyCount * config.fraction * allyAvailability * enemyPressure,
  );
  const minTargets = Math.min(config.minTargets, enemyCount);
  const maxTargets = Math.min(config.maxTargets, enemyCount);

  return clamp(raw, minTargets, maxTargets);
}
