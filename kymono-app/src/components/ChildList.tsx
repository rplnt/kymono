import { useMemo, useState } from 'react'
import type { NodeComment } from '@/types'
import { foldText } from '@/utils/highlight'
import { foldedText } from '@/utils/textFilter'
import { NodeLink } from '@/components/NodeLink'

// A name as it is compared: without regard to case or accents
const nameText = foldedText((child: NodeComment) => child.name)

interface ChildListProps {
  /** In the server's order, by kind and then by name, so that a further page goes under these */
  items: NodeComment[]
}

/** Children listed by name. The filter looks through those that are loaded. */
export function ChildList({ items }: ChildListProps) {
  const [filter, setFilter] = useState('')

  const filtered = useMemo(() => {
    const needle = foldText(filter.trim())
    return needle ? items.filter((child) => nameText(child).includes(needle)) : items
  }, [items, filter])

  return (
    <>
      <input
        type="search"
        className="filter-field"
        placeholder="Filter..."
        value={filter}
        onChange={(e) => setFilter(e.target.value)}
        autoComplete="off"
      />
      {filtered.map((child) => (
        <div key={child.id} className="node-child-item list-row">
          <NodeLink id={child.id} className="node-child-name">
            {child.name || `node ${child.id}`}
          </NodeLink>
          {child.childrenCount > 0 && (
            <span className="node-child-children">{child.childrenCount}</span>
          )}
          {child.karma > 0 && <span className="node-child-karma karma-value">{child.karma}K</span>}
          <NodeLink id={child.creatorId} className="node-child-author">
            {child.owner}
          </NodeLink>
        </div>
      ))}
    </>
  )
}
