import { useState, useEffect, useCallback, useMemo, useRef } from 'react'
import { useParams } from 'react-router-dom'
import type { NodeData, NodeComment, Page } from '@/types'
import { useCurrentNode, useConfigValue, useUser } from '@/contexts'
import {
  fetchNodeData,
  fetchMoreChildren,
  fetchFilteredChildren,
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
import { dropLaterPages, usePagedList } from '@/utils/paging'
import type { LaterPages } from '@/utils/paging'
import {
  indexForNarrowing,
  narrowMatches,
  nextMatchOrder,
  sortMatches,
  toFilterQuery,
} from '@/utils/nodeFilter'
import type { MatchOrder } from '@/utils/nodeFilter'
import { nodeAuthors } from '@/utils/userSuggestions'
import type { CollapseState } from '@/utils/thread'
import { CONFIG_PATHS } from '@/config'
import { ChildList } from '@/components/ChildList'
import { Comment } from '@/components/Comment'
import { FilterResults } from '@/components/FilterResults'
import type { FilterOutcome } from '@/components/FilterResults'
import { getCommentIndent } from '@/components/commentIndent'
import { LoadNextPage } from '@/components/LoadNextPage'
import { NodeFilterModal } from '@/components/NodeFilterModal'
import { NodeHeader } from '@/components/NodeHeader'
import { ReplyForm } from '@/components/ReplyForm'
import { WallPost } from '@/components/WallPost'

const NOTHING_COLLAPSED = new Map<string, CollapseState>()
// How many matches of a filter are shown at a time, where comments are shown progressively
const MATCHES_PER_BATCH = 30
const NO_COMMENTS: NodeComment[] = []

// Templates whose children are listed by name instead of shown as a thread
const isListTemplate = (templateId: string) => templateId === '2' || templateId === '14'

/** The first page of a node's children, as it was when the node was opened or last reloaded */
interface FirstChildren extends Page<NodeComment> {
  lastVisit?: Date
}

/** The first page of what a filter found, or why it found nothing */
interface FilterAnswer {
  filterId: string
  page?: Page<NodeComment>
  error?: string
}

export function Node() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { setCurrentNode, anticsrf, setAnticsrf } = useCurrentNode()
  const [node, setNode] = useState<NodeData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [firstChildren, setFirstChildren] = useState<FirstChildren | null>(null)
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
  // What the comments are filtered by, as it was typed. It belongs to the history entry
  // too: opening a match and coming back finds the matches again.
  const [filterInput, setFilterInput] = useHistoryState('node.filter', '')
  // The node whose filter modal is open
  const [filterOpenFor, setFilterOpenFor] = useState<string | null>(null)
  // Counts the times the matches were asked for again (a retry, a reply, the same filter resent)
  const [filterRun, setFilterRun] = useState(0)
  const [filterAnswer, setFilterAnswer] = useState<FilterAnswer | null>(null)
  const [laterMatches, setLaterMatches] = useHistoryState<LaterPages<NodeComment> | null>(
    'node.laterMatches',
    null,
    dropLaterPages
  )
  // What was typed to narrow the matches down, without asking the server again
  const [narrow, setNarrow] = useHistoryState('node.narrow', '')
  const [matchBatches, setMatchBatches] = useHistoryState('node.matchBatches', 1)
  // The order the matches are shown in, also made here
  const [matchOrder, setMatchOrder] = useHistoryState<MatchOrder>('node.matchOrder', 'thread')
  const scrollToMatchesRef = useRef(false)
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
        setFirstChildren(null)
        setLoading(true)
      }
      setError(null)
      try {
        const response = await fetchNodeData(nodeId)
        if (loadId !== loadIdRef.current) return
        setNode(response.node)
        // Reloading the node is a visit too: what was new on opening it still is on further pages
        setFirstChildren((prev) => ({
          ...response.children,
          lastVisit: refresh && prev ? prev.lastVisit : response.lastVisit,
        }))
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
  const filter = useMemo(() => toFilterQuery(filterInput), [filterInput])
  const loadedId = node?.id === nodeId ? node?.id : undefined
  const filterId = filter && loadedId ? `${loadedId}\n${filter.kind}\n${filter.value}` : null

  useEffect(() => {
    if (!filter || !loadedId || !filterId) return
    let stale = false
    fetchFilteredChildren(loadedId, filter, anticsrf).then(
      (page) => {
        if (!stale) setFilterAnswer({ filterId, page })
      },
      (err) => {
        if (stale) return
        console.error('Failed to filter node:', err)
        setFilterAnswer({
          filterId,
          error: err instanceof Error ? err.message : 'Failed to filter node',
        })
      }
    )
    return () => {
      stale = true
    }
  }, [filter, loadedId, filterId, anticsrf, filterRun])

  // An answer to another filter is not this one's: until its own arrives, it is loading
  const answer = filterId !== null && filterAnswer?.filterId === filterId ? filterAnswer : null
  const matchPages = usePagedList({
    listKey: filterId ?? '',
    first: answer?.page ?? null,
    later: laterMatches,
    setLater: setLaterMatches,
    fetchPage: (offset) =>
      filter && loadedId
        ? fetchFilteredChildren(loadedId, filter, anticsrf, offset)
        : Promise.reject(new Error('No filter to load more of')),
  })
  const matches = matchPages.items
  const filterOutcome = useMemo<FilterOutcome | null>(
    () => answer && (answer.page ? { matches } : { error: answer.error }),
    [answer, matches]
  )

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

  // The matches of a filter come a page at a time, as the thread does, and are revealed like it
  const ordered = useMemo(() => sortMatches(matches, matchOrder), [matches, matchOrder])
  const narrowIndex = useMemo(() => indexForNarrowing(ordered), [ordered])
  const narrowed = useMemo(() => narrowMatches(narrowIndex, narrow), [narrowIndex, narrow])
  const matchCount = narrowed.length
  const matchesShown = progressiveComments
    ? Math.min(matchBatches * MATCHES_PER_BATCH, matchCount)
    : matchCount
  const showMoreMatches = useCallback(() => setMatchBatches((prev) => prev + 1), [setMatchBatches])

  // A page is asked for by its button only, never by scrolling: each counts as a visit. The
  // first of what it brings is shown right away, as the end of what is revealed was reached.
  const { load: loadChildPage } = childPages
  const loadNextComments = useCallback(() => {
    showNextBatch()
    loadChildPage()
  }, [showNextBatch, loadChildPage])
  const { load: loadMatchPage } = matchPages
  const loadNextMatches = useCallback(() => {
    showMoreMatches()
    loadMatchPage()
  }, [showMoreMatches, loadMatchPage])

  const moreToReveal = filter ? matchesShown < matchCount : thread.remainingBatches > 0
  useProgressiveReveal({
    enabled: progressiveComments && autoLoadCommentsOnScroll && moreToReveal,
    revealed: filter ? matchBatches : visibleBatches,
    onReveal: filter ? showMoreMatches : showNextBatch,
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

  // The comments are below the topic and the reply form, out of sight of where the filter
  // was asked for: once when it is sent, and again when the matches have taken their place.
  useEffect(() => {
    if (filterOutcome && scrollToMatchesRef.current) {
      scrollToMatchesRef.current = false
      scrollToComments()
    }
  }, [filterOutcome])

  const applyFilter = (input: string) => {
    setFilterInput(input)
    matchPages.clear()
    setNarrow('')
    setMatchOrder('thread')
    setMatchBatches(1)
    setFilterRun((run) => run + 1)
    setFilterOpenFor(null)
    scrollToMatchesRef.current = true
    scrollToComments()
  }

  const clearFilter = () => {
    setFilterInput('')
    matchPages.clear()
    setNarrow('')
    setMatchOrder('thread')
  }

  const narrowDown = (typed: string) => {
    setNarrow(typed)
    setMatchBatches(1)
  }

  const changeMatchOrder = () => {
    setMatchOrder(nextMatchOrder)
    setMatchBatches(1)
  }

  const retryFilter = () => {
    setFilterAnswer(null)
    setFilterRun((run) => run + 1)
  }

  const reloadAfterReply = useCallback(async () => {
    await loadData(true)
    // The reply may be a match
    setFilterRun((run) => run + 1)
  }, [loadData])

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
        <button className="btn-outline" onClick={() => loadData()}>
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
  // Only a thread is filtered: a list has its own filter by name, a wall is short
  const canFilter = !isUser && !isList
  const openFilter = () => setFilterOpenFor(node.id)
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
        onOpenFilter={canFilter ? openFilter : undefined}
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
                outcome={filterOutcome}
                nodeDepth={node.depth}
                narrow={narrow}
                narrowed={narrowed}
                onNarrow={narrowDown}
                order={matchOrder}
                onChangeOrder={changeMatchOrder}
                shown={matchesShown}
                batchSize={MATCHES_PER_BATCH}
                onShowMore={showMoreMatches}
                hasMore={matchPages.nextOffset !== null}
                nextPage={
                  <LoadNextPage
                    nextOffset={matchPages.nextOffset}
                    loading={matchPages.loading}
                    failed={matchPages.failed}
                    onLoad={loadNextMatches}
                  />
                }
                collapsed={collapsedComments}
                onToggleCollapse={toggleCommentCollapsed}
                onEdit={openFilter}
                onClear={clearFilter}
                onRetry={retryFilter}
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

      {canFilter && filterOpenFor === node.id && (
        <NodeFilterModal
          nodeName={node.name}
          initial={filterInput}
          authors={authors}
          onSubmit={applyFilter}
          onClose={() => setFilterOpenFor(null)}
        />
      )}
    </div>
  )
}
