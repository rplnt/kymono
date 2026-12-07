import type { Point, Size } from './imageZoom'

const cut = (text: string, max: number) =>
  text.length <= max ? text : text.slice(0, max - 1) + '…'

/**
 * A short, one-line form of an absolute address that keeps what identifies it: the host
 * and the end of the path ("i.imgur.com/…/abc.jpg"). No scheme, query or fragment.
 */
export function urlPreview(url: string, max = 40): string {
  let parsed: URL
  try {
    parsed = new URL(url)
  } catch {
    return cut(url, max)
  }
  if (!parsed.host) return cut(url, max)

  const host = parsed.host.replace(/^www\./, '')
  const segments = parsed.pathname.split('/').filter(Boolean)
  if (segments.length === 0) return cut(host, max)

  const last = segments[segments.length - 1]
  const head = `${host}/${segments.length > 1 ? '…/' : ''}`
  const room = max - head.length
  if (last.length <= room) return head + last
  // Too long: the end of the file name says more than its start
  if (room < 4) return cut(head + last, max)
  return `${head}…${last.slice(last.length - (room - 1))}`
}

/** Copies text to the clipboard; false when the browser has none or refuses. */
export async function copyText(text: string): Promise<boolean> {
  try {
    if (!navigator.clipboard?.writeText) return false
    await navigator.clipboard.writeText(text)
    return true
  } catch {
    return false
  }
}

/**
 * Where to put a box of `size` that opens at the point `at`: to the right of and below
 * the point, or on the other side of it where that does not fit. Only when it fits on
 * neither side is it slid over the point, so that all of it is on screen.
 */
export function placeAt(at: Point, size: Size, viewport: Size, margin = 8): Point {
  const place = (point: number, length: number, available: number) => {
    const fitsAfter = point + length <= available - margin
    const fitsBefore = point - length >= margin
    const start = fitsAfter || !fitsBefore ? point : point - length
    return Math.max(margin, Math.min(start, available - length - margin))
  }
  return {
    x: place(at.x, size.width, viewport.width),
    y: place(at.y, size.height, viewport.height),
  }
}

/** Opens an address in a new tab, which gets no handle on this page. */
export function openInNewTab(url: string): void {
  window.open(url, '_blank', 'noopener')
}
