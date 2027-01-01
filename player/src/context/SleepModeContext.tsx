import { createContext, useContext, useState, useCallback, type ReactNode } from 'react'
import { cafeStateFor, type CafeState } from '../lib/cafeState'

export type OverlayMode = 'none' | 'sleep' | 'closed' | 'massage' | 'clubhouse'

interface SleepModeContextValue {
  isSleepMode: boolean
  isClosedMode: boolean
  isMassageMode: boolean
  /** The café is closed but the clubhouse is open: the menu stays up with the café hours. */
  isClubhouseMode: boolean
  overlayMode: OverlayMode
  /** The overlay mode as a cafe state (the rabbit hole stage draws these). */
  cafeState: CafeState
  toggleSleepMode: () => void
  toggleClosedMode: () => void
  toggleMassageMode: () => void
  toggleClubhouseMode: () => void
  setSleepMode: (active: boolean) => void
  setClosedMode: (active: boolean) => void
  setMassageMode: (active: boolean) => void
  setClubhouseMode: (active: boolean) => void
}

const SleepModeContext = createContext<SleepModeContextValue | null>(null)

interface SleepModeProviderProps {
  children: ReactNode
}

export function SleepModeProvider({ children }: SleepModeProviderProps) {
  const [overlayMode, setOverlayMode] = useState<OverlayMode>('none')

  const isSleepMode = overlayMode === 'sleep'
  const isClosedMode = overlayMode === 'closed'
  const isMassageMode = overlayMode === 'massage'
  const isClubhouseMode = overlayMode === 'clubhouse'

  const toggleSleepMode = useCallback(() => {
    setOverlayMode(current => {
      const newMode = current === 'sleep' ? 'none' : 'sleep'
      console.log(`😴 Sleep mode: ${newMode === 'sleep' ? 'ON' : 'OFF'}`)
      return newMode
    })
  }, [])

  const toggleClosedMode = useCallback(() => {
    setOverlayMode(current => {
      const newMode = current === 'closed' ? 'none' : 'closed'
      console.log(`🔒 Closed mode: ${newMode === 'closed' ? 'ON' : 'OFF'}`)
      return newMode
    })
  }, [])

  const toggleMassageMode = useCallback(() => {
    setOverlayMode(current => {
      const newMode = current === 'massage' ? 'none' : 'massage'
      console.log(`💆 Massage mode: ${newMode === 'massage' ? 'ON' : 'OFF'}`)
      return newMode
    })
  }, [])

  const toggleClubhouseMode = useCallback(() => {
    setOverlayMode(current => {
      const newMode = current === 'clubhouse' ? 'none' : 'clubhouse'
      console.log(`🏠 Clubhouse mode: ${newMode === 'clubhouse' ? 'ON' : 'OFF'}`)
      return newMode
    })
  }, [])

  const setSleepMode = useCallback((active: boolean) => {
    setOverlayMode(active ? 'sleep' : 'none')
    console.log(`😴 Sleep mode set to: ${active ? 'ON' : 'OFF'}`)
  }, [])

  const setClosedMode = useCallback((active: boolean) => {
    setOverlayMode(active ? 'closed' : 'none')
    console.log(`🔒 Closed mode set to: ${active ? 'ON' : 'OFF'}`)
  }, [])

  const setMassageMode = useCallback((active: boolean) => {
    setOverlayMode(active ? 'massage' : 'none')
    console.log(`💆 Massage mode set to: ${active ? 'ON' : 'OFF'}`)
  }, [])

  const setClubhouseMode = useCallback((active: boolean) => {
    setOverlayMode(active ? 'clubhouse' : 'none')
    console.log(`🏠 Clubhouse mode set to: ${active ? 'ON' : 'OFF'}`)
  }, [])

  return (
    <SleepModeContext.Provider value={{
      isSleepMode, isClosedMode, isMassageMode, isClubhouseMode, overlayMode, cafeState: cafeStateFor(overlayMode),
      toggleSleepMode, toggleClosedMode, toggleMassageMode, toggleClubhouseMode,
      setSleepMode, setClosedMode, setMassageMode, setClubhouseMode,
    }}>
      {children}
    </SleepModeContext.Provider>
  )
}

// The hook lives beside its provider on purpose; the rule only affects dev hot reload.
// eslint-disable-next-line react-refresh/only-export-components
export function useSleepMode() {
  const context = useContext(SleepModeContext)
  if (!context) {
    throw new Error('useSleepMode must be used within a SleepModeProvider')
  }
  return context
}
