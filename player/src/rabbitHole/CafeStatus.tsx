import type { CafeState } from '../lib/cafeState'

/** The card's words per cafe state: the old overlays' copy for now. */
const CARDS: Record<Exclude<CafeState, 'open'>, { title: string; subtitle: string }> = {
  away: { title: 'Down the Rabbit Hole', subtitle: 'Your barista will return shortly' },
  closed: { title: 'The Rabbit Has Retired', subtitle: "We're closed for today — see you tomorrow" },
  'closed-for-days': {
    title: 'The Cafe Is Having a Massage',
    subtitle: "We're closed for a few days — back soon, rested and refreshed",
  },
}

/**
 * The cafe state on the rabbit hole stage: a plate-styled card over the menu
 * zone, in stage px, so it is corner-pinned with the plates. Nothing while
 * open. Goes in RabbitHoleLayout's `status` slot (z 5).
 */
export function CafeStatus({ cafeState }: { cafeState: CafeState }) {
  if (cafeState === 'open') return null
  const { title, subtitle } = CARDS[cafeState]

  return (
    <div className="rh-status">
      <div className="rh-status-card" data-testid="rh-status-card" data-cafe-state={cafeState}>
        <strong className="rh-status-title">{title}</strong>
        <span className="rh-status-subtitle">{subtitle}</span>
      </div>
    </div>
  )
}
