import { useState } from 'react'
import { useConfigValue } from '@/contexts'
import { CONFIG_PATHS } from '@/config'
import { getStarredList, toggleStar } from '@/utils'
import { formatRelativeDate, formatDate } from '@/utils/date'
import { useTitle } from '@/utils/useTitle'
import type { StarredNode } from '@/utils'
import { NodeLink } from '@/components/NodeLink'

export function Starred() {
  const [items, setItems] = useState(() => getStarredList())
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)

  useTitle('Starred')

  const handleUnstar = (item: StarredNode) => {
    toggleStar(item.id, item.name)
    setItems(getStarredList())
  }

  if (items.length === 0) {
    return <div className="starred-empty">No starred nodes</div>
  }

  return (
    <div className="starred-list">
      {items.map((item) => {
        const date = new Date(item.addedAt)
        const timeStr = fullTimestamps ? formatDate(date) : formatRelativeDate(date)
        return (
          <div key={item.id} className="starred-item">
            <button className="star-btn active" onClick={() => handleUnstar(item)} title="Unstar">
              &#9733;
            </button>
            <NodeLink id={item.id} className="node-link">
              {item.name}
            </NodeLink>
            <span className="starred-time">{timeStr}</span>
          </div>
        )
      })}
    </div>
  )
}
