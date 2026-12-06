import { useParams, Navigate } from 'react-router-dom'
import { MODULES } from './homeModules'
import { useTitle } from '@/utils/useTitle'

export function Module() {
  const { moduleId } = useParams<{ moduleId: string }>()
  const entry = MODULES.find((m) => m.route === moduleId)
  useTitle(entry?.id ?? '')
  if (!entry) return <Navigate to="/home" replace />
  const Component = entry.component
  return <Component />
}
