import { useState } from 'react'
import { useParams, Navigate } from 'react-router-dom'
import { MODULES } from './homeModules'
import type { ModuleConfig } from './homeModules'
import { useTitle } from '@/utils/useTitle'
import { usePullToRefresh } from '@/utils/usePullToRefresh'

function ModulePage({ module }: { module: ModuleConfig }) {
  useTitle(module.label)
  const [refreshKey, setRefreshKey] = useState(0)
  usePullToRefresh(() => {
    setRefreshKey((k) => k + 1)
  })
  const Component = module.component
  return <Component key={refreshKey} forceRefresh={refreshKey > 0} standalone />
}

/** One home module on a page of its own, showing all it has. */
export function Module() {
  const { moduleId } = useParams<{ moduleId: string }>()
  const entry = MODULES.find((m) => m.route === moduleId)
  if (!entry) return <Navigate to="/home" replace />
  return <ModulePage key={entry.id} module={entry} />
}
