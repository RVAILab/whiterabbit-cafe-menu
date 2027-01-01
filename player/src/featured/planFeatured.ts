import { isCafeBarMenu, type ProjectedMenuDocumentV2, type ProjectedMenuItemV1, type ProjectedMenuItemV2 } from '../lib/projectedMenu'

/** One section on the featured wall: its pictured item (absent for later food sections) and the rest as lines. */
export interface FeaturedBlock {
  id: string
  label: string
  featured?: ProjectedMenuItemV2
  /** The food photo can illustrate the section even when a different dish leads. */
  picture?: ProjectedMenuItemV2
  showDescriptions?: boolean
  /** Lead block only: the next item, shown big (name, price, description) under the featured one. */
  runnerUp?: ProjectedMenuItemV2
  items: ProjectedMenuItemV2[]
}

export interface DrinkSide {
  label: 'Café' | 'Bar'
  featured?: ProjectedMenuItemV2
  columns: [FeaturedBlock[], FeaturedBlock[]]
}

interface MixedPlan {
  cafe: DrinkSide
  bar: DrinkSide
  food: FeaturedBlock[]
}

export interface FeaturedPlan {
  /** drinks[0] is the big block on the left, drinks[1..4] the 2×2 grid. */
  drinks: FeaturedBlock[]
  /** The food capsule: food[0] is pictured, later sections are a label and a plain list. */
  food: FeaturedBlock[]
}

/** The lead block plus the 2×2 grid. */
const MAX_DRINK_BLOCKS = 5

function sectionsOn(document: ProjectedMenuDocumentV2, side: 'drink-me' | 'eat-me' | 'bar') {
  return document.sections
    .filter((section) => section.side === side && section.items.length > 0)
    .sort((left, right) => left.position - right.position)
}

function pictured(section: ProjectedMenuDocumentV2['sections'][number]): FeaturedBlock {
  const featured = section.items.find(({ id }) => id === section.featuredItemId) ?? section.items[0]
  return { id: section.id, label: section.name, featured, items: section.items.filter((item) => item !== featured) }
}

// A snapshot of the approved Oct 2–Dec 30 selection, by product template
// (all sizes together). Only names, prices and stock from this poll may render.
const picks = {
  espresso: [291, 677, 272, 309, 1194],
  classics: [19, 24, 22, 25, 21],
  cocktails: [1134, 1163, 1164, 834],
  favorites: [907, 533, 40, 785, 1261],
  savory: [1275, 1195, 1233, 1250, 1256, 1260],
  sweet: [1166, 769, 660],
}

function select(items: ProjectedMenuItemV2[], ids: number[]) {
  const byTemplate = new Map(items.map(item => [item.templateId, item]))
  return ids.flatMap(id => {
    const item = byTemplate.get(id)
    if (!item || item.stockStatus === 'sold-out') return []
    const variants = item.variants.filter(v => v.stockStatus !== 'sold-out')
    if (item.variants.length && !variants.length) return []
    return [{ ...item, variants, basePrice: variants[0]?.price ?? item.basePrice }]
  })
}

function pickedSide(label: DrinkSide['label'], items: ProjectedMenuItemV2[]): DrinkSide {
  const cafe = label === 'Café'
  const [featured, ...signatures] = select(items, cafe ? picks.espresso : picks.cocktails)
  const standards = select(items, cafe ? picks.classics : picks.favorites)
  return {
    label, featured,
    columns: [
      signatures.length ? [{ id: 'house', label: cafe ? 'Signature espresso' : 'Signature cocktails', items: signatures, showDescriptions: true }] : [],
      standards.length ? [{ id: 'standards', label: cafe ? 'Classics' : 'Bar favorites', items: standards }] : [],
    ],
  }
}

/** Other mixed menus keep staff's sections in order, including every bar section. */
function sectionSide(label: DrinkSide['label'], sections: ProjectedMenuDocumentV2['sections']): DrinkSide {
  const [first, ...rest] = sections
  const lead = pictured(first)
  const columns: DrinkSide['columns'] = [[], []]
  const blocks = [lead, ...rest.map(({ id, name, items }) => ({ id, label: name, items }))]
  blocks.forEach((block, index) => columns[index % 2].push(block))
  return { label, featured: lead.featured, columns }
}

