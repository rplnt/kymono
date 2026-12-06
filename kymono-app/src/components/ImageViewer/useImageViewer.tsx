import { useCallback, useEffect, useState } from 'react'
import type { ReactNode } from 'react'
import { ImageViewer } from './ImageViewer'
import type { ViewedImage } from './ImageViewer'

/** User-authored content: images in here open in the viewer. */
const CONTENT = '.comment-content, .node-content'

/** Marks the history entry the open viewer adds, so that going back closes it. */
const HISTORY_FLAG = 'imageViewer'

const viewerInHistory = () => Boolean(window.history.state?.[HISTORY_FLAG])

/**
 * Opens images in user-authored content full screen when they are tapped. Images
 * inside a link are left to the link. Returns the viewer to render, if one is open.
 */
export function useImageViewer(enabled: boolean): ReactNode {
  const [image, setImage] = useState<ViewedImage | null>(null)

  useEffect(() => {
    if (!enabled) return

    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0) return
      if (e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const img = e.target
      if (!(img instanceof HTMLImageElement) || !img.src) return
      if (!img.closest(CONTENT) || img.closest('a')) return

      // The viewer gets a history entry of its own (same address, same router entry),
      // so the back button or gesture closes it instead of leaving the page.
      window.history.pushState({ ...window.history.state, [HISTORY_FLAG]: true }, '')
      setImage({
        src: img.currentSrc || img.src,
        alt: img.alt,
        natural:
          img.naturalWidth && img.naturalHeight
            ? { width: img.naturalWidth, height: img.naturalHeight }
            : null,
      })
    }
    const onPopState = () => setImage(null)

    document.addEventListener('click', onClick)
    window.addEventListener('popstate', onPopState)
    return () => {
      document.removeEventListener('click', onClick)
      window.removeEventListener('popstate', onPopState)
    }
  }, [enabled])

  const close = useCallback(() => {
    // Leaving the viewer's history entry closes it (see onPopState)
    if (viewerInHistory()) window.history.back()
    else setImage(null)
  }, [])

  return image && <ImageViewer key={image.src} image={image} onClose={close} />
}
