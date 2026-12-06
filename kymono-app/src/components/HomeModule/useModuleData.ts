import { useCallback, useEffect, useRef, useState } from 'react'

/**
 * Loading state shared by the home modules: fetch when the module is enabled,
 * refetch on demand, and expose a short error text when a load fails.
 *
 * @param fetcher      must be stable (a module-level function), `force` bypasses the cache
 * @param forceRefresh the first load should bypass the cache (pull to refresh)
 */
export function useModuleData<T>({
  fetcher,
  initial,
  enabled,
  forceRefresh,
  errorText,
}: {
  fetcher: (force: boolean) => Promise<T>
  initial: T
  enabled: boolean
  forceRefresh?: boolean
  errorText: string
}) {
  const [data, setData] = useState<T>(initial)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  // Identifies the latest load, so an older response cannot replace a newer one
  const loadId = useRef(0)

  const load = useCallback(
    async (force = false) => {
      const id = ++loadId.current
      setLoading(true)
      setError(null)
      try {
        const result = await fetcher(force)
        if (id === loadId.current) setData(result)
      } catch (err) {
        console.error('Failed to load module data:', err)
        if (id === loadId.current) setError(errorText)
      } finally {
        if (id === loadId.current) setLoading(false)
      }
    },
    [fetcher, errorText]
  )

  // Unmounted or disabled: ignore whatever is still on its way
  const abandon = useCallback(() => {
    loadId.current++
  }, [])

  useEffect(() => {
    if (enabled) load(forceRefresh)
    return abandon
  }, [load, abandon, enabled, forceRefresh])

  const reload = useCallback(() => load(true), [load])

  return { data, loading, error, reload }
}
