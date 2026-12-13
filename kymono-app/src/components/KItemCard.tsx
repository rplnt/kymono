import React, { useState, memo } from 'react'
import type { KItem } from '@/types'
import { scrollToElement } from '@/utils'
import { useGiveK } from '@/utils/useGiveK'
import { CommentBody, CommentHeader, CommentToolbar } from '@/components/CommentParts'
import type { CommentNav } from '@/components/CommentParts'
import { NodeLink } from '@/components/NodeLink'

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
  const nav: CommentNav | undefined = showToolbar
    ? {
        prev: () => scrollToItem(item.id, 'prev'),
        up: () => scrollToItem(item.id, 'self'),
        next: () => scrollToItem(item.id, 'next'),
      }
    : undefined

  return (
    <div id={`k-item-${item.id}`} className={`comment${collapsed ? ' collapsed' : ''}`}>
      <CommentHeader
        node={item}
        karma={item.karma + k.given}
        fullTimestamps={fullTimestamps}
        onClick={() => setCollapsed((prev) => !prev)}
        collapsible
      >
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
      </CommentHeader>
      {!collapsed && <CommentBody html={item.content} />}
      <CommentToolbar nav={nav} givenK={item.givenK} k={k} />
    </div>
  )
})
