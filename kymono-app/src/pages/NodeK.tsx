import { useCallback, useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import type { NodeData, NodeKPage, NodeKType } from '@/types'
import { useCurrentNode } from '@/contexts'
import { fetchNodeK } from '@/utils'
import { useTitle } from '@/utils/useTitle'
import { useHistoryState } from '@/utils/useHistoryState'
import { KList } from '@/components/KList'
import { NodeTitle } from '@/components/NodeTitle'

const TABS: { id: NodeKType; label: string }[] = [
  { id: 'k', label: 'K' },
  { id: 'my_k', label: 'my K' },
  { id: 'given_k', label: 'given K' },
]

/** The K in a node's subtree, a page at a time, as the site's K, my_K and given_K show it. */
export function NodeK() {
  const { nodeId = '' } = useParams<{ nodeId: string }>()
  const { setCurrentNode } = useCurrentNode()
  const [tab, setTab] = useHistoryState<NodeKType>('nodeK.tab', 'k')
  // Kept while another tab of the same node loads, so that its name stays above the tabs
  const [loadedNode, setLoadedNode] = useState<NodeData | null>(null)
  const node = loadedNode?.id === nodeId ? loadedNode : null

  useTitle(node ? `K: ${node.name}` : 'K')

  const fetchFirst = useCallback(() => fetchNodeK(nodeId, tab), [nodeId, tab])
  const fetchPage = (offset: number) => fetchNodeK(nodeId, tab, offset)
  const showNode = (page: NodeKPage) => {
    setLoadedNode(page.node)
    // The side panel shows the node whose K this is
    setCurrentNode(page.node)
  }

  useEffect(() => () => setCurrentNode(null), [setCurrentNode])

  return (
    <KList
      name="nodeK"
      listKey={`${nodeId} ${tab}`}
      fetchFirst={fetchFirst}
      fetchPage={fetchPage}
      top={
        <>
          {node && <NodeTitle node={node} />}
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
        </>
      }
      failure="Failed to load node K"
      onLoaded={showNode}
      refresh={{ quiet: true }}
    />
  )
}
