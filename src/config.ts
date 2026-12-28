export const REPO = {
  owner: 'vonvista',
  name: 'lift-tracker',
  /** Holds only the data file, so saving a workout never redeploys the site. */
  branch: 'data',
  path: 'lifts.enc.json',
} as const;

export const IDLE_LOCK_MS = 3 * 60 * 60 * 1000;
