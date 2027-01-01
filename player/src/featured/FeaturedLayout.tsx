import { useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { CalibrationApi } from '../context/calibrationContext'
import { DEFAULT_PROJECTED_MENU_URL } from '../hooks/useProjectedMenu'
import { useUpcomingEvent } from '../hooks/useUpcomingEvent'
import { fitBaseSize } from '../lib/autoFit'
import { formatRelativeEventTime } from '../lib/eventTime'
import type { ProjectedMenuDocumentV2, ProjectedMenuItemV2 } from '../lib/projectedMenu'
import { CalibrationGrid, CalibrationHandles } from '../rabbitHole/Calibration'
import { PinnedSurface } from '../rabbitHole/PinnedSurface'
import { useEventTitleFit } from '../rabbitHole/useEventTitleFit'
import { Stage, StageLayer } from '../rabbitHole/Stage'
import { useAnimatedImage } from './animatedImage'
import { formatClock } from './clock'
import { FeaturedBackdrop } from './FeaturedBackdrop'
import { itemPrice, planFeatured, planMixed, planShowcase, type DrinkSide, type FeaturedBlock, type ShowcaseCard } from './planFeatured'
import '../rabbitHole/rabbitHole.css'
import './featured.css'
import './mixed.css'

/** Liquid colour of the drawn cup, by drink block index (lead, then the grid). */
const CUP_COLORS = ['#c49a6c', '#5e4a86', '#c8873a', '#b97a3f', '#3f6fa0']

function pictureUrl(imageUrl: string | null | undefined): URL | null {
  if (!imageUrl) return null
  try {
    return new URL(imageUrl, DEFAULT_PROJECTED_MENU_URL)
  } catch {
    return null
  }
}

const SPIN_SECONDS = 90

/** The 240px picture: the item's photo, else (or if it fails to load) a drawn top-down cup, or a plate for food. */
function Picture({ item, color, plate = false }: { item: ProjectedMenuItemV2; color?: string; plate?: boolean }) {
  const url = pictureUrl(item.imageUrl)
  const src = url?.href ?? null
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const animated = useAnimatedImage(src)
  if (src && src !== failedSrc) {
    // Only the wall's overhead artwork turns. Keep still until we know
    // the picture doesn't already move on its own.
    const spin = url?.searchParams.get('art') === '1' && animated === false
    return <img
        className={animated ? 'ft-pic ft-animated' : spin ? 'ft-pic ft-spin' : 'ft-pic'}
        src={src}
        alt={item.name}
        // Each cup starts at its own angle so they don't turn in lockstep.
        style={spin ? { animationDelay: `-${((item.templateId * 0.618) % 1) * SPIN_SECONDS}s` } : undefined}
        onError={() => setFailedSrc(src)}
      />
  }
  return (
    <svg className="ft-pic" viewBox="0 0 100 100" aria-hidden="true">
      <circle cx="50" cy="50" r="49" fill={plate ? '#efeadf' : '#e4ddcd'} />
      <circle cx="50" cy="50" r="40" fill="#f7f4ed" stroke="#cfc6b2" strokeWidth="1" />
      {plate ? (
        <g transform="rotate(-20 50 50)">
          <rect x="22" y="30" width="30" height="40" rx="12" fill="#d9b77a" />
          <rect x="50" y="34" width="30" height="40" rx="12" fill="#d9b77a" />
          <ellipse cx="50" cy="51" rx="5" ry="15" fill="#f1e7d2" />
        </g>
      ) : (
        <>
          <circle cx="50" cy="50" r="34" fill={color} />
          <g className="ft-swirl">
            <path
              d="M50 50 m0 -2 a2 2 0 1 1 -2 2 a5 5 0 1 1 5 5 a9 9 0 1 1 -9 -9 a14 14 0 1 1 14 14 a19 19 0 1 1 -19 -19 a24 24 0 1 1 24 24"
              fill="none"
              stroke="#f3e6cf"
              strokeWidth="2.6"
              strokeLinecap="round"
            />
          </g>
        </>
      )}
    </svg>
  )
}

const Line = ({ item }: { item: ProjectedMenuItemV2 }) => (
  <div className="ft-li"><span className="ft-nm">{item.name}</span><span className="ft-pr">{itemPrice(item)}</span></div>
)

const Hero = ({ item }: { item: ProjectedMenuItemV2 }) => (
  <>
    <div className="ft-hero"><span className="ft-nm">{item.name}</span><span className="ft-pr">{itemPrice(item)}</span></div>
    {item.description && <div className="ft-desc">{item.description}</div>}
  </>
)

function LeadBlock({ block }: { block: FeaturedBlock }) {
  return (
    <section className="ft-lead ft-dim" aria-label={block.label} data-ft-box>
      <div className="ft-lead-head">
        {block.featured && <Picture key={block.featured.id} item={block.featured} color={CUP_COLORS[0]} />}
        <div className="ft-lead-title">
          <div className="ft-lbl">{block.label}</div>
          {block.featured && <Hero item={block.featured} />}
          {block.runnerUp && <div className="ft-runner-up"><Hero item={block.runnerUp} /></div>}
        </div>
      </div>
      {block.items.length > 0 && (
        // shortcut: a short list (a festival's few cocktails) gets one column; 6 is by eye, tune if a block looks sparse or long.
        <div className={`ft-lead-list${block.items.length <= 6 ? ' one-col' : ''}`}>{block.items.map((item) => <Line key={item.id} item={item} />)}</div>
      )}
    </section>
  )
}

function GridBlock({ block, color }: { block: FeaturedBlock; color: string }) {
  return (
    <section className="ft-block ft-dim" aria-label={block.label}>
      <div className="ft-lbl">{block.label}</div>
      {block.featured && <Picture key={block.featured.id} item={block.featured} color={color} />}
      {block.featured && <Hero item={block.featured} />}
      {block.items.map((item) => <Line key={item.id} item={item} />)}
    </section>
  )
}

function DrinkPair({ side }: { side: DrinkSide }) {
  const { label, featured, columns } = side
  if (!featured && !columns.some(column => column.length)) return null
  return (
    <section className={`ft-pair ft-dim ${label === 'Bar' ? 'ft-bar' : 'ft-cafe'}`} aria-label={label} data-ft-box>
      <div className="ft-lead-head">
        {featured && <Picture key={featured.id} item={featured} color={CUP_COLORS[label === 'Bar' ? 1 : 0]} />}
        <div className="ft-lead-title">
          <h2 className="ft-lbl">{label}</h2>
          {featured && <Hero item={featured} />}
        </div>
      </div>
      <div className="ft-lead-list">
        {columns.map((column, index) => (
          <div key={index} className="ft-pair-column">
            {column.map(block => (
              <section key={block.id} className="ft-block" aria-label={block.label}>
                <h3 className="ft-lbl">{block.label}</h3>
                {block.items.map(item => (
                  <div key={item.id}>
                    <Line item={item} />
                    {block.showDescriptions && item.description && (
                      <div className="ft-desc">{item.description.replace(/^W\//i, '')}</div>
                    )}
                  </div>
                ))}
              </section>
            ))}
          </div>
        ))}
      </div>
    </section>
  )
}

function FoodCapsule({ blocks }: { blocks: FeaturedBlock[] }) {
  const picture = blocks[0].picture ?? blocks[0].featured
  return (
    <section className="ft-food" aria-label="Food" data-ft-box>
      {blocks.map((block, index) => (
        <div key={block.id} className="ft-food-section ft-dim">
          {index === 0 && picture && <Picture key={picture.id} item={picture} plate />}
          <div className="ft-lbl">{block.label}</div>
          {block.featured && <Hero item={block.featured} />}
          {block.items.map((item) => <Line key={item.id} item={item} />)}
        </div>
      ))}
    </section>
  )
}

/** A showcase menu's drinks: the title across the top, then each star big, two by two. */
function Showcase({ title, drinks, bar, footer }: { title: string; drinks: ShowcaseCard[]; bar: FeaturedBlock[]; footer?: ReactNode }) {
  return (
    <div className={['ft-show', footer && 'with-footer', bar.length > 0 && 'with-bar'].filter(Boolean).join(' ')}>
      <h1 className="ft-show-title">{title}</h1>
      <div className="ft-show-body">
      <div className="ft-show-grid">
        {drinks.map(({ item, also }, i) => (
          <section key={item.id} className="ft-show-card ft-dim" aria-label={item.name} data-ft-box>
            <div className="ft-show-pic"><Picture item={item} color={CUP_COLORS[i]} /></div>
            <div className="ft-show-text">
              <div className="ft-show-name">{item.name}</div>
              {item.description && <div className="ft-desc">{item.description}</div>}
              <div className="ft-pr">{itemPrice(item)}</div>
              {also && <div className="ft-show-also">or {also.name} <span className="ft-pr">{itemPrice(also)}</span></div>}
            </div>
          </section>
        ))}
      </div>
      {bar.length > 0 && (
        <div className="ft-show-bar" aria-label="Bar" data-ft-box>
          {bar.map((block) => (
            <section key={block.id} className="ft-block ft-dim" aria-label={block.label}>
              <div className="ft-lbl">{block.label}</div>
              {block.items.map((item) => (
                <div key={item.id}>
                  <Line item={item} />
                  {item.description && <div className="ft-desc">{item.description}</div>}
                </div>
              ))}
            </section>
          ))}
        </div>
      )}
      </div>
      {footer}
    </div>
  )
}

/** "What's next": the real next event from Rova; a quiet house line when there is none, nothing while loading. */
// The card's title room: shrinks until the whole title fits and every word fits the card's width.
const NEXT_TITLE_SIZES = [32, 30, 28, 26, 24, 22, 20, 18] as const
const NEXT_TITLE_MAX_HEIGHT = 150

function WhatsNext() {
  const { upcomingEvent, isLoading } = useUpcomingEvent({
    enabled: true,
    pollInterval: parseInt(import.meta.env.VITE_ROVA_POLL_INTERVAL || '60000', 10),
  })
  const titleRef = useRef<HTMLDivElement>(null)
  const title = isLoading ? null : upcomingEvent ? upcomingEvent.title : "We're all mad here"
  useEventTitleFit(titleRef, title, NEXT_TITLE_SIZES, NEXT_TITLE_MAX_HEIGHT)
  if (isLoading) return null
  return (
    <section className="ft-next" aria-label="What's next" data-testid="ft-next">
      <div className="ft-lbl ft-next-lbl">{upcomingEvent ? "What's next" : 'White Rabbit'}</div>
      <div ref={titleRef} className="ft-next-title">{title}</div>
      {upcomingEvent && <div className="ft-next-time">{formatRelativeEventTime(upcomingEvent.startsAt)}</div>}
    </section>
  )
}

function Clock() {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 5_000)
    return () => clearInterval(timer)
  }, [])
  return <div className="ft-clock" data-testid="ft-clock">{formatClock(now)}</div>
}

