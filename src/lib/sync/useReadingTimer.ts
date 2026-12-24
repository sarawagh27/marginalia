import { useEffect } from 'react'

const IDLE_LIMIT_MS = 45_000
const FLUSH_EVERY = 15

/**
 * Counts seconds of *active* reading: the tab is visible and the person scrolled,
 * tapped or typed in the last 45 seconds. Reports them in batches.
 */
export function useReadingTimer(enabled: boolean, onSeconds: (seconds: number) => void): void {
  useEffect(() => {
    if (!enabled) return

    let lastActivity = Date.now()
    let pending = 0
    const mark = () => {
      lastActivity = Date.now()
    }
    const flush = () => {
      if (pending > 0) {
        onSeconds(pending)
        pending = 0
      }
    }

    const events = ['scroll', 'pointerdown', 'keydown', 'touchstart'] as const
    events.forEach((e) => window.addEventListener(e, mark, { passive: true }))

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible' && Date.now() - lastActivity < IDLE_LIMIT_MS) {
        pending += 1
        if (pending >= FLUSH_EVERY) flush()
      }
    }, 1000)

    const onVisibility = () => {
      if (document.visibilityState === 'hidden') flush()
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      flush()
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
      events.forEach((e) => window.removeEventListener(e, mark))
    }
  }, [enabled, onSeconds])
}
