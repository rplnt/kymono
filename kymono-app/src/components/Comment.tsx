import { memo } from 'react'
import type { NodeComment } from '@/types'
import { useCurrentNode, useConfigValue } from '@/contexts'
import { scrollToElement } from '@/utils'
import { splitMatches } from '@/utils/highlight'
import { useGiveK } from '@/utils/useGiveK'
import { CONFIG_PATHS } from '@/config'
import { CommentBody, CommentHeader, CommentToolbar } from '@/components/CommentParts'
import type { CommentNav } from '@/components/CommentParts'
import { NodeLink } from '@/components/NodeLink'
import { getCommentIndent } from '@/components/commentIndent'

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation()

function scrollToComment(commentId: string) {
  const el = document.getElementById(`comment-${commentId}`)
  if (el) scrollToElement(el)
}

export interface CommentProps {
  comment: NodeComment
  level: number
  collapsed: 'body' | 'subtree' | undefined
  /** Must be stable between renders: a thread re-renders only the comments whose props change. */
  onToggleCollapse: (commentId: string, hasChildren: boolean) => void
  /** Targets of the prev/next toolbar buttons; null disables the button. */
  prevId: string | null
  nextId: string | null
  /** Texts to mark wherever the title or the content has them; must be stable between renders */
  highlight?: readonly string[]
  /**
   * The level in the thread of a comment shown out of it, where an indent would say it
   * answers the comment above: shown as bars, one a level
   */
  threadLevel?: number
}

export const Comment = memo(function Comment({
  comment,
  level,
  collapsed,
  onToggleCollapse,
  prevId,
  nextId,
  highlight,
  threadLevel = 0,
}: CommentProps) {
  const { anticsrf } = useCurrentNode()
  const [showCommentToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const k = useGiveK(comment.id, anticsrf)

  const title = comment.name || `node ${comment.id}`
  // An orphan is new to the reader in any case
  const isNew = comment.isNew || comment.isOrphan

  const top = (
    <>
      <CommentHeader
        node={comment}
        karma={comment.karma + k.given}
        fullTimestamps={fullTimestamps}
        onClick={() => onToggleCollapse(comment.id, comment.childrenCount > 0)}
        collapsible
        isNew={isNew}
        contentChanged={comment.contentChanged}
        isHardlink={comment.isHardlink}
      >
        <NodeLink id={comment.id} className="comment-title" onClick={stopPropagation}>
          {highlight
            ? splitMatches(title, highlight).map((part, i) =>
                part.match ? <mark key={i}>{part.text}</mark> : part.text
              )
            : title}
        </NodeLink>
      </CommentHeader>
      {!collapsed && <CommentBody html={comment.content} highlight={highlight} />}
    </>
  )

  const nav: CommentNav | undefined = showCommentToolbar
    ? {
        prev: prevId ? () => scrollToComment(prevId) : null,
        up: () => scrollToComment(comment.id),
        next: nextId ? () => scrollToComment(nextId) : null,
      }
    : undefined

  return (
    <div
      id={`comment-${comment.id}`}
      className={`comment${comment.isOrphan ? ' comment-orphan' : ''}${collapsed ? ' collapsed' : ''}`}
      style={{ marginLeft: `${getCommentIndent(level)}px` }}
    >
      {threadLevel > 0 ? (
        <div className="comment-depth">
          {Array.from({ length: threadLevel }, (_, i) => (
            <span key={i} className="comment-depth-bar" />
          ))}
          <div className="comment-depth-main">{top}</div>
        </div>
      ) : (
        top
      )}
      <CommentToolbar nav={nav} givenK={comment.givenK} k={k} />
    </div>
  )
})