// shortcut: the members message is fixed here; make it editable in Back office if it needs to change often.
const FooterStrip = () => (
  <div className="ft-foot">
    <div className="ft-foot-msg"><em>15% discount</em> for members</div>
    <Clock />
  </div>
)

/** Drink text scales auto-fit tries, largest first. Above 0.88 names wrap in these columns. */
const FIT_SCALES = [0.88, 0.82, 0.76, 0.7] as const
/** The mixed columns and food have room to start at full size. Food still fits independently. */
const FULL_FIT_SCALES = [1, 0.94, ...FIT_SCALES] as const

/**
 * Auto-fit: after each layout (and once web fonts load), shrink the text until
 * every block box holds its content. Featured is the last layout, so a menu
 * that still overflows stays up (clipped) and only warns.
 */
function useOverflowCheck(content: unknown) {
  const ref = useRef<HTMLDivElement>(null)
  useLayoutEffect(() => {
    let disposed = false
    const check = () => {
      const menu = ref.current
      if (disposed || !menu) return
      const food = menu.querySelector<HTMLElement>('.ft-food')
      const boxes = [...menu.querySelectorAll<HTMLElement>('[data-ft-box]')].filter((box) => box !== food)
      const measure = (box: HTMLElement) => ({ scrollHeight: box.scrollHeight, clientHeight: box.clientHeight })
      // Shrink the text (never the pictures) step by step, as the rabbit hole does, before giving up.
      const drinks = fitBaseSize((scale) => {
        menu.style.setProperty('--ft-s', String(scale))
        return boxes.map(measure)
      }, menu.classList.contains('ft-mixed-menu') ? FULL_FIT_SCALES : FIT_SCALES)
      menu.style.setProperty('--ft-s', String(drinks.fs))
      food?.style.removeProperty('--ft-s')
      const foodFit = food
        ? fitBaseSize((scale) => {
          food.style.setProperty('--ft-s', String(scale))
          return [measure(food)]
          }, FULL_FIT_SCALES)
        : { fits: true, fs: 1 }
      food?.style.setProperty('--ft-s', String(foodFit.fs))
      if (drinks.fits && foodFit.fits) return
      const over = [...boxes, ...(food ? [food] : [])].filter((box) => box.scrollHeight > box.clientHeight + 1)
      const names = over.map((box) => `${box.getAttribute('aria-label')} (${box.scrollHeight}/${box.clientHeight}px)`)
      console.warn(`Menu does not fit the featured layout (${names.join(', ')}); showing it clipped.`)
    }
    check()
    globalThis.document?.fonts?.ready.then(check, () => {})
    return () => {
      disposed = true
    }
  }, [content])
  return ref
}

