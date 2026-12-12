import { useMemo } from 'react'
import type { MpnNode } from '@/types'
import { useConfigValue } from '@/contexts'
import { config, CONFIG_PATHS } from '@/config'
import { fetchMpnData, truncate, getVisitedSet } from '@/utils'
import { HomeModule, useModuleData } from '@/components/HomeModule'
import type { ModuleProps } from '@/components/HomeModule'
import { NodeLink } from '@/components/NodeLink'

// Max number of single-user nodes to display on Home
const MAX_SINGLE_COUNT_NODES = 10
const NO_NODES: MpnNode[] = []

const getFontSize = (count: number): string => `${0.5 + (Math.min(count, 6) - 1) * 0.6}em`

export function MpnModule({ forceRefresh, standalone = false }: ModuleProps) {
  const [onHome] = useConfigValue<boolean>(CONFIG_PATHS.MPN_ENABLED)
  const enabled = onHome || standalone
  const {
    data: nodes,
    loading,
    error,
    reload,
  } = useModuleData({
    fetcher: fetchMpnData,
    initial: NO_NODES,
    enabled,
    forceRefresh,
    errorText: 'errorrrr',
  })

  // Filter nodes according to original logic
  const filteredNodes = useMemo(() => {
    const filtered = nodes.filter((node) => {
      const nodeName = node.name.toLowerCase()

      return !(
        !node.name.trim() ||
        parseInt(node.id, 10) <= 100 ||
        nodeName.startsWith('bookm') ||
        config.mpnBlacklist.has(node.id)
      )
    })

    if (standalone) return filtered

    // Nodes stay in server order. Everything up to the last node with more than one
    // user is shown; of the single-user nodes after it, only the first few.
    let lastShared = filtered.length - 1
    while (lastShared >= 0 && filtered[lastShared].count <= 1) lastShared--
    return filtered.filter((_, i) => i <= lastShared + MAX_SINGLE_COUNT_NODES)
  }, [nodes, standalone])

  const visited = getVisitedSet()

  if (!enabled) {
    return null
  }

  return (
    <HomeModule
      title="most.populated.nodes"
      slug="mpn"
      loading={loading}
      error={error}
      empty={filteredNodes.length === 0}
      onReload={reload}
    >
      {filteredNodes.length > 0 && (
        <div id="mpn">
          {filteredNodes.map((node) => (
            <span key={node.id} className="mpn-entry" style={{ fontSize: getFontSize(node.count) }}>
              {'('}
              <NodeLink
                id={node.id}
                className={`node-link mpn-link${visited.has(node.id) ? ' visited' : ''}`}
                title={`${node.name} (${node.count})`}
              >
                {truncate(node.name, 20).replace(/ /g, '\u00a0')}
              </NodeLink>
              {') '}
            </span>
          ))}
        </div>
      )}
    </HomeModule>
  )
}
