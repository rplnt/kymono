import { Fragment, useRef } from 'react'
import type { ReactNode, RefObject } from 'react'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { useGoneUnder } from '@/utils/useGoneUnder'
import { scrollToTop } from '@/utils/scroll'

interface StickyBarProps {
  /** Where the page's own header ends: the bar is shown once that has gone under the menu */
  headerEnd: RefObject<HTMLElement | null>
  /** What the bar is, for screen readers */
  label: string
  children: ReactNode
}

/**
 * A page's header in one line, kept under the menu while the header itself is scrolled
 * away (an option). It lies over the page, so showing it moves nothing.
 */
export function StickyBar({ headerEnd, label, children }: StickyBarProps) {
  const [enabled] = useConfigValue<boolean>(CONFIG_PATHS.STICKY_HEADERS)
  const bar = useRef<HTMLDivElement>(null)
  const shown = useGoneUnder(headerEnd, bar, !!enabled)

  if (!enabled) return null
  return (
    <div
      ref={bar}
      className={`sticky-bar${shown ? ' shown' : ''}`}
      role="region"
      aria-label={label}
      aria-hidden={!shown}
      inert={!shown}
    >
      <div className="sticky-bar-inner">{children}</div>
    </div>
  )
}

/** An arrow up, drawn: the ↑ character depends on the font of the device */
function UpIcon() {
  return (
    <svg
      width="16"
      height="16"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <line x1="12" y1="20" x2="12" y2="5" />
      <polyline points="5 12 12 5 19 12" />
    </svg>
  )
}

/** The bar's title, after an arrow up: it takes the reader back to the top of the page */
export function StickyBarTitle({ children }: { children: ReactNode }) {
  return (
    <button className="sticky-bar-title" onClick={scrollToTop} title="Back to the top">
      <UpIcon />
      {children}
    </button>
  )
}

interface Section {
  label: ReactNode
  /** Where it takes the reader: the start of the section */
  onClick: () => void
}

/** The bar as a home module's header: where the reader is, each part a way back to its start */
export function StickyBarSections({ sections }: { sections: Section[] }) {
  return (
    <div className="sticky-bar-sections">
      <span className="module-header-stub" />
      {sections.map((section, i) => (
        <Fragment key={i}>
          {i > 0 && <span className="sticky-bar-sep">/</span>}
          <button className="sticky-bar-section" onClick={section.onClick}>
            {section.label}
          </button>
        </Fragment>
      ))}
      <span className="module-header-line" />
    </div>
  )
}
