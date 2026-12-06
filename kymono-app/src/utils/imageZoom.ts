export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/**
 * How the image sits in the viewer: `scale` is relative to the size that fits the
 * screen, `x`/`y` are how far the image centre is from the screen centre, in px.
 */
export interface View extends Point {
  scale: number
}

export const RESTING: View = { scale: 1, x: 0, y: 0 }

/** A small image is enlarged to fill the screen, but only this far. */
const MAX_UPSCALE = 2

/** Size at which the whole image fits the screen. */
export function fitSize(natural: Size, viewport: Size): Size {
  const ratio = Math.min(
    viewport.width / natural.width,
    viewport.height / natural.height,
    MAX_UPSCALE
  )
  return { width: natural.width * ratio, height: natural.height * ratio }
}

/** Furthest zoom: twice the image's real size, and never less than four times. */
export function maxScale(natural: Size, fitted: Size): number {
  return Math.max(4, (natural.width / fitted.width) * 2)
}

/** Where a double tap zooms to: the image's real size, or two times if that is more. */
export function doubleTapScale(natural: Size, fitted: Size): number {
  return Math.max(2, natural.width / fitted.width)
}

/** Change the scale so that the image point under `point` (from the screen centre) stays put. */
export function zoomAbout(view: View, scale: number, point: Point): View {
  const ratio = scale / view.scale
  return {
    scale,
    x: point.x - (point.x - view.x) * ratio,
    y: point.y - (point.y - view.y) * ratio,
  }
}

const within = (value: number, limit: number) => Math.max(-limit, Math.min(limit, value))

/** Keep the zoom within its limits and the image edges out of the screen. */
export function clampView(view: View, fitted: Size, viewport: Size, max: number): View {
  const scale = Math.max(1, Math.min(max, view.scale))
  // Rescale about the screen centre when the limit cut the zoom short
  const ratio = scale / view.scale
  const travelX = Math.max(0, (fitted.width * scale - viewport.width) / 2)
  const travelY = Math.max(0, (fitted.height * scale - viewport.height) / 2)
  return {
    scale,
    x: within(view.x * ratio, travelX),
    y: within(view.y * ratio, travelY),
  }
}
