import { useEffect, useLayoutEffect } from 'react'
import { useLocation, useNavigationType } from 'react-router-dom'
import { getScrollPosition, rememberScrollPosition } from './scrollPositions'

/** How long a page may stay too short before we settle for its end. */
const SETTLE_MS = 1500

/** Anything that means the reader has taken over the page. */
const INPUT_EVENTS = ['touchstart', 'wheel', 'keydown', 'pointerdown'] as const

const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)

/**
 * Scroll positions across navigation, done by hand because the browser gets it wrong
 * here: it restores the position the moment the history entry changes, when the page
 * is still a spinner, and so ends up at the top.
 *
 * - A newly opened page starts at the top.
 * - Going back or forward returns to where the reader left that page, as soon as the
 *   content is tall enough again, and holds that position while content above is
 *   still arriving (images), until the reader touches the page.
 */
export function useScrollRestoration(): void {
  const { key, pathname } = useLocation()
  const navigationType = useNavigationType()
  // The first entry of a session has no key of its own, so the path is part of the identity
  const entry = `${key}:${pathname}`

  useEffect(() => {
    if (!('scrollRestoration' in window.history)) return
    const browserDefault = window.history.scrollRestoration
    window.history.scrollRestoration = 'manual'
    return () => {
      window.history.scrollRestoration = browserDefault
    }
  }, [])

  useLayoutEffect(() => {
    const target = navigationType === 'POP' ? (getScrollPosition(entry) ?? 0) : 0
    // REPLACE keeps the reader where they are (e.g. from a conversation opened by its address to the mail list)
    if (navigationType === 'PUSH' || (navigationType === 'POP' && target === 0)) {
      window.scrollTo(0, 0)
    }

    let restoring = target > 0
    const onScroll = () => {
      // While restoring, the position is ours, not the reader's: don't record it
      if (!restoring) rememberScrollPosition(entry, window.scrollY)
    }
    window.addEventListener('scroll', onScroll, { passive: true })
    if (!restoring) return () => window.removeEventListener('scroll', onScroll)

    let settleTimer: ReturnType<typeof setTimeout> | undefined
    const apply = () => {
      clearTimeout(settleTimer)
      if (maxScroll() >= target) {
        if (Math.abs(window.scrollY - target) > 1) window.scrollTo(0, target)
      } else {
        // Not tall enough (yet). If it stays that way, go as far down as possible,
        // which also lets progressively revealed lists load more.
        settleTimer = setTimeout(() => window.scrollTo(0, maxScroll()), SETTLE_MS)
      }
    }

    const observer = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(apply)
    observer?.observe(document.body)

    const stop = () => {
      if (!restoring) return
      restoring = false
      clearTimeout(settleTimer)
      observer?.disconnect()
      INPUT_EVENTS.forEach((type) => window.removeEventListener(type, stop, true))
    }
    INPUT_EVENTS.forEach((type) =>
      window.addEventListener(type, stop, { capture: true, passive: true })
    )

    apply()

    return () => {
      stop()
      window.removeEventListener('scroll', onScroll)
    }
  }, [entry, navigationType])
}
