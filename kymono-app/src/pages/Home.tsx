import { useMemo, useState } from 'react'
import { CONFIG_PATHS, DEFAULT_MODULE_ORDER } from '@/config'
import { useConfig } from '@/contexts'
import { useTitle } from '@/utils/useTitle'
import { usePullToRefresh } from '@/utils/usePullToRefresh'
import { getVisitHistory, truncate } from '@/utils'
import { NodeLink } from '@/components/NodeLink'
import { MODULES } from './homeModules'

export function Home() {
  useTitle('Home')
  const { getValue } = useConfig()
  const [refreshKey, setRefreshKey] = useState(0)
  usePullToRefresh(() => {
    setRefreshKey((k) => k + 1)
  })

  const history = useMemo(() => getVisitHistory().reverse(), [])

  const sortedModules = useMemo(() => {
    const modulesWithOrder = MODULES.map((mod) => ({
      ...mod,
      order: getValue<number>(mod.orderPath, DEFAULT_MODULE_ORDER.indexOf(mod.id)),
    }))
    return modulesWithOrder.sort((a, b) => a.order - b.order)
  }, [getValue])

  const twoColumn = getValue<boolean>(CONFIG_PATHS.TWO_COLUMN_LAYOUT, true)

  return (
    <>
      {history.length > 0 && (
        <div className="visit-history-list">
          {history.map((entry, i) => (
            <span key={entry.id}>
              {i > 0 && <span className="visit-history-sep">{'·'}</span>}
              <NodeLink id={entry.id} className="node-link">
                {truncate(entry.name, 20)}
              </NodeLink>
            </span>
          ))}
        </div>
      )}
      <div className={twoColumn ? 'home-grid' : undefined}>
        {sortedModules.map(({ id, component: Component }) => (
          <Component key={`${id}-${refreshKey}`} forceRefresh={refreshKey > 0} />
        ))}
      </div>
    </>
  )
}
