import { isOvernight } from './cafeHours'

/** Daytime and evening: how long staff may wait for the first change to show. */
export const DISPLAY_POLL_MS = 10_000
/** Overnight (`isOvernight`), when nobody is changing the wall. */
export const DISPLAY_POLL_OVERNIGHT_MS = 60_000
/** Just after a change: whoever is at the menu board panel is probably still using it. */
export const DISPLAY_POLL_FAST_MS = 2_000
export const DISPLAY_POLL_FAST_WINDOW_MS = 2 * 60_000
export const DISPLAY_REQUEST_TIMEOUT_MS = 5_000

/**
 * The wait before the next display-control poll. Each poll is a WR-POS function
 * call and a database read, so the resting rate is slow. A failed poll never
 * waits the overnight minute, which keeps the longest a command can go unseen
 * inside EFFECT_COMMAND_MAX_AGE_MS (useRemoteGulp).
 */
export function displayPollDelayMs({ now, lastChangeAt, failed }: {
  now: number
  /** When this player last received a new revision; null if it hasn't. */
  lastChangeAt: number | null
  failed: boolean
}): number {
  const sinceChange = lastChangeAt === null ? Infinity : now - lastChangeAt
  if (!failed && sinceChange >= 0 && sinceChange < DISPLAY_POLL_FAST_WINDOW_MS) return DISPLAY_POLL_FAST_MS
  return !failed && isOvernight(new Date(now)) ? DISPLAY_POLL_OVERNIGHT_MS : DISPLAY_POLL_MS
}
