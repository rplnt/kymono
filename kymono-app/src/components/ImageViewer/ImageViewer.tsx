import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import type { Point, Size, View } from '@/utils/imageZoom'
import { RESTING, clampView, doubleTapScale, fitSize, maxScale, zoomAbout } from '@/utils/imageZoom'
import { openInNewTab, urlPreview } from '@/utils/imageUrl'
import { CopyButton } from './CopyButton'
import { swallowTouches } from './swallowTouches'

export interface ViewedImage {
  src: string
  alt: string
  /** Real size of the image, when the page already knows it */
  natural: Size | null
}

interface ImageViewerProps {
  image: ViewedImage
  onClose: () => void
}

/** A drag this long is a drag, not a tap. */
const TAP_SLOP_PX = 8
/** Two taps this close in time are a double tap. */
const DOUBLE_TAP_MS = 300
/** Dragging the unzoomed image this far up or down closes the viewer. */
const DISMISS_PX = 90

/** Keeps taps and drags on the action bar from reaching the viewer's own gestures */
const keepFromViewer = (e: React.SyntheticEvent) => e.stopPropagation()

const viewportSize = (): Size => ({ width: window.innerWidth, height: window.innerHeight })

/**
 * One image over the whole screen: pinch, double tap or the mouse wheel zooms, a drag
 * moves the zoomed image. A tap beside the image, a swipe up or down, or Escape closes.
 * A bar along the bottom shows where the image comes from and what can be done with it.
 */
