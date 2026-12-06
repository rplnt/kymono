import { config } from '@/config'
import { fetchWithTimeout } from './api'
import { startPoller } from './poller'

const MAIL_CHECK_INTERVAL_MS = 60_000

/**
 * Poll the unread mail count once a minute (paused while the tab is hidden).
 * Returns a stop function.
 */
export function startMailChecker(onCount: (n: number) => void): () => void {
  let active = true

  const stop = startPoller(async () => {
    const url = `${config.apiBase}/ajax/check_new_mail.php`
    const response = await fetchWithTimeout(url, { redirect: 'manual' })
    // A redirect means the session is gone; keep showing the last known count
    if (response.type === 'opaqueredirect' || !response.ok) return
    const count = parseInt((await response.text()).split(';')[0], 10)
    if (active && !isNaN(count)) onCount(count)
  }, MAIL_CHECK_INTERVAL_MS)

  return () => {
    active = false
    stop()
  }
}
