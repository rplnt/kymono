import type { ReactNode } from 'react'

/** Line icons for a user's role in a node, drawn like the app's other icons */
const PATHS: Record<string, ReactNode> = {
  master: (
    <>
      <path d="M3 18h18" />
      <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 10H5z" />
    </>
  ),
  op: <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />,
  access: (
    <>
      <circle cx="7.5" cy="15.5" r="5.5" />
      <path d="M11.4 11.6L21 2" />
      <path d="M15.5 7.5l3 3L22 7l-3-3" />
    </>
  ),
  silence: (
    <>
      <line x1="1" y1="1" x2="23" y2="23" />
      <path d="M9 9v3a3 3 0 0 0 5.12 2.12M15 9.34V4a3 3 0 0 0-5.94-.6" />
      <path d="M17 16.95A7 7 0 0 1 5 12v-2m14 0v2a7 7 0 0 1-.11 1.23" />
      <line x1="12" y1="19" x2="12" y2="23" />
      <line x1="8" y1="23" x2="16" y2="23" />
    </>
  ),
  ban: (
    <>
      <circle cx="12" cy="12" r="10" />
      <line x1="4.93" y1="4.93" x2="19.07" y2="19.07" />
    </>
  ),
}

/**
 * The role (master, op, access, silence, ban) as an icon named by it. A role without an
 * icon of its own is shown as its word.
 */
export function LevelIcon({ level, size = 14 }: { level: string; size?: number }) {
  const paths = PATHS[level]
  if (!paths) return <span>{level}</span>
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
      role="img"
      aria-label={level}
    >
      <title>{level}</title>
      {paths}
    </svg>
  )
}
