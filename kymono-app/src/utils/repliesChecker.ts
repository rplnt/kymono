import { fetchRepliesData } from './api'
import { SIDEBAR_LOADED_KEY } from './configStorage'
import { startPoller } from './poller'

const REPLIES_CHECK_INTERVAL_MS = 300_000

/**
 * Poll for replies every 5 minutes (paused while the tab is hidden) and report how
 * many are newer than the last time the sidebar showed them.
 * Returns a stop function.
 */
export function startRepliesChecker(onNewCount: (n: number) => void): () => void {
  let active = true

  const stop = startPoller(async () => {
    // Not forcing refresh: recently fetched data is good enough.
    const replies = await fetchRepliesData()
    if (!active) return

    const lastLoadedAt = localStorage.getItem(SIDEBAR_LOADED_KEY)
    onNewCount(lastLoadedAt ? replies.filter((r) => r.createdAt > lastLoadedAt).length : 0)
  }, REPLIES_CHECK_INTERVAL_MS)

  return () => {
    active = false
    stop()
  }
}
