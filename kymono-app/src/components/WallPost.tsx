import { memo } from 'react'
import type { NodeComment } from '@/types'
import { useCurrentNode, useConfigValue, useFriends, useUser } from '@/contexts'
import { useContentLinks } from '@/utils/useContentLinks'
import { useGiveK } from '@/utils/useGiveK'
import { CONFIG_PATHS } from '@/config'
import { UserAvatar } from '@/components/Avatar'
import { GiveKButton } from '@/components/GiveK'
import { NodeLink } from '@/components/NodeLink'
import { Timestamp } from '@/components/Timestamp'

/**
 * A post on a user's wall: the node a friend left under the user's node. Drawn like a
 * comment, but it stands alone: nothing to collapse or step through, and its replies
 * are reached through the post's own page.
 */
export const WallPost = memo(function WallPost({ post }: { post: NodeComment }) {
  const { userId } = useUser()
  const { isFriend } = useFriends()
  const { anticsrf } = useCurrentNode()
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const k = useGiveK(post.id, anticsrf)
  const handleContentClick = useContentLinks()

  const displayKarma = post.karma + k.given
  const authorClass =
    post.creatorId === userId ? ' is-self' : isFriend(post.creatorId) ? ' is-friend' : ''
  const replies = post.childrenCount

  return (
    <div id={`comment-${post.id}`} className="comment wall-post">
      <div className="comment-header">
        <UserAvatar userId={post.creatorId} imageUrl={post.creatorImageUrl} />
        <div className="comment-meta">
          <div className="comment-meta-line">
            <NodeLink id={post.creatorId} className={`comment-author${authorClass}`}>
              {post.owner}
            </NodeLink>
            <Timestamp
              createdAt={post.createdAt}
              updatedAt={post.updatedAt}
              fullTimestamps={fullTimestamps}
            />
            {displayKarma > 0 && <span className="comment-karma karma-value">{displayKarma}K</span>}
            {post.isNew && <span className="comment-badge comment-new">NEW</span>}
            {post.contentChanged && !post.isNew && (
              <span className="comment-badge comment-changed">changed</span>
            )}
            {post.isHardlink && <span className="comment-badge comment-hardlink">link</span>}
          </div>
          {post.name && (
            <NodeLink id={post.id} className="comment-title">
              {post.name}
            </NodeLink>
          )}
        </div>
      </div>
      {post.content && (
        <div className="comment-body">
          <div
            className="comment-content"
            dangerouslySetInnerHTML={{ __html: post.content }}
            onClick={handleContentClick}
          />
        </div>
      )}
      <div className="comment-toolbar">
        {replies > 0 && (
          <NodeLink id={post.id} className="wall-post-replies">
            {replies} {replies === 1 ? 'reply' : 'replies'}
          </NodeLink>
        )}
        <span className="toolbar-k-right">
          <GiveKButton given={post.givenK} state={k.state} onGive={k.give} />
        </span>
      </div>
    </div>
  )
})
