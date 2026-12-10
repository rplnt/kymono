import { useEffect, useLayoutEffect, useRef } from 'react'
import type { Point } from '@/utils/imageZoom'
import { openInNewTab, placeAt, urlPreview } from '@/utils/imageUrl'
import { CopyButton } from './CopyButton'
import { swallowTouches } from './swallowTouches'

interface ImageMenuProps {
  /** Address of the tapped image */
  src: string
  /** Address of the link the image is part of, if it is */
  href: string | null
  /** Where the tap was, in the viewport */
  at: Point
  onClose: () => void
  onView: () => void
  onOpenLink: () => void
}

/**
 * What can be done with a tapped image, and with the link around it. Opens where the
 * tap was. A tap anywhere else, Escape or an action that has run closes it.
 */
export function ImageMenu({ src, href, at, onClose, onView, onOpenLink }: ImageMenuProps) {
  const backdropRef = useRef<HTMLDivElement>(null)
  const menuRef = useRef<HTMLDivElement>(null)

  const latestOnClose = useRef(onClose)
  useEffect(() => {
    latestOnClose.current = onClose
  })

  // Beside the tap and wholly on screen, but not under the finger: a second tap must
  // not land on an action. Set here and not in the markup: the size of the menu is
  // only known once it is in the page.
  useLayoutEffect(() => {
    const menu = menuRef.current
    if (!menu) return
    const position = placeAt(
      at,
      { width: menu.offsetWidth, height: menu.offsetHeight },
      { width: window.innerWidth, height: window.innerHeight }
    )
    menu.style.left = `${position.x}px`
    menu.style.top = `${position.y}px`
    menu.querySelector('button')?.focus({ preventScroll: true })
  }, [at])

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') latestOnClose.current()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [])

  useEffect(() => (backdropRef.current ? swallowTouches(backdropRef.current) : undefined), [])

  return (
    <div
      ref={backdropRef}
      className="image-menu-backdrop"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div ref={menuRef} className="image-menu" role="menu" aria-label="Image actions">
        {href && (
          <>
            <div className="image-menu-head">
              <span className="image-menu-kind">Link</span>
              <span className="image-menu-url" title={href}>
                {urlPreview(href)}
              </span>
            </div>
            <button type="button" role="menuitem" className="image-menu-item" onClick={onOpenLink}>
              Open link
            </button>
            <CopyButton
              role="menuitem"
              className="image-menu-item"
              label="Copy link URL"
              text={href}
              onCopied={onClose}
            />
          </>
        )}
        <div className="image-menu-head">
          <span className="image-menu-kind">Image</span>
          <span className="image-menu-url" title={src}>
            {urlPreview(src)}
          </span>
        </div>
        <button type="button" role="menuitem" className="image-menu-item" onClick={onView}>
          View image
        </button>
        <CopyButton
          role="menuitem"
          className="image-menu-item"
          label="Copy image URL"
          text={src}
          onCopied={onClose}
        />
        <button
          type="button"
          role="menuitem"
          className="image-menu-item"
          onClick={() => {
            openInNewTab(src)
            onClose()
          }}
        >
          Open image
        </button>
      </div>
    </div>
  )
}
