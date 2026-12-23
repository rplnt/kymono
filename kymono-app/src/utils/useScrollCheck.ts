import { useEffect, useRef } from 'react'

/**
 * Runs `check` now, and again as the page scrolls or its window changes size (once a frame
 * at most), while `enabled`. A new `version` runs it at once again.
 */
export function useScrollCheck(check: () => void, enabled: boolean, version?: unknown): void {
  // The latest `check`, which sees the latest render
  const latest = useRef(check)
  useEffect(() => {
    latest.current = check
  })

  useEffect(() => {
    if (!enabled) return
    let frame = 0
    const run = () => {
      frame = 0
      latest.current()
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(run)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [enabled, version])
}
