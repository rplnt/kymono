import { useState, useEffect, useCallback, useMemo } from 'react'
import { useParams } from 'react-router-dom'
import type { NodeComment, Page } from '@/types'
import { useCurrentNode, useConfigValue, useUser } from '@/contexts'
import {
  fetchNodeData,
  fetchMoreChildren,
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
import { useLoad } from '@/utils/useLoad'
import { dropLaterPages, usePagedList } from '@/utils/paging'
import type { LaterPages } from '@/utils/paging'
import { useNodeFilter } from '@/utils/useNodeFilter'
import { nodeAuthors } from '@/utils/userSuggestions'
import type { CollapseState } from '@/utils/thread'
import { CONFIG_PATHS } from '@/config'
import { ChildList } from '@/components/ChildList'
import { Comment } from '@/components/Comment'
import { FilterResults } from '@/components/FilterResults'
import { getCommentIndent } from '@/components/commentIndent'
import { LoadError } from '@/components/LoadError'
import { LoadNextPage } from '@/components/LoadNextPage'
import { NodeFilterModal } from '@/components/NodeFilterModal'
import { NodeHeader } from '@/components/NodeHeader'
import { ReplyForm } from '@/components/ReplyForm'
import { WallPost } from '@/components/WallPost'

const NOTHING_COLLAPSED = new Map<string, CollapseState>()
const NO_COMMENTS: NodeComment[] = []

// Templates whose children are listed by name instead of shown as a thread
const isListTemplate = (templateId: string) => templateId === '2' || templateId === '14'

/** The first page of a node's children, as it was when the node was opened or last reloaded */
interface FirstChildren extends Page<NodeComment> {
  lastVisit?: Date
}

const scrollToComments = () => {
  const commentsEl = document.querySelector('.node-comments')
  if (commentsEl) scrollToElement(commentsEl)
}

export function Node() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { setCurrentNode, anticsrf, setAnticsrf } = useCurrentNode()
  // What was revealed and collapsed belongs to the history entry: coming back to the
  // node finds the page as long as it was, so the scroll position still fits.
  const [laterChildren, setLaterChildren] = useHistoryState<LaterPages<NodeComment> | null>(
    'node.later',
    null,
    dropLaterPages
  )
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
  const fetchNode = useCallback(() => fetchNodeData(nodeId ?? ''), [nodeId])
  // A quiet reload keeps what is on screen (and how far it has been revealed or collapsed)
  // until the new data arrives
  const {
    data: loaded,
    loading,
    error,
    reload,
  } = useLoad(fetchNode, {
    failure: 'Failed to load node',
    onLoaded: ({ node, anticsrf }) => {
      setCurrentNode(node)
      setAnticsrf(anticsrf)
      if (!nodeId) return
      recordVisit(nodeId, node.name)
      setStarred(isStarred(nodeId))
    },
    // Reloading the node is a visit too: what was new on opening it still is on further pages
    merge: (shown, next) => ({ ...next, lastVisit: shown.lastVisit }),
  })
  const node = loaded?.node ?? null
  const firstChildren = useMemo<FirstChildren | null>(
    () => loaded && { ...loaded.children, lastVisit: loaded.lastVisit },
    [loaded]
  )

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

  const childPages = usePagedList({
    listKey: nodeId ?? '',
    first: firstChildren,
    later: laterChildren,
    setLater: setLaterChildren,
    fetchPage: (offset, listed) =>
      fetchMoreChildren(nodeId ?? '', offset, listed, firstChildren?.lastVisit),
  })
  const comments = childPages.items

  // The filter is looked up once the node it belongs to is the one on screen
  const nodeFilter = useNodeFilter({
    nodeId: node?.id === nodeId ? node?.id : undefined,
    anticsrf,
    progressive: progressiveComments,
    showMatches: scrollToComments,
  })
  const filter = nodeFilter.query

  // A user's node is their profile, and its direct children are their wall
  const isUser = node?.isUser ?? false

  // The topic starts hidden for some templates and by setting, until the reader toggles it.
  // A profile is what one comes to a user for, so it starts open.
  const templateId = node?.templateId
  const contentCollapsed =
    topicCollapsed ?? (!isUser && (templateId === '21' || (hideTopic && templateId !== '4')))

  // A wall shows only the posts themselves, not the replies to them, and all that are loaded
  // at once: the form comes after the last one, so there is no end of the page to load from.
  const wallPosts = useMemo(
    () => (node?.isUser ? comments.filter((c) => c.parentId === node.id) : NO_COMMENTS),
    [comments, node]
  )

  // What the reader left on the wall comes first, set apart from what others left there
  const { userId } = useUser()
  const [ownPosts, otherPosts] = useMemo(
    () => [
      wallPosts.filter((post) => post.creatorId === userId),
      wallPosts.filter((post) => post.creatorId !== userId),
    ],
    [wallPosts, userId]
  )

  // Who is offered first where a user is typed as @@name: in a reply, in the filter
  const authors = useMemo(() => nodeAuthors(node, comments), [node, comments])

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

  // A page is asked for by its button only, never by scrolling: each counts as a visit. The
  // first of what it brings is shown right away, as the end of what is revealed was reached.
  const { load: loadChildPage } = childPages
  const loadNextComments = useCallback(() => {
    showNextBatch()
    loadChildPage()
  }, [showNextBatch, loadChildPage])

  const moreToReveal = filter ? nodeFilter.moreToShow : thread.remainingBatches > 0
  useProgressiveReveal({
    enabled: progressiveComments && autoLoadCommentsOnScroll && moreToReveal,
    revealed: filter ? nodeFilter.batches : visibleBatches,
    onReveal: filter ? nodeFilter.showMore : showNextBatch,
  })

  // Clear current node when leaving
  useEffect(() => {
    return () => {
      setCurrentNode(null)
    }
  }, [setCurrentNode])

  const { rerun: rerunFilter } = nodeFilter
  const reloadAfterReply = useCallback(async () => {
    await reload({ quiet: true })
    // The reply may be a match
    rerunFilter()
  }, [reload, rerunFilter])

  if (loading) {
    return (
      <div>
        <div className="sp-circle" />
      </div>
    )
  }

  if (error) {
    return <LoadError message={error} onRetry={() => reload()} />
  }

  if (!node) {
    return (
      <div className="error-container">
        <p className="error-message">Node not found</p>
      </div>
    )
  }

  const isList = !isUser && isListTemplate(node.templateId)
  // Only a thread is filtered: a list has its own filter by name, a wall is short
  const canFilter = !isUser && !isList
  const nextChildren = (
    <LoadNextPage
      nextOffset={childPages.nextOffset}
      loading={childPages.loading}
      failed={childPages.failed}
      onLoad={loadNextComments}
    />
  )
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
        onOpenFilter={canFilter ? nodeFilter.edit : undefined}
        filtered={canFilter && filter !== null}
      />

      {isUser ? (
        <>
          <div className="node-comments user-wall">
            {/* Nothing else stands between the profile and what others wrote under it */}
            <hr className="user-wall-divider" />
            {ownPosts.map((post) => (
              <WallPost key={post.id} post={post} />
            ))}
            {ownPosts.length > 0 && otherPosts.length > 0 && (
              <hr className="user-wall-own-divider" aria-label="Left by others" />
            )}
            {otherPosts.map((post) => (
              <WallPost key={post.id} post={post} />
            ))}
            {nextChildren}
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
              taggable={authors}
            />
          )}

          <div className="node-comments">
            {isList ? (
              comments.length > 0 && <ChildList items={comments} />
            ) : filter ? (
              <FilterResults
                filter={filter}
                outcome={nodeFilter.outcome}
                nodeDepth={node.depth}
                narrow={nodeFilter.narrow}
                narrowed={nodeFilter.narrowed}
                onNarrow={nodeFilter.narrowDown}
                order={nodeFilter.order}
                onChangeOrder={nodeFilter.changeOrder}
                shown={nodeFilter.shown}
                batchSize={nodeFilter.batchSize}
                onShowMore={nodeFilter.showMore}
                hasMore={nodeFilter.nextOffset !== null}
                nextPage={
                  <LoadNextPage
                    nextOffset={nodeFilter.nextOffset}
                    loading={nodeFilter.loadingNext}
                    failed={nodeFilter.nextFailed}
                    onLoad={nodeFilter.loadNext}
                  />
                }
                collapsed={collapsedComments}
                onToggleCollapse={toggleCommentCollapsed}
                onEdit={nodeFilter.edit}
                onClear={nodeFilter.clear}
                onRetry={nodeFilter.retry}
              />
            ) : (
              thread.rows.map(({ comment, level, prevId, nextId, hiddenCount }) => (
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
              ))
            )}
            {!isList && !filter && thread.remainingBatches > 0 && (
              <button className="btn btn-show-more" onClick={showNextBatch}>
                display next {thread.nextBatchSize} ({thread.remainingBatches} remaining)
              </button>
            )}
            {!filter && thread.remainingBatches === 0 && nextChildren}
          </div>
        </>
      )}

      {canFilter && nodeFilter.editing && (
        <NodeFilterModal
          nodeName={node.name}
          initial={nodeFilter.input}
          authors={authors}
          onSubmit={nodeFilter.apply}
          onClose={nodeFilter.stopEditing}
        />
      )}
    </div>
  )
}