export function ImageViewer({ image, onClose }: ImageViewerProps) {
  const [natural, setNatural] = useState<Size | null>(image.natural)
  const [screen, setScreen] = useState(viewportSize)
  const [barHeight, setBarHeight] = useState(0)
  // What the image is laid out in: the screen without the action bar, which so never
  // covers a part of the image
  const viewport: Size = { width: screen.width, height: Math.max(0, screen.height - barHeight) }
  const [view, setView] = useState<View>(RESTING)
  const [dismissBy, setDismissBy] = useState(0)
  const [gesturing, setGesturing] = useState(false)

  const overlayRef = useRef<HTMLDivElement>(null)
  const barRef = useRef<HTMLDivElement>(null)
  // Gesture bookkeeping; none of it is rendered
  const pointers = useRef(new Map<number, Point>())
  const dragged = useRef(false)
  const lastTap = useRef(0)

  const fitted = natural ? fitSize(natural, viewport) : null
  const limit = natural && fitted ? maxScale(natural, fitted) : 4

  // Latest values for the listeners below, which are attached once
  const latest = useRef({ view, fitted, viewport, limit, onClose })
  useEffect(() => {
    latest.current = { view, fitted, viewport, limit, onClose }
  })

  const settle = (next: View): View => {
    const { fitted, viewport, limit } = latest.current
    return fitted ? clampView(next, fitted, viewport, limit) : RESTING
  }
  const fromCentre = (clientX: number, clientY: number): Point => ({
    x: clientX - latest.current.viewport.width / 2,
    y: clientY - latest.current.viewport.height / 2,
  })

  useEffect(() => {
    const onResize = () => {
      setScreen(viewportSize())
      setView(RESTING)
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') latest.current.onClose()
    }
    window.addEventListener('resize', onResize)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      window.removeEventListener('resize', onResize)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [])

  // The height of the bar follows the font size and the device's safe area
  useLayoutEffect(() => {
    const bar = barRef.current
    if (!bar) return
    const measure = () => setBarHeight(bar.offsetHeight)
    measure()
    if (typeof ResizeObserver === 'undefined') return
    const observer = new ResizeObserver(measure)
    observer.observe(bar)
    return () => observer.disconnect()
  }, [])

  // Touches end here, and the wheel zooms
  useEffect(() => {
    const overlay = overlayRef.current
    if (!overlay) return
    const onWheel = (e: WheelEvent) => {
      e.preventDefault()
      const current = latest.current.view
      const scale = current.scale * Math.exp(-e.deltaY / 300)
      setView(settle(zoomAbout(current, scale, fromCentre(e.clientX, e.clientY))))
    }
    const releaseTouches = swallowTouches(overlay)
    // A listener that is allowed to cancel the event
    overlay.addEventListener('wheel', onWheel, { passive: false })
    return () => {
      releaseTouches()
      overlay.removeEventListener('wheel', onWheel)
    }
  }, [])

  const onPointerDown = (e: React.PointerEvent) => {
    if (pointers.current.size === 0) dragged.current = false
    setGesturing(true)
    pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY })
    // Keep receiving the gesture when the finger leaves the image
    overlayRef.current?.setPointerCapture?.(e.pointerId)
  }

  const onPointerMove = (e: React.PointerEvent) => {
    const previous = pointers.current.get(e.pointerId)
    if (!previous) return
    const now = { x: e.clientX, y: e.clientY }
    const dx = now.x - previous.x
    const dy = now.y - previous.y

    if (pointers.current.size >= 2) {
      // Pinch: compare this finger and one other, before and after the move
      const [other] = [...pointers.current].filter(([id]) => id !== e.pointerId).map(([, p]) => p)
      const before = Math.hypot(previous.x - other.x, previous.y - other.y)
      const after = Math.hypot(now.x - other.x, now.y - other.y)
      const middle = fromCentre((now.x + other.x) / 2, (now.y + other.y) / 2)
      pointers.current.set(e.pointerId, now)
      dragged.current = true
      if (before > 0) {
        setDismissBy(0)
        setView((current) => {
          const zoomed = zoomAbout(current, (current.scale * after) / before, middle)
          // The middle of the two fingers moved by half of this finger's move
          return settle({ ...zoomed, x: zoomed.x + dx / 2, y: zoomed.y + dy / 2 })
        })
      }
      return
    }

    if (!dragged.current) {
      // Not a drag until the finger has clearly moved; `previous` stays the start point
      if (Math.hypot(dx, dy) < TAP_SLOP_PX) return
      dragged.current = true
    }
    pointers.current.set(e.pointerId, now)
    if (latest.current.view.scale > 1) {
      setView((current) => settle({ ...current, x: current.x + dx, y: current.y + dy }))
    } else {
      setDismissBy((current) => current + dy)
    }
  }

  const onPointerEnd = (e: React.PointerEvent) => {
    if (!pointers.current.delete(e.pointerId) || pointers.current.size > 0) return
    setGesturing(false)
    if (Math.abs(dismissBy) >= DISMISS_PX && e.type === 'pointerup') {
      // After the click that may follow this release, so that it cannot land on the page
      setTimeout(() => latest.current.onClose(), 0)
    } else {
      setDismissBy(0)
    }
  }

  const onClick = (e: React.MouseEvent) => {
    if (dragged.current) return
    if (!(e.target instanceof HTMLImageElement)) {
      onClose()
      return
    }
    const now = Date.now()
    if (now - lastTap.current > DOUBLE_TAP_MS) {
      lastTap.current = now
      return
    }
    lastTap.current = 0
    if (!natural || !fitted) return
    setView((current) =>
      current.scale > 1
        ? RESTING
        : settle(
            zoomAbout(current, doubleTapScale(natural, fitted), fromCentre(e.clientX, e.clientY))
          )
    )
  }

  // How far the image has been dragged towards closing: it fades the backdrop
  const fade = Math.min(1, Math.abs(dismissBy) / (DISMISS_PX * 3))

  return (
    <div
      ref={overlayRef}
      className="image-viewer"
      role="dialog"
      aria-modal="true"
      style={{
        // The image is centred in what the bar leaves
        paddingBottom: barHeight,
        ...(fade > 0 && { backgroundColor: `rgba(0, 0, 0, ${0.92 * (1 - fade)})` }),
      }}
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerEnd}
      onPointerCancel={onPointerEnd}
      onClick={onClick}
    >
      <img
        src={image.src}
        alt={image.alt}
        draggable={false}
        className={fitted ? undefined : 'image-viewer-unsized'}
        onLoad={(e) => {
          const { naturalWidth: width, naturalHeight: height } = e.currentTarget
          if (width && height) setNatural({ width, height })
        }}
        style={{
          ...(fitted && { width: fitted.width, height: fitted.height }),
          transform: `translate(${view.x}px, ${view.y + dismissBy}px) scale(${view.scale})`,
          // Follow the fingers exactly; ease only when a gesture is over
          transition: gesturing ? 'none' : undefined,
        }}
      />
      {/* Out of sight while the image is zoomed, which may then use the whole screen.
          It keeps its place, so that nothing moves when it comes and goes. */}
      <div
        ref={barRef}
        className="image-viewer-bar"
        style={view.scale > 1 ? { visibility: 'hidden' } : undefined}
        onPointerDown={keepFromViewer}
        onClick={keepFromViewer}
      >
        <span className="image-viewer-url" title={image.src}>
          {urlPreview(image.src)}
        </span>
        <CopyButton className="btn-outline image-viewer-action" label="Copy URL" text={image.src} />
        <button
          type="button"
          className="btn-outline image-viewer-action"
          onClick={() => openInNewTab(image.src)}
        >
          Open image
        </button>
      </div>
    </div>
  )
}
