import type { OverlayMode } from '../context/SleepModeContext'

/**
 * What the café is doing, as the rabbit hole stage draws it. Derived from the
 * overlay mode (keys 8/9/0, display control `desired.overlay`); the wire
 * values don't change. The clubhouse overlay keeps the menu up, so it is open.
 */
export type CafeState = 'open' | 'away' | 'closed' | 'closed-for-days'

const CAFE_STATE_BY_OVERLAY: Record<OverlayMode, CafeState> = {
  none: 'open',
  clubhouse: 'open',
  sleep: 'away',
  closed: 'closed',
  massage: 'closed-for-days',
}

export function cafeStateFor(overlayMode: OverlayMode): CafeState {
  return CAFE_STATE_BY_OVERLAY[overlayMode]
}

/** The hole keeps turning in every cafe state, eased to this multiple of its speed. */
export const CAFE_STATE_HOLE_SPEED: Record<CafeState, number> = {
  open: 1,
  away: 0.4,
  closed: 0.25,
  'closed-for-days': 0.25,
}
