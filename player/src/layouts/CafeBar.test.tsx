// @vitest-environment jsdom
import { cleanup, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { ProjectedMenuItemV2, ProjectedMenuSectionV2 } from '../lib/projectedMenu'
import { sampleProjectedMenu } from '../test/fixtures/sampleProjectedMenu'
import {
  advance, bootProjection, displayControlV2, fakeProjectionTimers, stubLocalStorage,
  stubProjectionServer, type ProjectionServer,
} from '../test/projectionHarness'

const item = (templateId: number, name: string, extra: Partial<ProjectedMenuItemV2> = {}): ProjectedMenuItemV2 => ({
  id: `item-${templateId}`, templateId, name, basePrice: 5, variants: [], stockStatus: 'untracked', ...extra,
})
const section = (side: ProjectedMenuSectionV2['side'], id: string, ...items: ProjectedMenuItemV2[]) =>
  ({ side, id, name: id, items, position: 0 })
const menu = { id: 'cafe-bar', name: 'Café + Bar' }
const mix = {
  ...sampleProjectedMenu, menu,
  sections: [
    section('drink-me', 'coffee', item(25, 'Mocha'), item(1192, 'Espressoda'), item(291, 'Rabbit'), item(677, 'Dubai'), item(19, 'Latte')),
    section('bar', 'beer', item(40, 'Lager'), item(907, 'Cider')),
    section('bar', 'cocktails', item(1163, 'Bourbon'), item(1134, 'Hatter'), item(834, 'Green Light')),
    section('eat-me', 'sweet', item(769, 'Roll'), item(1166, 'Honeycake')),
    section('eat-me', 'food', item(1275, 'Soup')),
  ],
}

let server: ProjectionServer
beforeEach(() => {
  fakeProjectionTimers()
  stubLocalStorage()
  server = { projectedMenu: mix, displayControl: displayControlV2({ desired: { layout: 'rabbit-hole' } }) }
  stubProjectionServer(server)
})
afterEach(() => {
  cleanup()
  vi.useRealTimers()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('Café + Bar on the projector', () => {
  it('keeps the five columns even on Rabbit Hole, ranks across sections and restores the old menu on switch', async () => {
    await bootProjection()
    const column = (name: string) => screen.getByRole('region', { name }).textContent
    expect(column('Signature espresso')).toContain('Dubai')
    expect(column('Classics')).toMatch(/Latte.*Mocha/)
    expect(column('Signature cocktails')).toMatch(/Bourbon.*Green Light/)
    expect(column('Bar favorites')).toMatch(/Cider.*Lager/)
    expect(column('Food')).toMatch(/Soup.*Honeycake.*Roll/)
    expect(screen.getAllByText('Rabbit')).toHaveLength(1)
    expect(screen.getAllByText('Hatter')).toHaveLength(1)
    expect(screen.queryByText('Espressoda')).toBeNull()
    server.projectedMenu = sampleProjectedMenu
    await advance(20_000)
    expect(screen.getByTestId('rabbit-hole-menu')).toBeTruthy()
    expect(screen.queryByText('Hatter')).toBeNull()
  })

  it('uses only current sellable items, sizes and prices and promotes the next signature', async () => {
    const latte = item(19, 'Small latte', { variants: [
      { id: 'a', productId: 1, price: 4.25, label: '8 oz', stockStatus: 'available' },
      { id: 'b', productId: 2, price: 6, label: '12 oz', stockStatus: 'sold-out' },
    ] })
    server.projectedMenu = { ...mix, sections: [
      section('drink-me', 'coffee', latte, item(291, 'Rabbit', { stockStatus: 'sold-out' }), item(677, 'Dubai')),
    ] }
    await bootProjection()
    const cafe = within(screen.getByRole('region', { name: 'Café' }))
    expect(cafe.getByText('4.25')).toBeTruthy()
    expect(cafe.getByText('Dubai').closest('.ft-hero')).toBeTruthy()
    expect(cafe.queryByText('Rabbit')).toBeNull()
    expect(screen.queryByText('Bar')).toBeNull()
  })

  it('keeps the last good menu on an invalid refresh and shows the counter notice on an intentional empty selection', async () => {
    await bootProjection()
    server.projectedMenu = { ...mix, sections: [{}] }
    await advance(20_000)
    expect(screen.getByText('Rabbit')).toBeTruthy()
    server.projectedMenu = { ...mix, sections: [] }
    await advance(20_000)
    expect(screen.getByText(/ask at the counter/)).toBeTruthy()
    expect(screen.queryByText('Rabbit')).toBeNull()
  })

  it('keeps both bar sections beyond five café sections on ordinary mixed Featured menus', async () => {
    const sections = Array.from({ length: 7 }, (_, i) =>
      section(i < 5 ? 'drink-me' : 'bar', `section-${i}`, item(i + 1, `Drink ${i}`)))
    server.projectedMenu = { ...sampleProjectedMenu, sections }
    await bootProjection('/projection?layout=featured')
    const bar = within(screen.getByRole('region', { name: 'Bar' }))
    expect(bar.getByText('Drink 5')).toBeTruthy()
    expect(bar.getByText('Drink 6')).toBeTruthy()
    expect(screen.getAllByText(/^Drink /)).toHaveLength(7)
  })
})
