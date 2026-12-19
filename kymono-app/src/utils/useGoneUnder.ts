import { useState } from 'react'
import type { RefObject } from 'react'
import { useScrollCheck } from './useScrollCheck'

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
  useScrollCheck(() => {
    if (!mark.current || !kept.current) return
    const covered = parseFloat(getComputedStyle(kept.current).top) || 0
    setGone(mark.current.getBoundingClientRect().top < covered)
  }, enabled)
  return enabled && gone
}
