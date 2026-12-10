// apps/toyota-wars/lib/missions/data/first-contact/ids.ts
export const FIRST_CONTACT_FLOW_IDS = {
  flow: "first-contact-intro",
  patrolOpening: "first-contact-briefing",
  hostileContact: "first-contact-confirmation",
} as const;

export const FIRST_CONTACT_RECON_IDS = {
  briefing: "first-contact-briefing",
  reconTask: "first-contact-recon",
  exitDroneTask: "first-contact-exit-drone",
  confirmation: "first-contact-confirmation",
} as const;

export const FIRST_CONTACT_ENGAGEMENT_IDS = {
  enemyApproach: "first-contact-enemy-approach",
  acknowledgeContactQte: "acknowledge-contact",
  commandWarning: "first-contact-command-warning",
} as const;

export const FIRST_CONTACT_DEBRIEF_IDS = {
  complete: "first-contact-complete",
} as const;

export const FIRST_CONTACT_OUTRO_IDS = {
  extraction: "first-contact-extraction",
} as const;

export const FIRST_CONTACT_OBJECTIVE_IDS = {
  clearScouts: "clear-scouts",
} as const;