// @vitest-environment jsdom
import { act, cleanup, fireEvent, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sampleProjectedMenu } from '../test/fixtures/sampleProjectedMenu'
import {
  advance,
  bootProjection,
  displayControlV1,
  fakeProjectionTimers,
  stubLocalStorage,
  stubProjectionServer,
} from '../test/projectionHarness'

const press = (key: string) => act(() => { fireEvent.keyDown(document.body, { key }) })
const OLD_OVERLAYS = ['sleep-mode-overlay', 'closed-overlay', 'massage-overlay']

beforeEach(() => {
  fakeProjectionTimers()
  stubLocalStorage()
  stubProjectionServer({ projectedMenu: structuredClone(sampleProjectedMenu), displayControl: displayControlV1() })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

const CASES = [
  { key: '0', state: 'away', title: 'Down the Rabbit Hole', subtitle: 'Your barista will return shortly' },
  { key: '9', state: 'closed', title: 'The Rabbit Has Retired', subtitle: "We're closed for today — see you tomorrow" },
  {
    key: '8',
    state: 'closed-for-days',
    title: 'The Cafe Is Having a Massage',
    subtitle: "We're closed for a few days — back soon, rested and refreshed",
  },
] as const

describe('cafe states in the rabbit hole', () => {
  it('is open with no card by default', async () => {
    await bootProjection('/projection?layout=rabbit-hole')

    expect(screen.getByTestId('rabbit-hole-stage').dataset.cafeState).toBe('open')
    expect(screen.getByTestId('rabbit-hole-layer-status').childElementCount).toBe(0)
  })

  it.each(CASES)('key $key draws the $state card inside the pinned stage, not an overlay', async ({ key, state, title, subtitle }) => {
    await bootProjection('/projection?layout=rabbit-hole')

    press(key)

    const layer = screen.getByTestId('rabbit-hole-layer-status')
    expect(layer.closest('[data-testid="pinned-surface"]')).toBeTruthy()
    const card = within(layer).getByTestId('rh-status-card')
    expect(card.dataset.cafeState).toBe(state)
    expect(within(card).getByText(title)).toBeTruthy()
    expect(within(card).getByText(subtitle)).toBeTruthy()
    expect(screen.getByTestId('rabbit-hole-stage').dataset.cafeState).toBe(state)
    for (const id of OLD_OVERLAYS) expect(screen.queryByTestId(id)).toBeNull()
    // The card is the only copy of the words on screen.
    expect(screen.getAllByText(title)).toHaveLength(1)

    press(key)
    expect(layer.childElementCount).toBe(0)
    expect(screen.getByTestId('rabbit-hole-stage').dataset.cafeState).toBe('open')
  })

  it('follows display control: desired.overlay "massage" is closed for days', async () => {
    stubProjectionServer({
      projectedMenu: structuredClone(sampleProjectedMenu),
      displayControl: displayControlV1({ desired: { overlay: 'massage', visualization: 'none', visualizationMode: 'background' } }),
    })
    await bootProjection('/projection?layout=rabbit-hole')
    await advance(0)

    expect(screen.getByTestId('rh-status-card').dataset.cafeState).toBe('closed-for-days')
    expect(screen.queryByTestId('massage-overlay')).toBeNull()
  })

  it('carries no viewport units on the card (its stage-px sizes are in rabbitHole.css)', async () => {
    await bootProjection('/projection?layout=rabbit-hole')
    press('9')

    const layer = screen.getByTestId('rabbit-hole-layer-status')
    for (const el of layer.querySelectorAll<HTMLElement>('*')) expect(el.getAttribute('style') ?? '').not.toContain('vw')
  })
})

describe('cafe states in the featured layout', () => {
  it.each([
    ['0', 'sleep-mode-overlay'],
    ['9', 'closed-overlay'],
    ['8', 'massage-overlay'],
  ])('key %s still shows the old overlay', async (key, overlay) => {
    await bootProjection('/projection?layout=featured')

    press(key)

    expect(screen.getByTestId(overlay)).toBeTruthy()
    expect(screen.queryByTestId('rh-status-card')).toBeNull()
  })
})
