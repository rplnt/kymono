import { useCallback, useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import type { ImageTapMode } from '@/config'
import type { Point } from '@/utils/imageZoom'
import { ImageMenu } from './ImageMenu'
import { ImageViewer } from './ImageViewer'
import type { ViewedImage } from './ImageViewer'

/** User-authored content: taps on images in here are handled. */
const CONTENT = '.comment-content, .node-content'

/** Marks the history entry an open viewer or menu adds, so that going back closes it. */
const HISTORY_FLAG = 'imageViewer'

const overlayInHistory = () => Boolean(window.history.state?.[HISTORY_FLAG])

/** Whether following the link leaves this page where it is (a new tab or window) */
const opensElsewhere = (link: HTMLAnchorElement) =>
  !['', '_self', '_top', '_parent'].includes(link.target.toLowerCase())

/** What is open over the page */
type Overlay =
  | { kind: 'viewer'; image: ViewedImage }
  | {
      kind: 'menu'
      image: ViewedImage
      /** The link the image is part of */
      link: HTMLAnchorElement | null
      at: Point
    }

/**
 * Handles taps on images in user-authored content, the way the setting says:
 * - "viewer": the image opens full screen; an image inside a link is left to the link.
 * - "menu": a menu of actions opens, also for an image inside a link (the link is
 *   not followed).
 * Returns what to render over the page, if anything is open.
 */
export function useImageTap(mode: ImageTapMode): ReactNode {
  const [overlay, setOverlay] = useState<Overlay | null>(null)
  // Leaving the overlay's history entry takes a moment: what to do once it is left,
  // and whether that is under way (a second request to close must not go back again)
  const closing = useRef(false)
  const afterClose = useRef<(() => void) | null>(null)

  useEffect(() => {
    if (mode !== 'viewer' && mode !== 'menu') return

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const img = e.target
      if (!(img instanceof HTMLImageElement) || !img.src) return
      if (!img.closest(CONTENT)) return
      const anchor = img.closest('a')
      if (mode === 'viewer' && anchor) return

      if (mode === 'menu') {
        // The tap is the menu's: it follows no link and reaches no other handler
        e.preventDefault()
        e.stopPropagation()
      }

      // The overlay gets a history entry of its own (same address, same router entry),
      // so the back button or gesture closes it instead of leaving the page.
      window.history.pushState({ ...window.history.state, [HISTORY_FLAG]: true }, '')
      const image: ViewedImage = {
        src: img.currentSrc || img.src,
        alt: img.alt,
        natural:
          img.naturalWidth && img.naturalHeight
            ? { width: img.naturalWidth, height: img.naturalHeight }
            : null,
      }
      setOverlay(
        mode === 'menu'
          ? {
              kind: 'menu',
              image,
              link: anchor?.href ? anchor : null,
              at: { x: e.clientX, y: e.clientY },
            }
          : { kind: 'viewer', image }
      )
    }
    const onPopState = () => {
      const then = afterClose.current
      closing.current = false
      afterClose.current = null
      setOverlay(null)
      then?.()
    }

    // The menu takes the tap before the content's own handlers (links to nodes) see it
    const capture = mode === 'menu'
    document.addEventListener('click', onClick, capture)
    window.addEventListener('popstate', onPopState)
    return () => {
      document.removeEventListener('click', onClick, capture)
      window.removeEventListener('popstate', onPopState)
    }
  }, [mode])

  /** Closes what is open; `then` runs once the page is back on its own history entry. */
  const close = useCallback((then?: () => void) => {
    if (closing.current) return
    if (overlayInHistory()) {
      // Leaving the overlay's history entry closes it (see onPopState)
      closing.current = true
      afterClose.current = then ?? null
      window.history.back()
    } else {
      setOverlay(null)
      then?.()
    }
  }, [])
  const closeNow = useCallback(() => close(), [close])

  if (!overlay) return null
  const { image } = overlay
  if (overlay.kind === 'viewer') {
    return <ImageViewer key={image.src} image={image} onClose={closeNow} />
  }

  const { link } = overlay
  return (
    <ImageMenu
      src={image.src}
      href={link ? link.href : null}
      at={overlay.at}
      onClose={closeNow}
      // Same history entry: going back closes the viewer just as it would the menu
      onView={() => setOverlay({ kind: 'viewer', image })}
      onOpenLink={() => {
        if (!link) return
        // Tap the link itself, so that it opens exactly as it does without the menu
        const follow = () => (link.isConnected ? link.click() : window.location.assign(link.href))
        if (opensElsewhere(link)) {
          // A new tab may only be opened while the tap is being handled
          follow()
          close()
        } else {
          // This page moves on: first off the menu's history entry, then to the link
          close(follow)
        }
      }}
    />
  )
}
