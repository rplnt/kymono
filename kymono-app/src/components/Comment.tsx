import { memo, useMemo } from 'react'
import type { NodeComment } from '@/types'
import { useCurrentNode, useConfigValue, useFriends, useUser } from '@/contexts'
import { scrollToElement } from '@/utils'
import { markInHtml, splitMatches } from '@/utils/highlight'
import { useContentLinks } from '@/utils/useContentLinks'
import { useGiveK } from '@/utils/useGiveK'
import { CONFIG_PATHS } from '@/config'
import { UserAvatar } from '@/components/Avatar'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'
import { getCommentIndent } from '@/components/commentIndent'

const stopPropagation = (e: React.MouseEvent) => e.stopPropagation()

function scrollToComment(commentId: string) {
  const el = document.getElementById(`comment-${commentId}`)
  if (el) scrollToElement(el)
}

const CommentContent = memo(function CommentContent({
  html,
  highlight,
}: {
  html: string
  highlight?: readonly string[]
}) {
  const onClick = useContentLinks()
  const shown = useMemo(() => (highlight ? markInHtml(html, highlight) : html), [html, highlight])
  return (
    <div
      className="comment-content"
      dangerouslySetInnerHTML={{ __html: shown }}
      onClick={onClick}
    />
  )
})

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
  const { userId } = useUser()
  const { isFriend } = useFriends()
  const { anticsrf } = useCurrentNode()
  const [showCommentToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const k = useGiveK(comment.id, anticsrf)

  const displayKarma = comment.karma + k.given
  const authorClass =
    comment.creatorId === userId ? ' is-self' : isFriend(comment.creatorId) ? ' is-friend' : ''
  const title = comment.name || `node ${comment.id}`
  const kBtn = (
    <span className="toolbar-k-right">
      <GiveKButton given={comment.givenK} state={k.state} onGive={k.give} />
    </span>
  )

  const top = (
    <>
      <div
        className="comment-header collapsible"
        onClick={() => onToggleCollapse(comment.id, comment.childrenCount > 0)}
      >
        <UserAvatar userId={comment.creatorId} imageUrl={comment.creatorImageUrl} />
        <div className="comment-meta">
          <div className="comment-meta-line">
            <NodeLink
              id={comment.creatorId}
              className={`comment-author${authorClass}`}
              onClick={stopPropagation}
            >
              {comment.owner}
            </NodeLink>
            <Timestamp
              createdAt={comment.createdAt}
              updatedAt={comment.updatedAt}
              fullTimestamps={fullTimestamps}
            />
            {displayKarma > 0 && <span className="comment-karma karma-value">{displayKarma}K</span>}
            {(comment.isNew || comment.isOrphan) && (
              <span className="comment-badge comment-new">NEW</span>
            )}
            {comment.contentChanged && !comment.isNew && !comment.isOrphan && (
              <span className="comment-badge comment-changed">changed</span>
            )}
            {comment.isHardlink && <span className="comment-badge comment-hardlink">link</span>}
          </div>
          <NodeLink id={comment.id} className="comment-title" onClick={stopPropagation}>
            {highlight
              ? splitMatches(title, highlight).map((part, i) =>
                  part.match ? <mark key={i}>{part.text}</mark> : part.text
                )
              : title}
          </NodeLink>
        </div>
      </div>
      {!collapsed && (
        <div className="comment-body">
          <CommentContent html={comment.content} highlight={highlight} />
        </div>
      )}
    </>
  )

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
      {!showCommentToolbar ? (
        <div className="comment-toolbar">{kBtn}</div>
      ) : (
        <div className="comment-toolbar">
          <button
            className="toolbar-btn"
            disabled={!prevId}
            onClick={() => prevId && scrollToComment(prevId)}
          >
            prev
          </button>
          <span className="toolbar-sep">|</span>
          <button className="toolbar-btn" onClick={() => scrollToComment(comment.id)}>
            up
          </button>
          <span className="toolbar-sep">|</span>
          <button
            className="toolbar-btn"
            disabled={!nextId}
            onClick={() => nextId && scrollToComment(nextId)}
          >
            next
          </button>
          {kBtn}
        </div>
      )}
    </div>
  )
})
