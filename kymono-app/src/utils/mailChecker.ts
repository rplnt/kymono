import { config } from '@/config'
import { fetchWithTimeout } from './api'
import { startPoller } from './poller'

const MAIL_CHECK_INTERVAL_MS = 60_000

let report: ((n: number) => void) | null = null
// Counts the times mail was read, so a check that was under way at the time is dropped
let timesRead = 0

/**
 * Poll the unread mail count once a minute (paused while the tab is hidden).
 * Returns a stop function.
 */
export function startMailChecker(onCount: (n: number) => void): () => void {
  report = onCount

  const stop = startPoller(async () => {
    const readBefore = timesRead
    const url = `${config.apiBase}/ajax/check_new_mail.php`
    const response = await fetchWithTimeout(url, { redirect: 'manual' })
    // A redirect means the session is gone; keep showing the last known count
    if (response.type === 'opaqueredirect' || !response.ok) return
    // "<count>;<sender>". Like the site's own script, anything that is not a count
    // above zero means no new mail: the answer need not start with a "0" then.
    const count = parseInt((await response.text()).split(';')[0], 10)
    if (report === onCount && readBefore === timesRead) onCount(count > 0 ? count : 0)
  }, MAIL_CHECK_INTERVAL_MS)

  return () => {
    if (report === onCount) report = null
    stop()
  }
}

/** The server was just made to mark all mail read: show that without waiting for the next check. */
export function mailWasRead(): void {
  timesRead++
  report?.(0)
}
