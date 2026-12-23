import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { useScreenContext } from '../context/ScreenContext'
import { useCalibration } from '../context/calibrationContext'
import { useSleepMode } from '../context/SleepModeContext'
import { useVisualization } from '../context/VisualizationContext'
import {
  displayControlExtras,
  NO_DISPLAY_CONTROL_EXTRAS,
  parseDisplayControlSnapshot,
  type DisplayControlExtras,
  type DisplayControlSnapshot,
} from '../lib/displayControl'
import { displayPollDelayMs, DISPLAY_REQUEST_TIMEOUT_MS } from '../lib/displayPoll'
import { commandReceipts, readStoredJson, removeStorage, writeStoredJson } from '../lib/storage'

function configuredDisplayControlUrl(): string {
  const configured = import.meta.env.VITE_DISPLAY_CONTROL_URL?.trim()
  if (configured) return configured
  if (import.meta.env.DEV) return 'http://localhost:3000/api/display-control'
  throw new Error('VITE_DISPLAY_CONTROL_URL is required in production')
}

const DEFAULT_DISPLAY_CONTROL_URL = configuredDisplayControlUrl()

/** The schema version the player asks for; WR-POS serves v1 to requests without it. */
export const DISPLAY_CONTROL_SCHEMA_VERSION = 2

export function withSchemaVersion(url: string): string {
  const separator = url.includes('?') ? '&' : '?'
  return `${url}${separator}schemaVersion=${DISPLAY_CONTROL_SCHEMA_VERSION}`
}

export const DISPLAY_SCREEN_COMMAND_STORAGE_KEY = 'white-rabbit:display-screen-command:v1'
export const DISPLAY_CONTROL_STORAGE_KEY = 'white-rabbit:display-control:v1'

interface StoredDisplayControl {
  snapshot: DisplayControlSnapshot
}

function restoreDisplayControl(): StoredDisplayControl | null {
  const value = readStoredJson(DISPLAY_CONTROL_STORAGE_KEY)
  if (value === null) return null

  try {
    if (
      typeof value !== 'object'
      || !('snapshot' in value)
    ) {
      throw new Error('Invalid stored display control')
    }

    return { snapshot: parseDisplayControlSnapshot(value.snapshot) }
  } catch {
    removeStorage(DISPLAY_CONTROL_STORAGE_KEY)
    return null
  }
}

function persistDisplayControl(snapshot: DisplayControlSnapshot) {
  writeStoredJson(DISPLAY_CONTROL_STORAGE_KEY, { snapshot } satisfies StoredDisplayControl)
}

/** Extras restored from cache never carry the one-shot effect command. */
function cachedExtras(cache: StoredDisplayControl | null): DisplayControlExtras {
  if (!cache) return NO_DISPLAY_CONTROL_EXTRAS
  return { ...displayControlExtras(cache.snapshot), effectCommand: null }
}

/**
 * Polls display control, applies overlay/visualization/screen commands through
 * their contexts, and returns the v2 extras for the projector to act on:
 *
 * - `layout`: `desired.layout` (`standard` for v1); feed to `resolveEffectiveLayout`.
 * - `rabbitHole`: variant, speed and gulp settings, or null (v1).
 * - `effectCommand`: the latest snapshot's effect command, or null. Never
 *   restored from cache, but NOT deduped here: consumers dedupe by `id`.
 * - `calibration`: the server calibration, or null (v1 / none saved).
 *
 * The rate comes from `displayPollDelayMs`; `pollIntervalMs` fixes it (0 = once).
 */
