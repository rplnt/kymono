import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { KItem, NodeData, NodeKType } from '@/types'
import { CONFIG_PATHS } from '@/config'
import { useConfigValue, useCurrentNode } from '@/contexts'
import { fetchNodeK } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { useLoad } from '@/utils/useLoad'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { useProgressiveReveal } from '@/utils/useProgressiveReveal'
import { dropLaterPages, usePagedList } from '@/utils/paging'
import type { LaterPages } from '@/utils/paging'
import { KItemCard } from '@/components/KItemCard'
import { LoadError } from '@/components/LoadError'
import { LoadNextPage } from '@/components/LoadNextPage'
import { NodeTitle } from '@/components/NodeTitle'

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
  // Kept while another tab of the same node loads, so that its name stays above the tabs
  const [loadedNode, setLoadedNode] = useState<NodeData | null>(null)
  const node = loadedNode?.id === nodeId ? loadedNode : null
  // Pages after the first belong to the history entry: coming back finds the list as long as it was
  const [later, setLater] = useHistoryState<LaterPages<KItem> | null>(
    'nodeK.later',
    null,
    dropLaterPages
  )
  const fetchFirst = useCallback(() => fetchNodeK(nodeId ?? '', tab), [nodeId, tab])
  // Cards are keyed by `generation`, so reloaded data starts from clean cards
  const {
    data: firstPage,
    loading,
    error,
    version: generation,
    reload,
  } = useLoad(fetchFirst, {
    failure: 'Failed to load node K',
    onLoaded: (page) => {
      setLoadedNode(page.node)
      // The side panel shows the node whose K this is
      setCurrentNode(page.node)
    },
  })
  const anticsrf = firstPage?.anticsrf

  useTitle(node ? `K: ${node.name}` : 'K')

  const paged = usePagedList({
    listKey: `${nodeId} ${tab}`,
    first: firstPage,
    later,
    setLater,
    fetchPage: (offset) => fetchNodeK(nodeId ?? '', tab, offset),
  })
  const { items, nextOffset } = paged

  useEffect(() => () => setCurrentNode(null), [setCurrentNode])

  usePullToRefresh(() => {
    paged.clear()
    return reload({ quiet: true })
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

  const header = node && <NodeTitle node={node} />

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
      <LoadError message={error} onRetry={() => reload()}>
        {header}
        {tabBar}
      </LoadError>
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
