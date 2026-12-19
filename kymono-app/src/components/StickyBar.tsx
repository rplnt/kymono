import { useEffect, useRef, useState } from 'react'
import type { ReactNode, RefObject } from 'react'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'

interface StickyBarProps {
  /** Where the page's own header ends: the bar is shown once that has gone under the menu */
  headerEnd: RefObject<HTMLElement | null>
  /** What the bar is, for screen readers */
  label: string
  children: ReactNode
}

/**
 * A page's header in one line, kept under the menu while the header itself is scrolled
 * away (an option). It lies over the page, so showing it moves nothing.
 */
export function StickyBar({ headerEnd, label, children }: StickyBarProps) {
  const [enabled] = useConfigValue<boolean>(CONFIG_PATHS.STICKY_HEADERS)
  const bar = useRef<HTMLDivElement>(null)
  const [shown, setShown] = useState(false)

  useEffect(() => {
    if (!enabled) return
    let frame = 0
    const check = () => {
      frame = 0
      if (!headerEnd.current || !bar.current) return
      // The bar's top is where the menu ends, whether full, flattened or at the bottom
      const covered = parseFloat(getComputedStyle(bar.current).top) || 0
      setShown(headerEnd.current.getBoundingClientRect().top < covered)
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
  }, [enabled, headerEnd])

  if (!enabled) return null
  return (
    <div
      ref={bar}
      className={`sticky-bar${shown ? ' shown' : ''}`}
      role="region"
      aria-label={label}
      aria-hidden={!shown}
      inert={!shown}
    >
      <div className="sticky-bar-inner">{children}</div>
    </div>
  )
}
