import { useCallback, useEffect, useRef, useState } from 'react'

export interface ReloadOptions {
  /** Passed to the fetch: past the cache */
  force?: boolean
  /** Keeps what is shown until the answer comes, where a reload otherwise starts from a spinner */
  quiet?: boolean
}

interface LoadConfig<T> {
  /** What a failure is called: in the console, and as the error where it has no message of its own */
  failure: string
  /** Runs with an answer that is in time, together with it becoming `data` */
  onLoaded?: (data: T) => void
  /** What a quiet reload keeps of what was shown: the answer is `data` as this returns it */
  merge?: (shown: T, loaded: T) => T
}

interface LoadState<T> {
  /** The fetch this is the state of: for another one, nothing is loaded yet */
  fetch: unknown
  data: T | null
  loading: boolean
  error: string | null
  version: number
}

export interface Load<T> {
  /** Null until loaded, and again while it is loaded from a spinner */
  data: T | null
  loading: boolean
  error: string | null
  /** Counts the answers: a key for what is to start anew with each of them */
  version: number
  reload: (options?: ReloadOptions) => Promise<void>
  /**
   * Puts in what was read some other way (as the answer to a write, say). It is the latest
   * there is: whatever is still on its way was asked for before it, and is dropped.
   */
  setData: (data: T) => void
}

/**
 * What a page shows, loaded when the page opens and again whenever `fetch` is another function
 * (another node, another tab): so it must be the same one between renders otherwise. Only the
 * answer asked for last counts, and none does once the page is left.
 */
export function useLoad<T>(fetch: (force: boolean) => Promise<T>, config: LoadConfig<T>): Load<T> {
  const [state, setState] = useState<LoadState<T>>({
    fetch,
    data: null,
    loading: true,
    error: null,
    version: 0,
  })
  // Identifies the latest load, so an answer that comes late is ignored
  const runRef = useRef(0)
  // The fetch of the latest load
  const startedRef = useRef<unknown>(null)
  const latest = useRef(config)
  useEffect(() => {
    latest.current = config
  })

  const load = useCallback(
    async (force: boolean, quiet: boolean) => {
      const run = ++runRef.current
      startedRef.current = fetch
      try {
        const loaded = await fetch(force)
        if (run !== runRef.current) return
        latest.current.onLoaded?.(loaded)
        setState((prev) => {
          const { merge } = latest.current
          const shown = quiet && prev.fetch === fetch ? prev.data : null
          const data = merge && shown !== null ? merge(shown, loaded) : loaded
          return { fetch, data, loading: false, error: null, version: prev.version + 1 }
        })
      } catch (err) {
        if (run !== runRef.current) return
        const { failure } = latest.current
        console.error(`${failure}:`, err)
        const error = err instanceof Error && err.message ? err.message : failure
        setState((prev) => ({
          fetch,
          data: prev.fetch === fetch ? prev.data : null,
          loading: false,
          error,
          version: prev.version,
        }))
      }
    },
    [fetch]
  )

  // Left, or on to another fetch: whatever is still on its way is ignored
  const abandon = useCallback(() => {
    runRef.current++
  }, [])

  // Nothing to set before the answer: for a fetch not started on yet, the state reads as loading
  useEffect(() => {
    load(false, false)
    return abandon
  }, [load, abandon])

  const reload = useCallback(
    ({ force = false, quiet = false }: ReloadOptions = {}) => {
      setState((prev) => {
        const kept = quiet && prev.fetch === fetch
        return {
          fetch,
          data: kept ? prev.data : null,
          loading: kept ? prev.loading : true,
          error: null,
          version: prev.version,
        }
      })
      return load(force, quiet)
    },
    [fetch, load]
  )

  const setData = useCallback(
    (data: T) => {
      // For a fetch that has not started to load, there is nothing to put it in place of
      if (startedRef.current !== fetch) return
      runRef.current++
      setState((prev) => ({ fetch, data, loading: false, error: null, version: prev.version }))
    },
    [fetch]
  )

  // Until the answer of another fetch is here, the state is still that of the one before
  const { data, loading, error, version } =
    state.fetch === fetch ? state : { ...state, data: null, loading: true, error: null }
  return { data, loading, error, version, reload, setData }
}
