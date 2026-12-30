export const CAMPAIGN_SAVE_VERSION = 1 as const;

/**
 * Serializable snapshot of a player's campaign progress.
 * Designed to map cleanly onto localStorage or `@toyota/client` persistence
 * without changing game-shell or menu code.
 */
export type CampaignSave = {
  version: typeof CAMPAIGN_SAVE_VERSION;
  /** Next operation to load when the player selects "Continue". */
  currentMissionId: string;
  /** Ordered list of completed operation IDs. */
  completedMissionIds: string[];
  updatedAt: number;
};

export interface CampaignRepository {
  load(): CampaignSave | null;
  save(state: CampaignSave): void;
  clear(): void;
}

export function createCampaignSave(
  firstMissionId: string,
  now = Date.now(),
): CampaignSave {
  return {
    version: CAMPAIGN_SAVE_VERSION,
    currentMissionId: firstMissionId,
    completedMissionIds: [],
    updatedAt: now,
  };
}

export function advanceCampaignSave(
  existing: CampaignSave | null,
  completedMissionId: string,
  nextMissionId: string | null,
  now = Date.now(),
): CampaignSave {
  const prevCompleted = existing?.completedMissionIds ?? [];
  const completedMissionIds = prevCompleted.includes(completedMissionId)
    ? prevCompleted
    : [...prevCompleted, completedMissionId];

  return {
    version: CAMPAIGN_SAVE_VERSION,
    currentMissionId: nextMissionId ?? completedMissionId,
    completedMissionIds,
    updatedAt: now,
  };
}

/**
 * Placeholder repository while persistence is disabled.
 * Swap with a localStorage or API-backed implementation when save/load lands.
 */
export function createNullCampaignRepository(): CampaignRepository {
  return {
    load: () => null,
    save: () => {},
    clear: () => {},
  };
}

export const campaignRepository: CampaignRepository =
  createNullCampaignRepository();
