import { useEffect } from 'react'

const COVER = 'viewport-fit=cover'

/**
 * Let the page reach the edges of the screen, under the home indicator and the notch,
 * while `enabled`. Only then do the safe-area insets tell how much of it is covered there.
 * A viewport that already says how to fit is left as it is.
 */
export function useViewportFitCover(enabled: boolean): void {
  useEffect(() => {
    const meta = document.querySelector('meta[name="viewport"]')
    const content = meta?.getAttribute('content')
    if (!enabled || !meta || content == null || content.includes('viewport-fit')) return
    meta.setAttribute('content', `${content}, ${COVER}`)
    return () => {
      const now = meta.getAttribute('content') ?? ''
      meta.setAttribute('content', now.replace(`, ${COVER}`, ''))
    }
  }, [enabled])
}
