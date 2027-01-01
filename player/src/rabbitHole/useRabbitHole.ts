import { useRef, type RefObject } from 'react'
import type { CalibrationApi } from '../context/calibrationContext'
import { useCalibrationControls } from '../hooks/useCalibrationControls'
import type { DisplayControlExtras } from '../lib/displayControl'
import { resolveEffectiveLayout } from '../lib/effectiveLayout'
import { resolveHoleSettings } from '../lib/holeSettings'
import { isCafeBarMenu, type ProjectedMenuDocument, type ProjectedMenuDocumentV2 } from '../lib/projectedMenu'
import { resolveGulpSchedule } from './gulpSchedule'
import type { HoleVariantId } from './holeVariants'
import { useDevHoleVariantKeys } from './useDevHoleVariantKeys'
import { useGulp } from './useGulp'
import { useGulpSchedule } from './useGulpSchedule'
import { useMenuChangeGulp } from './useMenuChangeGulp'
import { useRabbitHoleFallback } from './useRabbitHoleFallback'
import { useRemoteGulp } from './useRemoteGulp'

interface UseRabbitHoleOptions {
  /** The latest projected menu from the poller. */
  document: ProjectedMenuDocument | null | undefined
  /** `location.search`: the URL overrides (layout, variant, speed, gulpEvery, calibrate). */
  search: string
  displayControl: DisplayControlExtras
}

/** Everything the rabbit hole layout needs to render; `active` false means show the featured layout. */
export interface RabbitHole {
  /** The rabbit hole is selected, the menu is loaded, and it has not fallen back (did not fit). */
  active: boolean
  /** The menu to render: a newer one may be held back for the gulp. */
  document: ProjectedMenuDocument | null | undefined
  variant: HoleVariantId
  speed: number
  /** The hole canvas eases toward this (faster while gulping). */
  speedTarget: number
  gulping: boolean
  stageRef: RefObject<HTMLDivElement | null>
  calibration: CalibrationApi
  /** The menu overflows its plates even at the smallest type: fall back to the featured layout. */
  onDoesNotFit(): void
  /** The menu for the featured layout (the default and the fallback) when the rabbit hole is not showing and the menu is v2; else null. */
  featured: ProjectedMenuDocumentV2 | null
}

/**
 * The rabbit hole's wiring for the projector: which layout is effective,
 * auto-fit fallback, calibration keys, hole variant/speed (URL, display
 * control, dev keys), the gulp and its triggers (G key, menu changes,
 * schedule, remote effect command). Call it once, unconditionally; it is
 * inert while the featured layout shows.
 */
export function useRabbitHole({ document, search, displayControl }: UseRabbitHoleOptions): RabbitHole {
  // The five columns must stay together even when a shorter menu would fit the hole.
  const layout = document?.schemaVersion === 2 && isCafeBarMenu(document.menu)
    ? 'featured'
    : resolveEffectiveLayout({ search, desiredLayout: displayControl.layout })
  const fit = useRabbitHoleFallback(document)
  const active = layout === 'rabbit-hole' && !!document && !fit.fellBack
  // Featured is every other case (standard, featured, a rabbit hole that does not fit); it needs v2 sections (side, position).
  const featured = !active && document?.schemaVersion === 2 ? document : null

  const calibration = useCalibrationControls({ enabled: active || !!featured, search })
  const holeSettings = resolveHoleSettings({ search, desired: displayControl.rabbitHole })
  const devVariant = useDevHoleVariantKeys(layout === 'rabbit-hole', holeSettings.variant)

  const stageRef = useRef<HTMLDivElement>(null)
  const gulp = useGulp({ enabled: active, stageRef })
  const shownDocument = useMenuChangeGulp({
    document,
    enabled: active && displayControl.rabbitHole?.gulp.onMenuChange !== false,
    gulp,
  })
  useGulpSchedule({
    gulp: gulp.gulp,
    active,
    settings: resolveGulpSchedule({ search, desired: displayControl.rabbitHole?.gulp ?? null }),
  })
  useRemoteGulp({ gulp: gulp.gulp, command: displayControl.effectCommand })

  return {
    active,
    document: shownDocument,
    variant: devVariant ?? holeSettings.variant,
    speed: holeSettings.speed,
    speedTarget: gulp.speedTarget,
    gulping: gulp.gulping,
    stageRef,
    calibration,
    onDoesNotFit: () => fit.reportDoesNotFit(shownDocument),
    featured,
  }
}
