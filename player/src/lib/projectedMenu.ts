import type {
  MenuBoard,
  MenuItem,
  MenuItemGroup,
  MenuSection,
  MetaCategory,
  StockStatus,
} from '../types'

export const PROJECTED_MENU_SECTIONS = [
  { id: 'noble-coffee', name: 'Noble Coffee', metaCategory: 'drink-me' },
  { id: 'eat-me', name: 'Eat Me', metaCategory: 'eat-me' },
  { id: 'chocolates', name: 'Chocolates', metaCategory: 'drink-me' },
  { id: 'tea-time', name: 'Tea Time', metaCategory: 'drink-me' },
  { id: 'zi-spice-chai', name: 'Zi Spice Chai', metaCategory: 'drink-me' },
  { id: 'cold-drinks', name: 'Cold Drinks', metaCategory: 'drink-me' },
] as const satisfies ReadonlyArray<{
  id: string
  name: string
  metaCategory: MetaCategory
}>

export type ProjectedMenuSectionId = typeof PROJECTED_MENU_SECTIONS[number]['id']

export interface ProjectedMenuVariantV1 {
  id: string
  productId: number
  label: string
  price: number
  stockStatus: StockStatus
}

export interface ProjectedMenuItemV1 {
  id: string
  templateId: number
  name: string
  basePrice: number
  variants: ProjectedMenuVariantV1[]
  stockStatus: StockStatus
}

export interface ProjectedMenuSectionV1 {
  id: ProjectedMenuSectionId
  name: typeof PROJECTED_MENU_SECTIONS[number]['name']
  items: ProjectedMenuItemV1[]
}

export interface ProjectedMenuDocumentV1 {
  schemaVersion: 1
  generatedAt: string
  availabilityRevision: string
  sections: ProjectedMenuSectionV1[]
}

export interface ProjectedMenuItemV2 extends ProjectedMenuItemV1 {
  /** Optional photo path (e.g. `/api/projected-menu/image/196?v=abc`), relative to the projected-menu URL. */
  imageUrl?: string | null
  /** Optional one-line description, sent for a section's featured item. */
  description?: string | null
}

/** v2 sections are defined by WR-POS; items arrive already in wall order. */
export interface ProjectedMenuSectionV2 {
  id: string
  name: string
  side: MetaCategory
  position: number
  items: ProjectedMenuItemV2[]
  /** Optional: the id of the item the featured layout pictures. */
  featuredItemId?: string | null
  /** Optional, showcase menus: one more item listed small under the star. */
  alsoItemId?: string | null
}

export interface ProjectedMenuDocumentV2 {
  schemaVersion: 2
  generatedAt: string
  availabilityRevision: string
  sections: ProjectedMenuSectionV2[]
  /** The named menu on the wall (WR-POS #682); `showcase` draws only each drink section's star, big, under its name. */
  menu?: { id: string; name: string; showcase?: boolean }
}

export type ProjectedMenuDocument = ProjectedMenuDocumentV1 | ProjectedMenuDocumentV2

/** The stable id assigned by Works when creating the named “Café + Bar” menu. */
export function isCafeBarMenu(menu: unknown): boolean {
  return isRecord(menu) && menu.id === 'cafe-bar' && isNonEmptyString(menu.name) && !menu.showcase
}

/** Every side WR-POS may send, in wall order; any other value is rejected. */
const SIDES: readonly MetaCategory[] = ['drink-me', 'eat-me', 'bar']

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isNonEmptyString = (value: unknown): value is string =>
  typeof value === 'string' && value.length > 0

const isPrice = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value) && value >= 0

const isOdooId = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value > 0

const isStockStatus = (value: unknown): value is StockStatus =>
  value === 'available' || value === 'sold-out' || value === 'untracked'

const isSectionSlug = (value: unknown): value is string =>
  typeof value === 'string' && value.length <= 64 && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)

const isSide = (value: unknown): value is MetaCategory =>
  SIDES.includes(value as MetaCategory)

const isPosition = (value: unknown): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= 0

const isAvailabilityRevision = (value: unknown): value is string =>
  typeof value === 'string' && /^[A-Za-z0-9_-]{43}$/.test(value)

function isVariant(value: unknown): value is ProjectedMenuVariantV1 {
  return isRecord(value)
    && isNonEmptyString(value.id)
    && isOdooId(value.productId)
    && isNonEmptyString(value.label)
    && isPrice(value.price)
    && isStockStatus(value.stockStatus)
}

function isItem(value: unknown): value is ProjectedMenuItemV1 {
  return isRecord(value)
    && isNonEmptyString(value.id)
    && isOdooId(value.templateId)
    && isNonEmptyString(value.name)
    && isPrice(value.basePrice)
    && isStockStatus(value.stockStatus)
    && Array.isArray(value.variants)
    && value.variants.every(isVariant)
}

function isSectionV1(value: unknown): value is ProjectedMenuSectionV1 {
  const configuredSection = isRecord(value)
    ? PROJECTED_MENU_SECTIONS.find(({ id }) => id === value.id)
    : undefined

  return isRecord(value)
    && configuredSection !== undefined
    && value.name === configuredSection.name
    && Array.isArray(value.items)
    && value.items.every(isItem)
}

function isSectionV2(value: unknown): value is ProjectedMenuSectionV2 {
  return isRecord(value)
    && isSectionSlug(value.id)
    && isNonEmptyString(value.name)
    && isSide(value.side)
    && isPosition(value.position)
    && Array.isArray(value.items)
    && value.items.every(isItem)
}

function hasUniqueSectionIds(value: unknown[]): boolean {
  // Empty sections are deliberately omitted by the compiler. Ordering is
  // normalized below, but duplicates are ambiguous and must be rejected.
  const ids = value.map((section) => isRecord(section) ? section.id : null)
  return new Set(ids).size === ids.length
}

