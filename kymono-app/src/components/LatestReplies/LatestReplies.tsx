import { useMemo, useState } from 'react'
import type { LatestReply } from '@/types'
import { NodeLink } from '@/components/NodeLink'

const MAX_PER_GROUP = 3

interface ReplyGroup {
  parentId: string
  parentName: string
  replies: LatestReply[]
}

interface LatestRepliesProps {
  replies: LatestReply[]
  lastLoadedAt: string | null
  onNavigate?: () => void
}

const hideBrokenImage = (e: React.SyntheticEvent<HTMLImageElement>) => {
  e.currentTarget.style.display = 'none'
}

function ReplyGroupView({ group, onNavigate }: { group: ReplyGroup; onNavigate?: () => void }) {
  const shown = group.replies.slice(0, MAX_PER_GROUP)
  const extra = group.replies.length - MAX_PER_GROUP

  return (
    <div className="reply-group">
      <NodeLink
        id={group.parentId}
        className="reply-group-parent text-fade-right"
        onClick={onNavigate}
      >
        <span className="lr-in">in</span>
        {group.parentName}
      </NodeLink>
      {shown.map((reply) => (
        <div key={reply.id} className="lr-entry">
          <span className="lr-branch">{'\u2514'}</span>
          <img
            src={reply.creatorImageUrl}
            alt={reply.login}
            title={reply.login}
            className="lr-avatar avatar-img"
            onError={hideBrokenImage}
          />
          <NodeLink id={reply.id} className="lr-text text-fade-right" onClick={onNavigate}>
            {reply.content}
          </NodeLink>
        </div>
      ))}
      {extra > 0 && (
        <NodeLink id={group.parentId} className="lr-more" onClick={onNavigate}>
          +{extra} more
        </NodeLink>
      )}
    </div>
  )
}

export function LatestReplies({ replies, lastLoadedAt, onNavigate }: LatestRepliesProps) {
  const [showOlder, setShowOlder] = useState(false)

  const { newGroups, oldGroups } = useMemo(() => {
    const freshMap = new Map<string, ReplyGroup>()
    const oldMap = new Map<string, ReplyGroup>()

    for (const reply of replies) {
      // Strictly newer: the mark is the timestamp of the newest reply already shown
      const isNew = !lastLoadedAt || reply.createdAt > lastLoadedAt
      const target = isNew ? freshMap : oldMap

      const existing = target.get(reply.parentId)
      if (existing) {
        existing.replies.push(reply)
      } else {
        target.set(reply.parentId, {
          parentId: reply.parentId,
          parentName: reply.parentName,
          replies: [reply],
        })
      }
    }

    return {
      newGroups: Array.from(freshMap.values()),
      oldGroups: Array.from(oldMap.values()),
    }
  }, [replies, lastLoadedAt])

  if (newGroups.length === 0 && oldGroups.length === 0) return null

  return (
    <div className="latest-replies-section">
      <div className="latest-replies-header">
        <span className="latest-replies-title section-label">latest.replies</span>
      </div>

      <div className="latest-replies-list">
        {newGroups.map((group) => (
          <ReplyGroupView key={group.parentId} group={group} onNavigate={onNavigate} />
        ))}

        {oldGroups.length > 0 && (
          <>
            <button className="lr-show-older" onClick={() => setShowOlder((prev) => !prev)}>
              {showOlder ? 'hide' : 'show'} older (
              {oldGroups.reduce((n, g) => n + g.replies.length, 0)})
            </button>
            {showOlder &&
              oldGroups.map((group) => (
                <ReplyGroupView key={group.parentId} group={group} onNavigate={onNavigate} />
              ))}
          </>
        )}
      </div>
    </div>
  )
}
