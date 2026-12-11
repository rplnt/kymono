import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { KItem, NodeData, NodeKPage, NodeKType } from '@/types'
import { CONFIG_PATHS } from '@/config'
import { useConfigValue, useCurrentNode } from '@/contexts'
import { fetchNodeK } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { KItemCard } from '@/components/KItemCard'
import { NodeLink } from '@/components/NodeLink'

const TABS: { id: NodeKType; label: string }[] = [
  { id: 'k', label: 'K' },
  { id: 'my_k', label: 'my K' },
  { id: 'given_k', label: 'given K' },
]

/**
 * Where the page after this one starts, or null when there is none: a page shorter than the
 * listing amount is the last, and so is one that brought nothing new.
 */
const nextOffsetAfter = (requested: number, page: NodeKPage, added: number): number | null =>
  page.listingAmount > 0 && page.items.length >= page.listingAmount && added > 0
    ? requested + page.items.length
    : null

/** The K in a node's subtree, a page at a time, as the site's K, my_K and given_K show it. */
export function NodeK() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { setCurrentNode } = useCurrentNode()
  const [showToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [autoLoadOnScroll] = useConfigValue<boolean>(CONFIG_PATHS.K_AUTO_LOAD_SCROLL)
  const [tab, setTab] = useHistoryState<NodeKType>('nodeK.tab', 'k')
  const [node, setNode] = useState<NodeData | null>(null)
  const [items, setItems] = useState<KItem[]>([])
  const [anticsrf, setAnticsrf] = useState<string | undefined>()
  const [nextOffset, setNextOffset] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [loadingMore, setLoadingMore] = useState(false)
  const [moreFailed, setMoreFailed] = useState(false)
  // Bumped per first page: cards are keyed by it, so reloaded data starts from clean cards
  const [generation, setGeneration] = useState(0)
  // Identifies the latest first page, so that answers for an earlier tab or node are ignored
  const loadIdRef = useRef(0)
  const loadingMoreRef = useRef(false)

  useTitle(node ? `K: ${node.name}` : 'K')

  const loadFirst = useCallback(
    async (quiet = false) => {
      const loadId = ++loadIdRef.current
      if (!nodeId) return
      if (!quiet) {
        setNode((current) => (current?.id === nodeId ? current : null))
        setItems([])
        setLoading(true)
      }
      setError(null)
      setMoreFailed(false)
      loadingMoreRef.current = false
      setLoadingMore(false)
      try {
        const page = await fetchNodeK(nodeId, tab)
        if (loadId !== loadIdRef.current) return
        setNode(page.node)
        // The side panel shows the node whose K this is
        setCurrentNode(page.node)
        setItems(page.items)
        setAnticsrf(page.anticsrf)
        setNextOffset(nextOffsetAfter(0, page, page.items.length))
        setGeneration((g) => g + 1)
      } catch (err) {
        if (loadId !== loadIdRef.current) return
        console.error('Failed to load node K:', err)
        setError(err instanceof Error ? err.message : 'Failed to load K')
      } finally {
        if (loadId === loadIdRef.current) setLoading(false)
      }
    },
    [nodeId, tab, setCurrentNode]
  )

  const loadMore = useCallback(async () => {
    if (!nodeId || nextOffset === null || loadingMoreRef.current) return
    const loadId = loadIdRef.current
    loadingMoreRef.current = true
    setLoadingMore(true)
    setMoreFailed(false)
    try {
      const page = await fetchNodeK(nodeId, tab, nextOffset)
      if (loadId !== loadIdRef.current) return
      // K given meanwhile moves nodes between pages: one already listed is not listed again
      const seen = new Set(items.map((item) => item.id))
      const fresh = page.items.filter((item) => !seen.has(item.id))
      setItems([...items, ...fresh])
      if (page.anticsrf) setAnticsrf(page.anticsrf)
      setNextOffset(nextOffsetAfter(nextOffset, page, fresh.length))
    } catch (err) {
      if (loadId !== loadIdRef.current) return
      console.error('Failed to load more node K:', err)
      setMoreFailed(true)
    } finally {
      if (loadId === loadIdRef.current) {
        loadingMoreRef.current = false
        setLoadingMore(false)
      }
    }
  }, [nodeId, tab, nextOffset, items])

  useEffect(() => {
    loadFirst()
  }, [loadFirst])

  useEffect(() => () => setCurrentNode(null), [setCurrentNode])

  usePullToRefresh(() => loadFirst(true))

  useProgressiveReveal({
    enabled:
      autoLoadOnScroll && !loading && !error && !loadingMore && !moreFailed && nextOffset !== null,
    revealed: items.length,
    onReveal: loadMore,
  })

  const tabBar = (
    <div className="k-tabs" role="group" aria-label="Which K">
      {TABS.map(({ id, label }) => (
        <button
          key={id}
          className={`k-tab${tab === id ? ' k-tab-active' : ''}`}
          aria-pressed={tab === id}
          onClick={() => setTab(id)}
        >
          {label}
        </button>
      ))}
    </div>
  )

  const header = node && (
    <h1 className="k-node-title">
      <NodeLink id={node.id} className="node-link">
        {node.name || `node ${node.id}`}
      </NodeLink>
    </h1>
  )

  if (loading) {
    return (
      <div className="k-view">
        {header}
        {tabBar}
        <div className="sp-circle" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="error-container">
        {header}
        {tabBar}
        <p className="error-message">{error}</p>
        <button className="btn btn-retry" onClick={() => loadFirst()}>
          Retry
        </button>
      </div>
    )
  }

  return (
    <div className="k-view">
      {header}
      {tabBar}
      {items.length === 0 ? (
        <div className="empty-state">
          <div className="empty-state-icon">&#9733;</div>
          <p className="empty-state-text">No karma items</p>
        </div>
      ) : (
        items.map((item) => (
          <KItemCard
            key={`${generation}-${item.id}`}
            item={item}
            anticsrf={anticsrf}
            fullTimestamps={fullTimestamps}
            showToolbar={showToolbar}
          />
        ))
      )}
      {loadingMore ? (
        <div className="sp-circle" />
      ) : moreFailed ? (
        <button className="btn btn-retry" onClick={loadMore}>
          Retry
        </button>
      ) : (
        nextOffset !== null && (
          <button className="btn btn-show-more" onClick={loadMore}>
            display next
          </button>
        )
      )}
    </div>
  )
}
