import { memo } from 'react'
import type { NodeComment } from '@/types'
import { useCurrentNode, useConfigValue } from '@/contexts'
import { useGiveK } from '@/utils/useGiveK'
import { CONFIG_PATHS } from '@/config'
import { CommentBody, CommentHeader, CommentToolbar } from '@/components/CommentParts'
import { NodeLink } from '@/components/NodeLink'

/**
 * A post on a user's wall: the node a friend left under the user's node. Drawn like a
 * comment, but it stands alone: nothing to collapse or step through, and its replies
 * are reached through the post's own page.
 */
export const WallPost = memo(function WallPost({ post }: { post: NodeComment }) {
  const { anticsrf } = useCurrentNode()
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const k = useGiveK(post.id, anticsrf)
  const replies = post.childrenCount

  return (
    <div id={`comment-${post.id}`} className="comment wall-post">
      <CommentHeader
        node={post}
        karma={post.karma + k.given}
        fullTimestamps={fullTimestamps}
        isNew={post.isNew}
        contentChanged={post.contentChanged}
        isHardlink={post.isHardlink}
      >
        {post.name && (
          <NodeLink id={post.id} className="comment-title">
            {post.name}
          </NodeLink>
        )}
      </CommentHeader>
      {post.content && <CommentBody html={post.content} />}
      <CommentToolbar givenK={post.givenK} k={k}>
        {replies > 0 && (
          <NodeLink id={post.id} className="wall-post-replies">
            {replies} {replies === 1 ? 'reply' : 'replies'}
          </NodeLink>
        )}
      </CommentToolbar>
    </div>
  )
})
