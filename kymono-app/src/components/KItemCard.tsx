import React, { useState, memo } from 'react'
import type { KItem } from '@/types'
import { scrollToElement } from '@/utils'
import { useContentLinks } from '@/utils/useContentLinks'
import { useGiveK } from '@/utils/useGiveK'
import { UserAvatar } from '@/components/Avatar'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation()

const scrollToItem = (itemId: string, direction: 'prev' | 'self' | 'next') => {
  const el = document.getElementById(`k-item-${itemId}`)
  const target =
    direction === 'prev'
      ? el?.previousElementSibling
      : direction === 'next'
        ? el?.nextElementSibling
        : el
  if (target) scrollToElement(target)
}

interface KItemCardProps {
  item: KItem
  anticsrf: string | undefined
  fullTimestamps: boolean
  showToolbar: boolean
}

/** A node in a K list, shown as a comment is, with a K button. */
export const KItemCard = memo(function KItemCard({
  item,
  anticsrf,
  fullTimestamps,
  showToolbar,
}: KItemCardProps) {
  const [collapsed, setCollapsed] = useState(false)
  const k = useGiveK(item.id, anticsrf)
  const onContentClick = useContentLinks()
  const karma = item.karma + k.given

  const kBtn = (
    <span className="toolbar-k-right">
      <GiveKButton given={item.givenK} state={k.state} onGive={k.give} />
    </span>
  )

  return (
    <div id={`k-item-${item.id}`} className={`comment${collapsed ? ' collapsed' : ''}`}>
      <div className="comment-header collapsible" onClick={() => setCollapsed((prev) => !prev)}>
        <UserAvatar userId={item.creatorId} imageUrl={item.creatorImageUrl} />
        <div className="comment-meta">
          <div className="comment-meta-line">
            <NodeLink id={item.creatorId} className="comment-author" onClick={stopPropagation}>
              {item.owner}
            </NodeLink>
            <Timestamp
              createdAt={item.createdAt}
              updatedAt={item.updatedAt}
              fullTimestamps={fullTimestamps}
            />
            {karma > 0 && <span className="comment-karma karma-value">{karma}K</span>}
          </div>
          <div className="comment-meta-line">
            <NodeLink id={item.id} className="comment-title" onClick={stopPropagation}>
              {item.name || `node ${item.id}`}
            </NodeLink>
            <span className="k-parent-ref">
              <span className="k-parent-in">in</span>
              <NodeLink id={item.parentId} className="k-parent-link" onClick={stopPropagation}>
                {item.parentName}
              </NodeLink>
            </span>
          </div>
        </div>
      </div>
      {!collapsed && (
        <div className="comment-body">
          <div
            className="comment-content"
            dangerouslySetInnerHTML={{ __html: item.content }}
            onClick={onContentClick}
          />
        </div>
      )}
      {showToolbar ? (
        <div className="comment-toolbar">
          <button className="toolbar-btn" onClick={() => scrollToItem(item.id, 'prev')}>
            prev
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" onClick={() => scrollToItem(item.id, 'self')}>
            up
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" onClick={() => scrollToItem(item.id, 'next')}>
            next
          </button>
          {kBtn}
        </div>
      ) : (
        <div className="comment-toolbar">{kBtn}</div>
      )}
    </div>
  )
})
