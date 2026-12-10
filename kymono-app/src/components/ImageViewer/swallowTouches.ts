const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel']

/** A finger that has moved less than this may still be a long press. */
const STILL_PX = 8

/**
 * Makes touches end at `element`: the page underneath must not scroll or
 * pull-to-refresh. Returns the function that undoes it.
 *
 * A finger that rests in one place is left to the browser, which may open its own
 * long-press menu (copy or save an image). iOS drops that menu as soon as one
 * touchmove is cancelled, and a resting finger still sends touchmoves.
 */
export function swallowTouches(element: HTMLElement): () => void {
  // Where the one finger of this gesture went down, and whether it is a gesture of ours
  // by now: the finger has moved away, or a second one has joined
  let start: { x: number; y: number } | null = null
  let ours = false

  const swallow = (e: Event) => {
    e.stopPropagation()
    const touches = (e as TouchEvent).touches
    if (e.type === 'touchstart' && touches?.length === 1) {
      start = { x: touches[0].clientX, y: touches[0].clientY }
      ours = false
    }
    if (e.type !== 'touchmove') return
    if (!ours) {
      const still =
        touches?.length === 1 &&
        start !== null &&
        Math.hypot(touches[0].clientX - start.x, touches[0].clientY - start.y) < STILL_PX
      if (still) return
      ours = true
    }
    if (e.cancelable) e.preventDefault()
  }
  // Listeners that are allowed to cancel the event
  TOUCH_EVENTS.forEach((type) => element.addEventListener(type, swallow, { passive: false }))
  return () => TOUCH_EVENTS.forEach((type) => element.removeEventListener(type, swallow))
}
