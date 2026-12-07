import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams } from 'react-router-dom'
import type { NodeData, NodeComment } from '@/types'
import { useCurrentNode, useConfigValue } from '@/contexts'
import {
  fetchNodeData,
  scrollToElement,
  recordVisit,
  toggleStar,
  isStarred,
  addFriend,
} from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { layoutThread } from '@/utils/thread'
import { useHistoryState } from '@/utils/useHistoryState'
import type { CollapseState } from '@/utils/thread'
import { CONFIG_PATHS } from '@/config'
import { ChildList } from '@/components/ChildList'
import { Comment } from '@/components/Comment'
import { getCommentIndent } from '@/components/commentIndent'
import { NodeHeader } from '@/components/NodeHeader'
import { ReplyForm } from '@/components/ReplyForm'
import { WallPost } from '@/components/WallPost'

const NOTHING_COLLAPSED = new Map<string, CollapseState>()
const NO_COMMENTS: NodeComment[] = []

// Templates whose children are listed by name instead of shown as a thread
const isListTemplate = (templateId: string) => templateId === '2' || templateId === '14'

export function Node() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { setCurrentNode, anticsrf, setAnticsrf } = useCurrentNode()
  const [node, setNode] = useState<NodeData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [comments, setComments] = useState<NodeComment[]>([])
  // What was revealed and collapsed belongs to the history entry: coming back to the
  // node finds the page as long as it was, so the scroll position still fits.
  const [topicCollapsed, setTopicCollapsed] = useHistoryState<boolean | null>('node.topic', null)
  const [collapsedComments, setCollapsedComments] = useHistoryState(
    'node.collapsed',
    NOTHING_COLLAPSED
  )
  const [progressiveComments] = useConfigValue<boolean>(CONFIG_PATHS.NODE_PROGRESSIVE_COMMENTS)
  const [autoLoadCommentsOnScroll] = useConfigValue<boolean>(
    CONFIG_PATHS.NODE_AUTO_LOAD_COMMENTS_SCROLL
  )
  const [hideTopic] = useConfigValue<boolean>(CONFIG_PATHS.NODE_HIDE_TOPIC)
  const [visibleBatches, setVisibleBatches] = useHistoryState('node.batches', 1)
  const [starred, setStarred] = useState(false)
  // Identifies the latest load, so a response that arrives late is ignored
  const loadIdRef = useRef(0)

  useTitle(node?.name)

  const toggleCommentCollapsed = useCallback(
    (commentId: string, hasChildren: boolean) => {
      setCollapsedComments((prev) => {
        const next = new Map(prev)
        const current = next.get(commentId)
        if (current === undefined) {
          next.set(commentId, 'body')
        } else if (current === 'body' && hasChildren) {
          next.set(commentId, 'subtree')
        } else {
          next.delete(commentId)
        }
        return next
      })
    },
    [setCollapsedComments]
  )

  /**
   * Load the node. A `refresh` keeps what is on screen (and how far it has been
   * revealed or collapsed) until the new data arrives; a fresh load starts from a spinner.
   */
  const loadData = useCallback(
    async (refresh = false) => {
      const loadId = ++loadIdRef.current
      if (!nodeId) {
        setError('No node ID provided')
        setLoading(false)
        return
      }

      if (!refresh) {
        setNode(null)
        setComments([])
        setLoading(true)
      }
      setError(null)
      try {
        const response = await fetchNodeData(nodeId)
        if (loadId !== loadIdRef.current) return
        setNode(response.node)
        setComments(response.children)
        setCurrentNode(response.node)
        setAnticsrf(response.anticsrf)
        recordVisit(nodeId, response.node.name)
        setStarred(isStarred(nodeId))
      } catch (err) {
        if (loadId !== loadIdRef.current) return
        console.error('Failed to load node:', err)
        setError(err instanceof Error ? err.message : 'Failed to load node')
      } finally {
        if (loadId === loadIdRef.current) setLoading(false)
      }
    },
    [nodeId, setCurrentNode, setAnticsrf]
  )

  useEffect(() => {
    loadData()
  }, [loadData])

  // A user's node is their profile, and its direct children are their wall
  const isUser = node?.isUser ?? false

  // The topic starts hidden for some templates and by setting, until the reader toggles it.
  // A profile is what one comes to a user for, so it starts open.
  const templateId = node?.templateId
  const contentCollapsed =
    topicCollapsed ?? (!isUser && (templateId === '21' || (hideTopic && templateId !== '4')))

  // A wall shows only the posts themselves, not the replies to them, and all of them at
  // once: the form comes after the last one, so there is no end of the page to load from.
  const wallPosts = useMemo(
    () => (node?.isUser ? comments.filter((c) => c.parentId === node.id) : NO_COMMENTS),
    [comments, node]
  )

  const thread = useMemo(
    () =>
      layoutThread(
        isUser ? NO_COMMENTS : comments,
        collapsedComments,
        progressiveComments ? visibleBatches : null
      ),
    [comments, isUser, collapsedComments, progressiveComments, visibleBatches]
  )

  const showNextBatch = useCallback(
    () => setVisibleBatches((prev) => prev + 1),
    [setVisibleBatches]
  )

  useProgressiveReveal({
    enabled: progressiveComments && autoLoadCommentsOnScroll && thread.remainingBatches > 0,
    revealed: visibleBatches,
    onReveal: showNextBatch,
  })

  // Clear current node when leaving
  useEffect(() => {
    return () => {
      setCurrentNode(null)
    }
  }, [setCurrentNode])

  const scrollToComments = () => {
    const commentsEl = document.querySelector('.node-comments')
    if (commentsEl) scrollToElement(commentsEl)
  }

  const reloadAfterReply = useCallback(() => loadData(true), [loadData])

  if (loading) {
    return (
      <div>
        <div className="sp-circle" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="error-container">
        <p className="error-message">{error}</p>
        <button className="btn btn-retry" onClick={() => loadData()}>
          Retry
        </button>
      </div>
    )
  }

  if (!node) {
    return (
      <div className="error-container">
        <p className="error-message">Node not found</p>
      </div>
    )
  }

  const isList = !isUser && isListTemplate(node.templateId)
  const readOnly = <p className="node-readonly">prava nie sa</p>

  return (
    <div className="node-view">
      <NodeHeader
        key={`header-${node.id}`}
        node={node}
        contentCollapsed={contentCollapsed}
        onToggleContentCollapsed={() => setTopicCollapsed(!contentCollapsed)}
        starred={starred}
        onToggleStar={() => setStarred(toggleStar(node.id, node.name))}
        onScrollToComments={scrollToComments}
      />

      {isUser ? (
        <>
          <div className="node-comments user-wall">
            {wallPosts.map((post) => (
              <WallPost key={post.id} post={post} />
            ))}
          </div>
          {node.canWrite ? (
            <ReplyForm
              key={`reply-${node.id}`}
              nodeId={node.id}
              anticsrf={anticsrf}
              onSubmitted={reloadAfterReply}
              submitLabel="Add Friend"
              submit={addFriend}
            />
          ) : (
            readOnly
          )}
        </>
      ) : (
        <>
          {!isList && !node.canWrite && readOnly}

          {!isList && node.canWrite && (
            <ReplyForm
              key={`reply-${node.id}`}
              nodeId={node.id}
              anticsrf={anticsrf}
              onSubmitted={reloadAfterReply}
            />
          )}

          <div className="node-comments">
            {isList
              ? comments.length > 0 && <ChildList items={comments} />
              : thread.rows.map(({ comment, level, prevId, nextId, hiddenCount }) => (
                  <div key={comment.id}>
                    <Comment
                      comment={comment}
                      level={level}
                      collapsed={collapsedComments.get(comment.id)}
                      onToggleCollapse={toggleCommentCollapsed}
                      prevId={prevId}
                      nextId={nextId}
                    />
                    {hiddenCount > 0 && (
                      <div
                        className="hidden-subtree-indicator"
                        style={{ marginLeft: `${getCommentIndent(level + 1)}px` }}
                      >
                        {hiddenCount} {hiddenCount === 1 ? 'child' : 'children'} hidden
                      </div>
                    )}
                  </div>
                ))}
            {!isList && thread.remainingBatches > 0 && (
              <button className="btn btn-show-more" onClick={showNextBatch}>
                display next {thread.nextBatchSize} ({thread.remainingBatches} remaining)
              </button>
            )}
          </div>
        </>
      )}
    </div>
  )
}
