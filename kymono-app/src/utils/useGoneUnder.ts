import { useEffect, useState } from 'react'
import type { RefObject } from 'react'

/**
 * Whether `mark` has gone under the menu, while `enabled`: whether it is above the top that
 * `kept` keeps to (its CSS `top`, which is where the menu ends, whether full, flattened or
 * at the bottom).
 */
export function useGoneUnder(
  mark: RefObject<HTMLElement | null>,
  kept: RefObject<HTMLElement | null>,
  enabled: boolean
): boolean {
  const [gone, setGone] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let frame = 0
    const check = () => {
      frame = 0
      if (!mark.current || !kept.current) return
      const covered = parseFloat(getComputedStyle(kept.current).top) || 0
      setGone(mark.current.getBoundingClientRect().top < covered)
    }
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(check)
    }
    schedule()
    window.addEventListener('scroll', schedule, { passive: true })
    window.addEventListener('resize', schedule)
    return () => {
      cancelAnimationFrame(frame)
      window.removeEventListener('scroll', schedule)
      window.removeEventListener('resize', schedule)
    }
  }, [enabled, mark, kept])

  return enabled && gone
}
