import { useMemo, type ReactNode, type Ref } from 'react'
import type { CalibrationApi } from '../context/calibrationContext'
import { planPlates } from '../lib/platePlanner'
import type { CafeState } from '../lib/cafeState'
import type { ProjectedMenuDocument } from '../lib/projectedMenu'
import { CalibrationGrid, CalibrationHandles } from './Calibration'
import { PinnedSurface } from './PinnedSurface'
import { RabbitHoleHud } from './RabbitHoleHud'
import { RabbitHoleMenu } from './RabbitHoleMenu'
import { Stage, StageLayer } from './Stage'
import './rabbitHole.css'

export interface RabbitHoleLayoutProps {
  /** The menu document to show (the gulp may hold back a newer one). */
  document: ProjectedMenuDocument
  /**
   * Corner-pin calibration: `corners` (normalized; null = default letterbox
   * fit) and, while calibrating, the grid (warps with the pin, z 6) and the
   * viewport-space handles.
   */
  calibration?: Pick<CalibrationApi, 'corners' | 'isCalibrating' | 'selectedCorner' | 'selectCorner' | 'setCorner'>
  /** Hole variant canvas (z 0). */
  background?: ReactNode
  /** Next event at the hole center (z 1). */
  holeEvent?: ReactNode
  /** At the bottom of the menu's column 3 (the clubhouse notice). */
  menuFooter?: ReactNode
  /** Gulp "*hic*" (z 3). */
  hic?: ReactNode
  /** The cafe state's content (z 5), e.g. the closed card. */
  status?: ReactNode
  /** Carried on the stage as `data-cafe-state`. */
  cafeState?: CafeState
  /** Stage state classes, e.g. `gulping`. */
  stageClassName?: string
  stageRef?: Ref<HTMLDivElement>
  /** Called (after a warning) when the menu overflows its plates even at the 26px floor. */
  onDoesNotFit?: () => void
}

/**
 * The rabbit hole: a 1920×1080 stage on a pinned surface, the hole zone on the
 * left (x 0–600) and the live menu on three plates on the right.
 */
export function RabbitHoleLayout({
  document,
  calibration,
  background,
  holeEvent,
  menuFooter,
  hic,
  status,
  cafeState,
  stageClassName,
  stageRef,
  onDoesNotFit,
}: RabbitHoleLayoutProps) {
  const plates = useMemo(() => planPlates(document), [document])
  const calibrating = calibration?.isCalibrating ?? false

  return (
    <PinnedSurface
      corners={calibration?.corners}
      viewport={calibration?.isCalibrating && calibration.corners && (
        <CalibrationHandles
          corners={calibration.corners}
          selectedCorner={calibration.selectedCorner}
          onSelect={calibration.selectCorner}
          onMove={calibration.setCorner}
        />
      )}
    >
      <Stage ref={stageRef} className={stageClassName} cafeState={cafeState}>
        <StageLayer layer="background">{background}</StageLayer>
        <StageLayer layer="hole-event">{holeEvent}</StageLayer>
        <StageLayer layer="menu"><RabbitHoleMenu plates={plates} footer={menuFooter} onDoesNotFit={onDoesNotFit} /></StageLayer>
        <StageLayer layer="hic">{hic}</StageLayer>
        <StageLayer layer="hud"><RabbitHoleHud /></StageLayer>
        <StageLayer layer="status">{status}</StageLayer>
        <StageLayer layer="calibration-grid">{calibrating && <CalibrationGrid />}</StageLayer>
      </Stage>
    </PinnedSurface>
  )
}
