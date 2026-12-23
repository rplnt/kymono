import { useState } from 'react'
import type { RefObject } from 'react'
import { useScrollCheck } from './useScrollCheck'

/** The top an element keeps to (its CSS `top`): where what covers the top of the page ends */
export const keptTop = (el: Element) => parseFloat(getComputedStyle(el).top) || 0

/**
 * Whether `mark` has gone under the menu, while `enabled`: whether it is above the top that
 * `kept` keeps to (its CSS `top`, which is where the menu ends, or the top of
 * the screen with the menu at the bottom).
 */
export function useGoneUnder(
  mark: RefObject<HTMLElement | null>,
  kept: RefObject<HTMLElement | null>,
  enabled: boolean
): boolean {
  const [gone, setGone] = useState(false)
  useScrollCheck(() => {
    if (!mark.current || !kept.current) return
    setGone(mark.current.getBoundingClientRect().top < keptTop(kept.current))
  }, enabled)
  return enabled && gone
}
