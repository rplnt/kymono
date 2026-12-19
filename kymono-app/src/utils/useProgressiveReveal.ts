import { useEffect } from 'react'

const BOTTOM_MARGIN_PX = 100

/** The empty space after the page, which is not part of the list */
const pageEndSpace = () => document.querySelector('.page-end')?.getBoundingClientRect().height ?? 0

const nearBottom = () =>
  window.innerHeight + window.scrollY >=
  document.body.offsetHeight - pageEndSpace() - BOTTOM_MARGIN_PX

/**
 * Reveal more of a long list as the reader approaches the end of the page: on
 * scroll, and right after each reveal for as long as the content is still too
 * short to scroll.
 *
 * @param enabled  false once everything is shown (or the feature is turned off)
 * @param revealed how much is shown now; a change re-checks whether the page is full
 * @param onReveal show the next chunk
 */
export function useProgressiveReveal({
  enabled,
  revealed,
  onReveal,
}: {
  enabled: boolean
  revealed: number
  onReveal: () => void
}): void {
  useEffect(() => {
    if (!enabled) return
    const onScroll = () => {
      if (nearBottom()) onReveal()
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => window.removeEventListener('scroll', onScroll)
  }, [enabled, onReveal])

  useEffect(() => {
    if (!enabled) return
    const raf = requestAnimationFrame(() => {
      if (nearBottom()) onReveal()
    })
    return () => cancelAnimationFrame(raf)
  }, [enabled, revealed, onReveal])
}
