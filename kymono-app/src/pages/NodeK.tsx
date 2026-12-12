import { useCallback, useEffect, useRef, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { KItem, NodeData, NodeKType, Page } from '@/types'
import { CONFIG_PATHS } from '@/config'
import { useConfigValue, useCurrentNode } from '@/contexts'
import { fetchNodeK } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { dropLaterPages, usePagedList } from '@/utils/paging'
import type { LaterPages } from '@/utils/paging'
import { KItemCard } from '@/components/KItemCard'
import { LoadNextPage } from '@/components/LoadNextPage'
import { NodeLink } from '@/components/NodeLink'

const TABS: { id: NodeKType; label: string }[] = [
  { id: 'k', label: 'K' },
  { id: 'my_k', label: 'my K' },
  { id: 'given_k', label: 'given K' },
]

/** The K in a node's subtree, a page at a time, as the site's K, my_K and given_K show it. */
export function NodeK() {
  const { nodeId } = useParams<{ nodeId: string }>()
  const { setCurrentNode } = useCurrentNode()
  const [showToolbar] = useConfigValue<boolean>(CONFIG_PATHS.COMMENT_TOOLBAR)
  const [fullTimestamps] = useConfigValue<boolean>(CONFIG_PATHS.FULL_TIMESTAMPS)
  const [autoLoadOnScroll] = useConfigValue<boolean>(CONFIG_PATHS.K_AUTO_LOAD_SCROLL)
  const [tab, setTab] = useHistoryState<NodeKType>('nodeK.tab', 'k')
  const [node, setNode] = useState<NodeData | null>(null)
  const [firstPage, setFirstPage] = useState<Page<KItem> | null>(null)
  // Pages after the first belong to the history entry: coming back finds the list as long as it was
  const [later, setLater] = useHistoryState<LaterPages<KItem> | null>(
    'nodeK.later',
    null,
    dropLaterPages
  )
  const [anticsrf, setAnticsrf] = useState<string | undefined>()
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Bumped per first page: cards are keyed by it, so reloaded data starts from clean cards
  const [generation, setGeneration] = useState(0)
  // Identifies the latest first page, so that answers for an earlier tab or node are ignored
  const loadIdRef = useRef(0)

  useTitle(node ? `K: ${node.name}` : 'K')

  const loadFirst = useCallback(
    async (quiet = false) => {
      const loadId = ++loadIdRef.current
      if (!nodeId) return
      if (!quiet) {
        setNode((current) => (current?.id === nodeId ? current : null))
        setFirstPage(null)
        setLoading(true)
      }
      setError(null)
      try {
        const page = await fetchNodeK(nodeId, tab)
        if (loadId !== loadIdRef.current) return
        setNode(page.node)
        // The side panel shows the node whose K this is
        setCurrentNode(page.node)
        setFirstPage(page)
        setAnticsrf(page.anticsrf)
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

  const paged = usePagedList({
    listKey: `${nodeId} ${tab}`,
    first: firstPage,
    later,
    setLater,
    fetchPage: (offset) => fetchNodeK(nodeId ?? '', tab, offset),
  })
  const { items, nextOffset } = paged

  useEffect(() => {
    loadFirst()
  }, [loadFirst])

  useEffect(() => () => setCurrentNode(null), [setCurrentNode])

  usePullToRefresh(() => {
    paged.clear()
    return loadFirst(true)
  })

  useProgressiveReveal({
    enabled:
      autoLoadOnScroll &&
      !loading &&
      !error &&
      !paged.loading &&
      !paged.failed &&
      nextOffset !== null,
    revealed: items.length,
    onReveal: paged.load,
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
        <button className="btn-outline" onClick={() => loadFirst()}>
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
      <LoadNextPage
        nextOffset={nextOffset}
        loading={paged.loading}
        failed={paged.failed}
        onLoad={paged.load}
      />
    </div>
  )
}
