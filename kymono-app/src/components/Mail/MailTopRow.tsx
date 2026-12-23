import { useRef } from 'react'
import type { ReactNode } from 'react'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { useGoneUnder } from '@/utils/useGoneUnder'

/**
 * The row on top of the mail: the way back, who it is with, what can be done. With the sticky
 * headers on, it is kept under the menu, a line under it once the mail goes on beneath.
 */
export function MailTopRow({ children }: { children: ReactNode }) {
  const [sticky] = useConfigValue<boolean>(CONFIG_PATHS.STICKY_HEADERS)
  const mark = useRef<HTMLDivElement>(null)
  const row = useRef<HTMLDivElement>(null)
  const pinned = useGoneUnder(mark, row, !!sticky)

  return (
    <>
      <div ref={mark} />
      <div ref={row} className={`mail-top${sticky ? ' sticky' : ''}${pinned ? ' pinned' : ''}`}>
        {children}
      </div>
    </>
  )
}

function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  )
}

export function BackButton({ onClick }: { onClick: () => void }) {
  return (
    <button className="mail-icon-btn mail-back" onClick={onClick} title="Back" aria-label="Back">
      <Icon>
        <polyline points="15 5 8 12 15 19" />
      </Icon>
    </button>
  )
}

export function ReloadButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      className="mail-icon-btn mail-reload"
      onClick={onClick}
      title="Reload"
      aria-label="Reload"
    >
      <Icon>
        <path d="M20 12a8 8 0 1 1-2.34-5.66" />
        <polyline points="20 4 20 9 15 9" />
      </Icon>
    </button>
  )
}
