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

/**
 * Make the browser's colour for the screen's edges (`theme-color`) the page's background
 * while `enabled`, instead of the menu's: with the menu at the bottom, the top is page.
 */
export function usePageThemeColor(enabled: boolean): void {
  useEffect(() => {
    if (!enabled) return
    const bg = getComputedStyle(document.documentElement).getPropertyValue('--color-bg').trim()
    let meta = document.querySelector('meta[name="theme-color"]')
    const added = !meta
    if (!meta) {
      meta = document.createElement('meta')
      meta.setAttribute('name', 'theme-color')
      document.head.appendChild(meta)
    }
    const before = meta.getAttribute('content')
    meta.setAttribute('content', bg || '#000000')
    return () => {
      if (added) meta.remove()
      else if (before != null) meta.setAttribute('content', before)
    }
  }, [enabled])
}
