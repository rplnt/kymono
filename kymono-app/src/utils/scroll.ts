const cssPx = (el: Element, name: string) => parseInt(getComputedStyle(el).getPropertyValue(name))

/** The height of the menu at its full size */
export function menuHeight(): number {
  return cssPx(document.documentElement, '--menu-height') || 56
}

/** What covers the top of the page: the menu (none when it is at the bottom), a sticky bar */
export function topInset(): number {
  const inset = cssPx(
    document.getElementById('main-menu') ?? document.documentElement,
    '--top-inset'
  )
  return Number.isNaN(inset) ? menuHeight() : inset
}

/**
 * Smooth-scroll to an element, keeping it clear of the fixed menu.
 */
export function scrollToElement(el: Element): void {
  const top = el.getBoundingClientRect().top + window.scrollY - topInset() - 8
  window.scrollTo({ top, behavior: 'smooth' })
}

/** Smooth-scroll back to the top of the page */
export function scrollToTop(): void {
  window.scrollTo({ top: 0, behavior: 'smooth' })
}
