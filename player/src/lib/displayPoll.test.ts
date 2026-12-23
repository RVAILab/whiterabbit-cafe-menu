import { describe, expect, it } from 'vitest'
import { EFFECT_COMMAND_MAX_AGE_MS } from '../rabbitHole/useRemoteGulp'
import {
  DISPLAY_POLL_FAST_MS,
  DISPLAY_POLL_FAST_WINDOW_MS,
  DISPLAY_POLL_MS,
  DISPLAY_POLL_OVERNIGHT_MS,
  DISPLAY_REQUEST_TIMEOUT_MS,
  displayPollDelayMs,
} from './displayPoll'

const day = Date.parse('2026-10-12T20:00:00Z') // 1pm Pacific
const night = Date.parse('2026-10-12T10:00:00Z') // 3am Pacific
const delay = (now: number, sinceChange: number | null = null, failed = false) =>
  displayPollDelayMs({ now, lastChangeAt: sinceChange === null ? null : now - sinceChange, failed })

describe('displayPollDelayMs', () => {
  it('rests at 10s by day and 60s overnight', () => {
    expect(delay(day)).toBe(DISPLAY_POLL_MS)
    expect(delay(night)).toBe(DISPLAY_POLL_OVERNIGHT_MS)
  })

  it('is fast for two minutes after a change, day or night', () => {
    expect(delay(day, 0)).toBe(DISPLAY_POLL_FAST_MS)
    expect(delay(night, DISPLAY_POLL_FAST_WINDOW_MS - 1)).toBe(DISPLAY_POLL_FAST_MS)
    expect(delay(day, DISPLAY_POLL_FAST_WINDOW_MS)).toBe(DISPLAY_POLL_MS)
  })

  it('retries a failed poll after 10s, never fast and never the overnight minute', () => {
    expect(delay(night, null, true)).toBe(DISPLAY_POLL_MS)
    expect(delay(day, 0, true)).toBe(DISPLAY_POLL_MS)
  })

  it('leaves the fast window when the clock is set back', () => {
    expect(delay(day, -60_000)).toBe(DISPLAY_POLL_MS)
  })

  it('receives a one-shot command before it expires, even overnight with one failed poll', () => {
    const worst = DISPLAY_POLL_OVERNIGHT_MS + DISPLAY_REQUEST_TIMEOUT_MS + DISPLAY_POLL_MS + DISPLAY_REQUEST_TIMEOUT_MS
    // 30s to spare for a player clock that disagrees with the server's.
    expect(EFFECT_COMMAND_MAX_AGE_MS).toBeGreaterThanOrEqual(worst + 30_000)
  })
})
