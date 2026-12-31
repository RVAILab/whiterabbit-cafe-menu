// @vitest-environment jsdom
import { cleanup, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { sampleProjectedMenu } from '../test/fixtures/sampleProjectedMenu'
import {
  displayControlV1,
  projectedMenuV1,
  renderProjection,
  stubLocalStorage,
  stubProjectionServer,
} from '../test/projectionHarness'

beforeEach(() => {
  stubLocalStorage()
  stubProjectionServer({ projectedMenu: sampleProjectedMenu, displayControl: displayControlV1() })
  vi.spyOn(console, 'log').mockImplementation(() => {})
  vi.spyOn(console, 'warn').mockImplementation(() => {})
  vi.spyOn(console, 'error').mockImplementation(() => {})
})

afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
  vi.restoreAllMocks()
})

describe('/projection?layout=featured', () => {
  it('turns only marked still artwork, leaving photos upright and animated WebP to play itself', async () => {
    const projectedMenu = structuredClone(sampleProjectedMenu)
    const drinks = projectedMenu.sections.filter(section => section.side === 'drink-me')
    const [art, photo, animation] = drinks.map(section => section.items[0])
    art.imageUrl = '/pictures/cup?v=new&art=1'
    photo.imageUrl = '/pictures/latte?v=new'
    animation.imageUrl = '/pictures/turntable?art=1'
    const server = stubProjectionServer({ projectedMenu, displayControl: displayControlV1() })
    vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
      if (!String(input).includes('/pictures/')) return server(input)
      const header = String(input).includes('turntable') ? 'RIFF....WEBPVP8X....\x02' : 'still'
      return Promise.resolve(new Response(header))
    })
    renderProjection('/projection?layout=featured')
    const cup = await screen.findByAltText(art.name)
    await waitFor(() => {
      expect(cup.classList.contains('ft-spin')).toBe(true)
      expect(screen.getByAltText(animation.name).className).toBe('ft-pic ft-animated')
    })
    const latte = screen.getByAltText(photo.name)
    expect(latte.className).toBe('ft-pic')
    expect(latte.style.animationDelay).toBe('')
    fireEvent.error(latte)
    expect(screen.queryByAltText(photo.name)).toBeNull()
    expect(screen.getByTestId('featured-menu').querySelector('svg.ft-pic')).toBeTruthy()
  })

  it('renders the sample menu on the featured wall', async () => {
    renderProjection('/projection?layout=featured')

    const menu = await screen.findByTestId('featured-menu')
    // Lead block = first drink section; its first item is featured, the rest listed.
    const lead = within(menu).getByRole('region', { name: 'Noble Coffee' })
    expect(within(lead).getByText('Latte')).toBeTruthy()
    expect(within(lead).getByText('Americano')).toBeTruthy()
    // The next drink sections fill the grid; food goes in the capsule.
    expect(within(menu).getByRole('region', { name: 'Chocolates' })).toBeTruthy()
    expect(within(menu).getByRole('region', { name: 'Zi Spice Chai' })).toBeTruthy()
    const food = within(menu).getByRole('region', { name: 'Food' })
    expect(within(food).getByText('Savory')).toBeTruthy()
    expect(within(food).getByText('Sweet')).toBeTruthy()
    // Only one copy of the menu is on screen.
    expect(screen.getAllByText('Noble Coffee')).toHaveLength(1)
  })

  it('never falls back: a block that overflows at the smallest type stays up, clipped, with a warning', async () => {
    // jsdom has no layout: every featured box is 100px tall and needs 1000px.
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-ft-box') ? 100 : 0
    })
    vi.spyOn(HTMLElement.prototype, 'scrollHeight', 'get').mockImplementation(function (this: HTMLElement) {
      return this.hasAttribute('data-ft-box') ? 1000 : 0
    })
    renderProjection('/projection?layout=featured')

    const menu = await screen.findByTestId('featured-menu')
    expect(menu.style.getPropertyValue('--ft-s')).toBe('0.7')
    expect(console.warn).toHaveBeenCalledWith(expect.stringMatching(/does not fit the featured layout \(Noble Coffee/))
    expect(screen.getByTestId('featured-menu')).toBe(menu)
  })
})

describe('/projection before a v2 menu', () => {
  it('shows an empty dark stage, with the overlays still working', async () => {
    stubProjectionServer({
      projectedMenu: projectedMenuV1(),
      displayControl: displayControlV1({ desired: { overlay: 'closed', visualization: 'none', visualizationMode: 'background' } }),
    })
    renderProjection('/projection')

    expect(await screen.findByTestId('projector-empty')).toBeTruthy()
    expect(await screen.findByText(/closed for today/)).toBeTruthy()
    expect(screen.queryByTestId('featured-menu')).toBeNull()
    expect(screen.queryByText('Latte')).toBeNull()
  })
})