function planFood(document: ProjectedMenuDocumentV2): FeaturedBlock[] {
  const [first, ...later] = sectionsOn(document, 'eat-me')
  return first ? [pictured(first), ...later.map(s => ({ id: s.id, label: s.name, items: s.items }))] : []
}

export function planMixed(document: ProjectedMenuDocumentV2): MixedPlan | null {
  if (document.menu?.showcase) return null
  const cafe = sectionsOn(document, 'drink-me')
  const bar = sectionsOn(document, 'bar')
  if (!isCafeBarMenu(document.menu)) {
    if (!cafe.length || !bar.length) return null
    return { cafe: sectionSide('Café', cafe), bar: sectionSide('Bar', bar), food: planFood(document) }
  }
  const dishes = sectionsOn(document, 'eat-me').flatMap(s => s.items)
  const food: FeaturedBlock[] = []
  for (const [id, label, ids] of [['savory', 'Eat Me', picks.savory], ['sweet', 'Sweet', picks.sweet]] as const) {
    const [featured, ...items] = select(dishes, ids)
    if (featured) food.push({ id, label, featured, items })
  }
  if (food.length) food[0].picture = [food[0].featured, ...food[0].items].find(item => item?.imageUrl)
  return {
    cafe: pickedSide('Café', cafe.flatMap(s => s.items)),
    bar: pickedSide('Bar', bar.flatMap(s => s.items)),
    food,
  }
}

/**
 * The original Featured grid: the lead plus four blocks. Mixed menus
 * take the separate plan above before this cap can discard a bar section.
 */
export function planFeatured(document: ProjectedMenuDocumentV2): FeaturedPlan {
  // Bar sections are drinks too, after the café's (a Bar menu has only them, so they lead).
  const drinkSections = [...sectionsOn(document, 'drink-me'), ...sectionsOn(document, 'bar')]
  const [lead, ...grid] = drinkSections.slice(0, MAX_DRINK_BLOCKS).map(pictured)
  // The lead block has room for a second big item beside its cup: the first in its list (set by order in Back office).
  const drinks = lead ? [{ ...lead, runnerUp: lead.items[0], items: lead.items.slice(1) }, ...grid] : []
  return { drinks, food: planFood(document) }
}

/** A showcase menu (e.g. a festival special): its title and each drink section's star; null for any other menu. */
export interface ShowcaseCard {
  item: ProjectedMenuItemV2
  /** One more item from the section, listed small under the star. */
  also?: ProjectedMenuItemV2
}

export function planShowcase(document: ProjectedMenuDocumentV2): { title: string; drinks: ShowcaseCard[]; bar: FeaturedBlock[] } | null {
  const menu = document.menu
  if (menu?.showcase !== true || typeof menu.name !== 'string') return null
  // shortcut: four cards fill the stars' grid; a fifth star and beyond are dropped.
  const drinks = sectionsOn(document, 'drink-me').map((section): ShowcaseCard => {
    const { featured, items } = pictured(section)
    const also = section.alsoItemId ? items.find(({ id }) => id === section.alsoItemId) : undefined
    return also ? { item: featured!, also } : { item: featured! }
  }).slice(0, 4)
  // Bar sections (a festival bar menu) are plain lists in a column beside the stars.
  const bar = sectionsOn(document, 'bar').map((s) => ({ id: s.id, label: s.name, items: s.items }))
  return { title: menu.name, drinks, bar }
}

/** Whole numbers without decimals ("6"), else two decimals ("5.50"). */
export function formatPrice(price: number): string {
  return Number.isInteger(price) ? String(price) : price.toFixed(2)
}

const SIZE_LABEL = /\d+\s*oz/i

/** Sizes show every price ("4.75 / 5.50"), other choices "from <min>", a single variant its base price. */
export function itemPrice(item: ProjectedMenuItemV1): string {
  if (item.variants.length <= 1) return formatPrice(item.basePrice)
  const prices = item.variants.map(({ price }) => price)
  if (new Set(prices).size === 1) return formatPrice(prices[0])
  if (item.variants.every(({ label }) => SIZE_LABEL.test(label))) {
    return [...new Set(prices)].sort((a, b) => a - b).map(formatPrice).join(' / ')
  }
  return `from ${formatPrice(Math.min(...prices))}`
}