function hasAtLeastOneMenuItem(value: unknown[]): boolean {
  return value.some((section) => (
    isRecord(section)
    && Array.isArray(section.items)
    && section.items.length > 0
  ))
}

const SECTION_VALIDATORS: Record<number, (value: unknown) => boolean> = {
  1: isSectionV1,
  2: isSectionV2,
}

export function parseProjectedMenuDocument(value: unknown): ProjectedMenuDocument {
  const isVersionedSection = isRecord(value) && typeof value.schemaVersion === 'number'
    ? SECTION_VALIDATORS[value.schemaVersion]
    : undefined

  if (
    !isRecord(value)
    || !isVersionedSection
    || !isNonEmptyString(value.generatedAt)
    || Number.isNaN(Date.parse(value.generatedAt))
    || !isAvailabilityRevision(value.availabilityRevision)
    || !Array.isArray(value.sections)
    || !value.sections.every(isVersionedSection)
    || !hasUniqueSectionIds(value.sections)
    // A deliberately empty Café + Bar menu has its own counter notice.
    || (!hasAtLeastOneMenuItem(value.sections) && !(value.schemaVersion === 2 && isCafeBarMenu(value.menu)))
  ) {
    throw new Error('Projected menu response does not match schema version 1 or 2')
  }

  if (value.schemaVersion !== 2) return value as unknown as ProjectedMenuDocument
  return {
    ...value,
    sections: (value.sections as Record<string, unknown>[]).map((section) => ({
      ...withoutInvalidOptional(withoutInvalidOptional(section, 'featuredItemId'), 'alsoItemId'),
      items: (section.items as Record<string, unknown>[]).map((item) => withoutInvalidOptional(withoutInvalidOptional(item, 'imageUrl'), 'description')),
    })),
  } as unknown as ProjectedMenuDocumentV2
}

/** Optional v2 fields are lenient: a present value that is not a string or null is dropped, not rejected. */
function withoutInvalidOptional(record: Record<string, unknown>, key: string): Record<string, unknown> {
  if (!(key in record) || typeof record[key] === 'string' || record[key] === null) return record
  const copy = { ...record }
  delete copy[key]
  return copy
}

export function toMenuItem(item: ProjectedMenuItemV1): MenuItem | MenuItemGroup {
  // Odoo emits the sole product variant even for a template with no meaningful
  // customer choice. Only multiple variants should become a grouped entry.
  if (item.variants.length > 1) {
    const prices = item.variants.map((variant) => variant.price)
    return {
      _id: item.id,
      _type: 'menuItemGroup',
      title: item.name,
      itemNames: item.variants.map((variant) => variant.label).join(' · '),
      priceRange: {
        minPrice: Math.min(...prices),
        maxPrice: Math.max(...prices),
      },
      stockStatus: item.stockStatus,
      variants: item.variants.map((variant) => ({
        id: variant.id,
        label: variant.label,
        price: variant.price,
        stockStatus: variant.stockStatus,
      })),
    }
  }

  return {
    _id: item.id,
    _type: 'menuItem',
    title: item.name,
    price: item.basePrice,
    isAvailable: item.stockStatus !== 'sold-out',
    stockStatus: item.stockStatus,
  }
}

export function toProjectedMenuSections(
  document: ProjectedMenuDocument,
): MenuSection[] {
  if (document.schemaVersion === 2) return toProjectedMenuSectionsV2(document)

  return PROJECTED_MENU_SECTIONS.flatMap((configuredSection) => {
    const section = document.sections.find(({ id }) => id === configuredSection.id)
    if (!section || section.items.length === 0) return []

    return [{
      heading: configuredSection.name,
      metaCategory: configuredSection.metaCategory,
      items: [...section.items]
        .sort((left, right) => left.name.localeCompare(right.name))
        .map(toMenuItem),
    }]
  })
}

function toProjectedMenuSectionsV2(document: ProjectedMenuDocumentV2): MenuSection[] {
  // The document owns the layout: sides in wall order, then position within a
  // side (Array.prototype.sort is stable, so ties keep array order). Items are
  // already in wall order and must not be re-sorted.
  return SIDES.flatMap((side) => document.sections
    .filter((section) => section.side === side && section.items.length > 0)
    .sort((left, right) => left.position - right.position)
    .map((section) => ({
      heading: section.name,
      metaCategory: section.side,
      items: section.items.map(toMenuItem),
    })))
}

const LEGACY_PROJECTED_SECTION_HEADINGS = new Set([
  ...PROJECTED_MENU_SECTIONS.map(({ name }) => name.toLocaleLowerCase()),
  'tea time (hot or iced)',
])

const isProjectedSection = (section: MenuSection) =>
  LEGACY_PROJECTED_SECTION_HEADINGS.has(section.heading.trim().toLocaleLowerCase())

/**
 * Replaces all Odoo-owned menu sections wholesale. If projected data is
 * unavailable, old copies are removed rather than used as fallback.
 */
export function withProjectedMenu(
  board: MenuBoard,
  projectedSections: MenuSection[],
): MenuBoard {
  const sections = board.sections ?? []
  const firstProjectedIndex = sections.findIndex(isProjectedSection)
  const withoutProjected = sections.filter((section) => !isProjectedSection(section))

  if (projectedSections.length === 0) return { ...board, sections: withoutProjected }

  const insertAt = firstProjectedIndex < 0 ? 0 : firstProjectedIndex
  return {
    ...board,
    sections: [
      ...withoutProjected.slice(0, insertAt),
      ...projectedSections,
      ...withoutProjected.slice(insertAt),
    ],
  }
}
