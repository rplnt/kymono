import { memo, useMemo } from 'react'
import type { CSSProperties } from 'react'
import type { FriendSubmission } from '@/types'
import { parseServerDate } from '@/utils/date'
import { CommentHeader } from '@/components/CommentParts'
import { NodeLink } from '@/components/NodeLink'

interface SubmissionCardProps {
  item: FriendSubmission
  fullTimestamps: boolean
  /** Steps of extra space above it, for the time since the submission above */
  gapBefore?: number
}

/**
 * A submission on a module's own page: headed as a comment is, with as much of the text as
 * the server gives (it cuts it, and marks the cut with a trailing "...").
 */
export const SubmissionCard = memo(function SubmissionCard({
  item,
  fullTimestamps,
  gapBefore = 0,
}: SubmissionCardProps) {
  const written = useMemo(
    () => ({
      creatorId: item.creatorId,
      creatorImageUrl: item.creatorImageUrl,
      owner: item.login,
      createdAt: parseServerDate(item.createdAt),
      updatedAt: null,
    }),
    [item]
  )
  const truncated = item.content.endsWith('...')

  return (
    <div
      className="comment submission-card"
      style={gapBefore > 0 ? ({ '--time-gap': gapBefore } as CSSProperties) : undefined}
    >
      <CommentHeader node={written} karma={item.karma} fullTimestamps={fullTimestamps}>
        <div className="comment-meta-line">
          <NodeLink id={item.id} className="comment-title">
            {item.name || `node ${item.id}`}
          </NodeLink>
          <span className="k-parent-ref">
            <span className="k-parent-in">in</span>
            <NodeLink id={item.parentId} className="k-parent-link">
              {item.parentName}
            </NodeLink>
          </span>
        </div>
      </CommentHeader>
      {item.content && (
        <div className="comment-body">
          <div className="comment-content">
            {truncated ? item.content.slice(0, -3) : item.content}
            {truncated && (
              <NodeLink id={item.id} className="fs-truncated" title="Read all of it">
                [...]
              </NodeLink>
            )}
          </div>
        </div>
      )}
    </div>
  )
})
