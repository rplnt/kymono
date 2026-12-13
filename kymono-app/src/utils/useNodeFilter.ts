import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { NodeComment, Page } from '@/types'
import { fetchFilteredChildren } from './api'
import { useHistoryState } from './useHistoryState'
import { dropLaterPages, usePagedList } from './paging'
import type { LaterPages } from './paging'
import {
  indexForNarrowing,
  narrowMatches,
  nextMatchOrder,
  sortMatches,
  toFilterQuery,
} from './nodeFilter'
import type { FilterOutcome, FilterQuery, MatchOrder } from './nodeFilter'

// How many matches of a filter are shown at a time, where comments are shown progressively
const MATCHES_PER_BATCH = 30

/** The first page of what a filter found, or why it found nothing */
interface FilterAnswer {
  filterId: string
  page?: Page<NodeComment>
  error?: string
}

interface NodeFilterOptions {
  /** The node on screen; the filter is looked up once there is one */
  nodeId: string | undefined
  anticsrf: string | undefined
  /** The matches are revealed a batch at a time, as the comments are */
  progressive: boolean
  /** Brings the place of the matches into view; the same function between renders */
  showMatches: () => void
}

export interface NodeFilter {
  /** What the comments are filtered by, as it was typed */
  input: string
  /** What that asks of the server; null when the comments are not filtered */
  query: FilterQuery | null
  /** Null while the matches are being looked for */
  outcome: FilterOutcome | null
  /** What was typed to narrow the matches down, and the matches that have it, in `order` */
  narrow: string
  narrowed: NodeComment[]
  order: MatchOrder
  /** How many of those are shown for now, and how many a step adds */
  shown: number
  batchSize: number
  /** How many steps were taken, the first included */
  batches: number
  /** Not all the loaded matches are shown yet */
  moreToShow: boolean
  /** The next page of matches, as LoadNextPage takes it */
  nextOffset: number | null
  loadingNext: boolean
  nextFailed: boolean
  loadNext: () => void
  showMore: () => void
  /** The filter is being typed, for the node on screen */
  editing: boolean
  edit: () => void
  stopEditing: () => void
  apply: (input: string) => void
  clear: () => void
  narrowDown: (typed: string) => void
  changeOrder: () => void
  retry: () => void
  /** Asks for the matches again: there may be another one now. The same function between renders */
  rerun: () => void
}

/**
 * The filter of a node's comments: what it is, the matches the server finds for it a page at
 * a time, and how the loaded ones are ordered, narrowed down and revealed. All but the
 * answers belongs to the history entry: opening a match and coming back finds the matches
 * again, as they were left.
 */
export function useNodeFilter({
  nodeId,
  anticsrf,
  progressive,
  showMatches,
}: NodeFilterOptions): NodeFilter {
  const [input, setInput] = useHistoryState('node.filter', '')
  // The node whose filter is being typed
  const [editingFor, setEditingFor] = useState<string | null>(null)
  // Counts the times the matches were asked for again (a retry, a reply, the same filter resent)
  const [run, setRun] = useState(0)
  const [filterAnswer, setFilterAnswer] = useState<FilterAnswer | null>(null)
  const [laterMatches, setLaterMatches] = useHistoryState<LaterPages<NodeComment> | null>(
    'node.laterMatches',
    null,
    dropLaterPages
  )
  // What was typed to narrow the matches down, without asking the server again
  const [narrow, setNarrow] = useHistoryState('node.narrow', '')
  const [batches, setBatches] = useHistoryState('node.matchBatches', 1)
  // The order the matches are shown in, also made here
  const [order, setOrder] = useHistoryState<MatchOrder>('node.matchOrder', 'thread')
  const showWhenFoundRef = useRef(false)

  const query = useMemo(() => toFilterQuery(input), [input])
  const filterId = query && nodeId ? `${nodeId}\n${query.kind}\n${query.value}` : null

  useEffect(() => {
    if (!query || !nodeId || !filterId) return
    let stale = false
    fetchFilteredChildren(nodeId, query, anticsrf).then(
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
  }, [query, nodeId, filterId, anticsrf, run])

  // An answer to another filter is not this one's: until its own arrives, it is loading
  const answer = filterId !== null && filterAnswer?.filterId === filterId ? filterAnswer : null
  const matchPages = usePagedList({
    listKey: filterId ?? '',
    first: answer?.page ?? null,
    later: laterMatches,
    setLater: setLaterMatches,
    fetchPage: (offset) =>
      query && nodeId
        ? fetchFilteredChildren(nodeId, query, anticsrf, offset)
        : Promise.reject(new Error('No filter to load more of')),
  })
  const matches = matchPages.items
  const outcome = useMemo<FilterOutcome | null>(
    () => answer && (answer.page ? { matches } : { error: answer.error }),
    [answer, matches]
  )

  // The matches come a page at a time, as the thread does, and are revealed like it
  const ordered = useMemo(() => sortMatches(matches, order), [matches, order])
  const narrowIndex = useMemo(() => indexForNarrowing(ordered), [ordered])
  const narrowed = useMemo(() => narrowMatches(narrowIndex, narrow), [narrowIndex, narrow])
  const shown = progressive
    ? Math.min(batches * MATCHES_PER_BATCH, narrowed.length)
    : narrowed.length
  const showMore = useCallback(() => setBatches((prev) => prev + 1), [setBatches])

  // The first of what a page brings is shown right away, as the end of what is revealed was reached
  const { load: loadPage } = matchPages
  const loadNext = useCallback(() => {
    showMore()
    loadPage()
  }, [showMore, loadPage])

  // The comments are below the topic and the reply form, out of sight of where the filter
  // was asked for: once when it is sent, and again when the matches have taken their place.
  useEffect(() => {
    if (outcome && showWhenFoundRef.current) {
      showWhenFoundRef.current = false
      showMatches()
    }
  }, [outcome, showMatches])

  const rerun = useCallback(() => setRun((count) => count + 1), [])

  const apply = (typed: string) => {
    setInput(typed)
    matchPages.clear()
    setNarrow('')
    setOrder('thread')
    setBatches(1)
    rerun()
    setEditingFor(null)
    showWhenFoundRef.current = true
    showMatches()
  }

  const clear = () => {
    setInput('')
    matchPages.clear()
    setNarrow('')
    setOrder('thread')
  }

  const narrowDown = (typed: string) => {
    setNarrow(typed)
    setBatches(1)
  }

  const changeOrder = () => {
    setOrder(nextMatchOrder)
    setBatches(1)
  }

  const retry = () => {
    setFilterAnswer(null)
    rerun()
  }

  return {
    input,
    query,
    outcome,
    narrow,
    narrowed,
    order,
    shown,
    batchSize: MATCHES_PER_BATCH,
    batches,
    moreToShow: shown < narrowed.length,
    nextOffset: matchPages.nextOffset,
    loadingNext: matchPages.loading,
    nextFailed: matchPages.failed,
    loadNext,
    showMore,
    editing: nodeId !== undefined && editingFor === nodeId,
    edit: () => setEditingFor(nodeId ?? null),
    stopEditing: () => setEditingFor(null),
    apply,
    clear,
    narrowDown,
    changeOrder,
    retry,
    rerun,
  }
}
