import { useState, useMemo } from 'react'
import type { Person } from '@/types'
import { isIdle } from '@/utils'
import { NodeLink } from '@/components/NodeLink'

interface PeopleListProps {
  people: Person[]
  onNavigate?: () => void
}

export function PeopleList({ people, onNavigate }: PeopleListProps) {
  const [expanded, setExpanded] = useState(false)

  const others = useMemo(
    () =>
      people
        .filter((p) => !p.isFriend)
        .sort((a, b) => Number(isIdle(a)) - Number(isIdle(b)) || a.login.localeCompare(b.login)),
    [people]
  )

  if (others.length === 0) return null

  return (
    <div className="people-section">
      <div className="people-header" onClick={() => setExpanded((v) => !v)}>
        <span className="people-title section-label">
          people ({others.filter((p) => !isIdle(p)).length}/{others.length})
        </span>
        <span className="people-toggle">{expanded ? '−' : '+'}</span>
      </div>

      {expanded && (
        <div className="people-list">
          {others.map((p) => (
            <NodeLink
              key={p.userId}
              id={p.userId}
              className={`people-name${isIdle(p) ? ' is-idle' : ''}`}
              onClick={onNavigate}
            >
              {p.login}
            </NodeLink>
          ))}
        </div>
      )}
    </div>
  )
}