export function useDisplayControl(
  url = DEFAULT_DISPLAY_CONTROL_URL,
  pollIntervalMs?: number,
): DisplayControlExtras {
  const [initialCache] = useState(restoreDisplayControl)
  const [extras, setExtras] = useState(() => cachedExtras(initialCache))
  const { setSleepMode, setClosedMode, setMassageMode, setClubhouseMode } = useSleepMode()
  const { setVisualization, setFullscreen } = useVisualization()
  const { showScreen, returnToPrimary, keyMap } = useScreenContext()
  const { start: startCalibration } = useCalibration()
  const handlersRef = useRef({
    startCalibration,
    setSleepMode,
    setClosedMode,
    setMassageMode,
    setClubhouseMode,
    setVisualization,
    setFullscreen,
    showScreen,
    returnToPrimary,
    keyMap,
  })

  const applyDesired = useCallback((snapshot: DisplayControlSnapshot) => {
    const handlers = handlersRef.current
    if (snapshot.desired.overlay === 'sleep') {
      handlers.setSleepMode(true)
    } else if (snapshot.desired.overlay === 'closed') {
      handlers.setClosedMode(true)
    } else if (snapshot.desired.overlay === 'massage') {
      handlers.setMassageMode(true)
    } else if (snapshot.desired.overlay === 'clubhouse') {
      handlers.setClubhouseMode(true)
    } else {
      handlers.setSleepMode(false)
    }
    handlers.setVisualization(snapshot.desired.visualization)
    handlers.setFullscreen(snapshot.desired.visualizationMode === 'fullscreen')
  }, [])

  // Restore persistent desired state before the browser paints. Screen commands
  // are deliberately excluded because they are one-shot instructions.
  useLayoutEffect(() => {
    if (initialCache) applyDesired(initialCache.snapshot)
  }, [applyDesired, initialCache])

  // Keep the long-lived polling effect subscribed once while refreshing the
  // context callbacks it dispatches through. Updating a ref during render is
  // disallowed by React's refs rule, so synchronize it after commit.
  useEffect(() => {
    handlersRef.current = {
      startCalibration,
      setSleepMode,
      setClosedMode,
      setMassageMode,
      setClubhouseMode,
      setVisualization,
      setFullscreen,
      showScreen,
      returnToPrimary,
      keyMap,
    }
  }, [keyMap, returnToPrimary, startCalibration, setClosedMode, setClubhouseMode, setFullscreen, setMassageMode, setSleepMode, setVisualization, showScreen])

  useEffect(() => {
    let disposed = false
    let inFlight = false
    let retryAfterFlight = false
    let pollTimer: number | undefined
    let controller: AbortController | null = null
    let lastChangeAt: number | null = null
    let lastPollFailed = false
    let latestRevision = initialCache?.snapshot.revision ?? -1
    const screenCommands = commandReceipts(
      DISPLAY_SCREEN_COMMAND_STORAGE_KEY,
      initialCache?.snapshot.screenCommand?.id,
    )

    const clearPollTimer = () => {
      if (pollTimer !== undefined) window.clearTimeout(pollTimer)
      pollTimer = undefined
    }

    const applySnapshot = (snapshot: DisplayControlSnapshot) => {
      if (snapshot.revision <= latestRevision) return
      latestRevision = snapshot.revision
      lastChangeAt = Date.now()

      applyDesired(snapshot)
      setExtras(displayControlExtras(snapshot))
      const handlers = handlersRef.current

      // Receipt is recorded before dispatch so a reload during a timed screen
      // cannot replay the same one-shot command.
      const command = snapshot.screenCommand
      if (!command || !screenCommands.receive(command.id)) return

      if (command.value === 'primary') {
        handlers.returnToPrimary()
        return
      }

      // Calibration mode (rabbit hole only; a no-op elsewhere), not a screen key.
      if (command.value === 'calibrate') {
        handlers.startCalibration()
        return
      }

      const screen = handlers.keyMap[command.value.toUpperCase()]
      if (screen) {
        handlers.showScreen(screen)
      } else {
        console.warn(`Display control: no screen found for key "${command.value}"`)
      }
    }

    const scheduleNextPoll = () => {
      clearPollTimer()
      const delay = pollIntervalMs
        ?? displayPollDelayMs({ now: Date.now(), lastChangeAt, failed: lastPollFailed })
      if (!disposed && delay > 0) {
        pollTimer = window.setTimeout(fetchDisplayControl, delay)
      }
    }

    const fetchDisplayControl = async () => {
      if (disposed || inFlight) return
      clearPollTimer()
      inFlight = true
      controller = new AbortController()
      const requestController = controller
      let timedOut = false
      const abortTimer = window.setTimeout(() => {
        timedOut = true
        requestController.abort()
      }, DISPLAY_REQUEST_TIMEOUT_MS)

      try {
        // No custom headers. If-None-Match made this cross-origin GET send a
        // CORS preflight before every poll: Chromium never reuses a cached
        // preflight for it, whatever Access-Control-Max-Age says. The body is
        // small, and an unchanged revision is ignored below.
        const response = await fetch(withSchemaVersion(url), {
          cache: 'no-store',
          signal: requestController.signal,
        })

        if (!response.ok) throw new Error(`Display control request failed (${response.status})`)

        const snapshot = parseDisplayControlSnapshot(await response.json())
        lastPollFailed = false
        if (!disposed && snapshot.revision > latestRevision) {
          persistDisplayControl(snapshot)
          applySnapshot(snapshot)
        }
      } catch (error) {
        if (disposed) return
        if (error instanceof DOMException && error.name === 'AbortError' && !timedOut) return
        lastPollFailed = true
        console.warn(
          timedOut
            ? 'Display control request timed out; retaining current display state'
            : 'Display control request failed; retaining current display state',
          error,
        )
      } finally {
        window.clearTimeout(abortTimer)
        if (controller === requestController) controller = null
        inFlight = false
        if (retryAfterFlight && !disposed) {
          retryAfterFlight = false
          void fetchDisplayControl()
        } else {
          scheduleNextPoll()
        }
      }
    }

    const retryNow = () => {
      if (disposed) return
      clearPollTimer()
      if (inFlight) retryAfterFlight = true
      else void fetchDisplayControl()
    }
    const retryWhenVisible = () => {
      if (document.visibilityState === 'visible') retryNow()
    }

    void fetchDisplayControl()
    window.addEventListener('online', retryNow)
    document.addEventListener('visibilitychange', retryWhenVisible)

    return () => {
      disposed = true
      clearPollTimer()
      controller?.abort()
      window.removeEventListener('online', retryNow)
      document.removeEventListener('visibilitychange', retryWhenVisible)
    }
  }, [applyDesired, initialCache, pollIntervalMs, url])

  return extras
}