export interface FeaturedLayoutProps {
  document: ProjectedMenuDocumentV2
  calibration?: Pick<CalibrationApi, 'corners' | 'isCalibrating' | 'selectedCorner' | 'selectCorner' | 'setCorner'>
  /** Under the lead block, which gives up the height (the clubhouse notice). */
  footer?: ReactNode
  /** Viewport-space overlays (sleep / closed / massage), as in the rabbit hole. */
  overlays?: ReactNode
  /** Stage state classes, e.g. `clubhouse` (dims the menu). */
  stageClassName?: string
}

/**
 * The featured wall: a 1920×1080 stage on the pinned surface. Tunnel rings
 * behind the drinks, the first drink section as the lead block top-left with
 * "What's next" tilted under it (or the clubhouse notice in its place), the next four in a 2×2 grid, food in a capsule on the right.
 */
export function FeaturedLayout({ document, calibration, footer, overlays, stageClassName }: FeaturedLayoutProps) {
  const hasFooter = Boolean(footer)
  const content = useMemo(() => {
    const mixed = planMixed(document)
    const { drinks, food } = mixed ? { drinks: [], food: mixed.food } : planFeatured(document)
    return { mixed, drinks, food, showcase: planShowcase(document), hasFooter }
  }, [document, hasFooter])
  const { mixed, food, showcase, drinks: [lead, ...grid] } = content
  const empty = mixed && !food.length && [mixed.cafe, mixed.bar].every(
    side => !side.featured && side.columns.every(column => !column.length),
  )
  const menuRef = useOverflowCheck(content)

  return (
    <PinnedSurface
      corners={calibration?.corners}
      overlays={overlays}
      viewport={calibration?.isCalibrating && calibration.corners && (
        <CalibrationHandles
          corners={calibration.corners}
          selectedCorner={calibration.selectedCorner}
          onSelect={calibration.selectCorner}
          onMove={calibration.setCorner}
        />
      )}
    >
      <Stage className={['ft-stage', mixed && 'ft-mixed', stageClassName].filter(Boolean).join(' ')}>
        <StageLayer layer="background">
          <FeaturedBackdrop />
        </StageLayer>
        {/* The clubhouse notice takes What's next's place under the lead block. */}
        <StageLayer layer="hole-event">{!hasFooter && !showcase && !empty && <WhatsNext />}</StageLayer>
        <StageLayer layer="menu">
          <div ref={menuRef} className={mixed ? 'ft-menu ft-mixed-menu' : 'ft-menu'} data-testid="featured-menu">
            {mixed ? <>
              {empty && <div className="ft-empty ft-dim">Please ask at the counter for today’s menu.</div>}
              <DrinkPair side={mixed.cafe} />
              <DrinkPair side={mixed.bar} />
              {footer && <div className="ft-left ft-mixed-notice">{footer}</div>}
            </> : showcase ? <Showcase title={showcase.title} drinks={showcase.drinks} bar={showcase.bar} footer={footer} /> : <>
            <div className={hasFooter ? 'ft-left with-footer' : 'ft-left'}>
              {lead && <LeadBlock block={lead} />}
              {footer}
            </div>
            {/* Two columns stacked by content height, so a long section borrows room from a short one under it. */}
            <div className="ft-grid">
              {[0, 1].map((col) => (
                <div key={col} className="ft-grid-col" aria-label={`Drinks column ${col + 1}`} data-ft-box>
                  {grid.map((block, i) => i % 2 === col && (
                    <GridBlock key={block.id} block={block} color={CUP_COLORS[i + 1]} />
                  ))}
                </div>
              ))}
            </div>
            </>}
            {food.length > 0 && <FoodCapsule blocks={food} />}
            <FooterStrip />
          </div>
        </StageLayer>
        <StageLayer layer="calibration-grid">{calibration?.isCalibrating && <CalibrationGrid />}</StageLayer>
      </Stage>
    </PinnedSurface>
  )
}
