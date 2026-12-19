import { useEffect, useState } from 'react'
import { menuHeight } from './scroll'

/** How far the reader scrolls one way before the menu follows */
const THRESHOLD_PX = 24
/** Input or scrolling this recent means the scrolling is still the reader's */
const GESTURE_GAP_MS = 150

/** Fields that bring up a keyboard; a checkbox or a select does not */
const TYPED_INPUTS = new Set(['text', 'search', 'email', 'url', 'tel', 'password', 'number'])

const isTypingIn = (el: EventTarget | null) =>
  el instanceof HTMLTextAreaElement ||
  (el instanceof HTMLInputElement && TYPED_INPUTS.has(el.type)) ||
  (el instanceof HTMLElement && el.isContentEditable)

/** Less than this taken from the screen is a toolbar coming and going, not a keyboard */
const KEYBOARD_MIN_PX = 120

/**
 * Whether an on-screen keyboard is up: it takes a good part of the screen from what is
 * seen of the page. A field focused by the page brings none up on an iPhone, and a
 * keyboard of the computer's own takes nothing.
 */
const keyboardUp = () => {
  const view = window.visualViewport
  return !!view && window.innerHeight - view.height * view.scale > KEYBOARD_MIN_PX
}

/** The keys that scroll the page; Enter on a link that jumps elsewhere does not count */
const SCROLL_KEYS = new Set(['ArrowUp', 'ArrowDown', 'PageUp', 'PageDown', 'Home', 'End', ' '])

const maxScroll = () => Math.max(0, document.documentElement.scrollHeight - window.innerHeight)

/** How the menu is shown: whole, flattened to its words, or not at all */
export type MenuState = 'full' | 'compact' | 'hidden'

/**
 * How the menu should be shown.
 *
 * With `shrink` it is flattened while the reader scrolls down, and while they type with
 * an on-screen keyboard. Scrolling up or coming near the top of the page brings it back; with the
 * menu at the bottom, so does coming to the end of the page.
 *
 * With the menu at the `bottom` it is hidden while they type with an on-screen keyboard,
 * shrinking or not: there it would sit behind the keyboard, or float over the page with it.
 *
 * Only scrolling done by the reader counts: a finger, the wheel, the keys, and the
 * momentum after them. Scrolling the app does by itself (jumping to a comment,
 * restoring a position, images loading above) leaves the menu as it is.
 */
export function useMenuState({ shrink, bottom }: { shrink: boolean; bottom: boolean }): MenuState {
  const scrolledDown = useScrolledDown(shrink, bottom)
  const typing = useTyping(shrink || bottom)

  if (typing && bottom) return 'hidden'
  if (shrink && (scrolledDown || typing)) return 'compact'
  return 'full'
}

/** Whether the reader has last scrolled down, by their own hand */
function useScrolledDown(enabled: boolean, fullAtEnd: boolean): boolean {
  const [scrolledDown, setScrolledDown] = useState(false)

  useEffect(() => {
    if (!enabled) return

    let touching = false
    // A tap is not scrolling, even when what it taps scrolls the page
    let touchMoved = false
    let lastInput = -Infinity
    let lastReaderScroll = -Infinity
    let lastY = window.scrollY
    // How far the reader has gone in the present direction: down positive, up negative
    let travel = 0

    const onScroll = () => {
      const now = performance.now()
      // The bounce past either end of the page is not a change of direction
      const end = maxScroll()
      const y = Math.min(Math.max(window.scrollY, 0), end)
      const delta = y - lastY
      lastY = y

      if (y <= menuHeight() || (fullAtEnd && y >= end - menuHeight())) {
        travel = 0
        setScrolledDown(false)
        return
      }
      const byReader =
        touching || now - lastInput < GESTURE_GAP_MS || now - lastReaderScroll < GESTURE_GAP_MS
      if (!byReader) {
        travel = 0
        return
      }
      lastReaderScroll = now
      if (delta === 0) return
      if (Math.sign(delta) !== Math.sign(travel)) travel = 0
      travel += delta
      if (travel >= THRESHOLD_PX) setScrolledDown(true)
      else if (travel <= -THRESHOLD_PX) setScrolledDown(false)
    }

    const onTouchStart = () => {
      touching = true
      touchMoved = false
    }
    const onTouchMove = () => {
      touchMoved = true
    }
    const onTouchEnd = () => {
      touching = false
      // The page may go on moving after the finger is lifted
      if (touchMoved) lastInput = performance.now()
    }
    const onWheel = () => {
      lastInput = performance.now()
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (SCROLL_KEYS.has(e.key)) lastInput = performance.now()
    }

    // Not captured: that would also catch the scrolling of the side panel and of fields
    window.addEventListener('scroll', onScroll, { passive: true })
    const listeners: [string, EventListener][] = [
      ['touchstart', onTouchStart],
      ['touchmove', onTouchMove],
      ['touchend', onTouchEnd],
      ['touchcancel', onTouchEnd],
      ['wheel', onWheel],
      ['keydown', onKeyDown as EventListener],
    ]
    listeners.forEach(([type, fn]) =>
      window.addEventListener(type, fn, { capture: true, passive: true })
    )
    return () => {
      window.removeEventListener('scroll', onScroll)
      listeners.forEach(([type, fn]) => window.removeEventListener(type, fn, { capture: true }))
      setScrolledDown(false)
    }
  }, [enabled, fullAtEnd])

  return enabled && scrolledDown
}

/** Whether the reader is typing in a field with an on-screen keyboard up */
function useTyping(enabled: boolean): boolean {
  const [typing, setTyping] = useState(false)

  useEffect(() => {
    if (!enabled) return
    // A page can focus its field before this listens: the keyboard, if it comes, comes later
    let inField = isTypingIn(document.activeElement)
    const update = () => setTyping(inField && keyboardUp())
    const onFocusIn = (e: FocusEvent) => {
      inField = isTypingIn(e.target)
      update()
    }
    const onFocusOut = (e: FocusEvent) => {
      inField = isTypingIn(e.relatedTarget)
      update()
    }
    window.addEventListener('focusin', onFocusIn)
    window.addEventListener('focusout', onFocusOut)
    window.visualViewport?.addEventListener('resize', update)
    return () => {
      window.removeEventListener('focusin', onFocusIn)
      window.removeEventListener('focusout', onFocusOut)
      window.visualViewport?.removeEventListener('resize', update)
      setTyping(false)
    }
  }, [enabled])

  return enabled && typing
}
