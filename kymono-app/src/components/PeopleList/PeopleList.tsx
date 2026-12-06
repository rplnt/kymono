import { useState, useMemo } from 'react'
import type { Person } from '@/types'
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
        .filter((p) => !p.isFriend && (p.idleMinutes ?? 0) < 60)
        .sort((a, b) => a.login.localeCompare(b.login)),
    [people]
  )

  if (others.length === 0) return null

  return (
    <div className="people-section">
      <div className="people-header" onClick={() => setExpanded((v) => !v)}>
        <span className="people-title section-label">people ({others.length})</span>
        <span className="people-toggle">{expanded ? '−' : '+'}</span>
      </div>

      {expanded && (
        <div className="people-list">
          {others.map((p) => (
            <NodeLink key={p.userId} id={p.userId} className="people-name" onClick={onNavigate}>
              {p.login}
            </NodeLink>
          ))}
        </div>
      )}
    </div>
  )
}
