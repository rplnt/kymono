import { useState } from 'react'
import type { RefObject } from 'react'
import { topInset } from './scroll'
import { useScrollCheck } from './useScrollCheck'

/** A section scrolled to is left this far under what covers the top: it is the one read */
const SCROLLED_TO_PX = 16

/**
 * Which of the `selector` elements in `container` the reader is in, while `enabled`: the last
 * whose top has gone under what covers the top of the page; -1 before the first. `version`
 * is to change when the sections do.
 */
export function useCurrentSection(
  container: RefObject<HTMLElement | null>,
  selector: string,
  enabled: boolean,
  version: unknown
): number {
  const [current, setCurrent] = useState(-1)
  useScrollCheck(
    () => {
      const line = topInset() + SCROLLED_TO_PX
      let found = -1
      container.current?.querySelectorAll(selector).forEach((el, i) => {
        if (el.getBoundingClientRect().top < line) found = i
      })
      setCurrent(found)
    },
    enabled,
    version
  )
  return enabled ? current : -1
}
