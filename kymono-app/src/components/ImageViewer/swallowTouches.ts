const TOUCH_EVENTS = ['touchstart', 'touchmove', 'touchend', 'touchcancel']

/**
 * Makes touches end at `element`: the page underneath must not scroll or
 * pull-to-refresh. Returns the function that undoes it.
 */
export function swallowTouches(element: HTMLElement): () => void {
  const swallow = (e: Event) => {
    e.stopPropagation()
    if (e.type === 'touchmove' && e.cancelable) e.preventDefault()
  }
  // Listeners that are allowed to cancel the event
  TOUCH_EVENTS.forEach((type) => element.addEventListener(type, swallow, { passive: false }))
  return () => TOUCH_EVENTS.forEach((type) => element.removeEventListener(type, swallow))
}
