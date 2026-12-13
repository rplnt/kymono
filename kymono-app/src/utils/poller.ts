/**
 * Run `check` now, or in `firstDelayMs`, and then every `intervalMs`, each run scheduled
 * after the previous one settles. Polling pauses while the tab is hidden and, when the tab
 * becomes visible again, resumes right away if a run is overdue.
 * Returns a stop function.
 */
export function startPoller(
  check: () => Promise<void>,
  intervalMs: number,
  firstDelayMs = 0
): () => void {
  let stopped = false
  let running = false
  let timerId: ReturnType<typeof setTimeout> | null = null
  let lastRunAt = 0

  const clearTimer = () => {
    if (timerId !== null) clearTimeout(timerId)
    timerId = null
  }

  const schedule = (delay: number) => {
    clearTimer()
    if (stopped || document.hidden) return
    timerId = setTimeout(run, delay)
  }

  async function run() {
    if (stopped || running) return
    running = true
    lastRunAt = Date.now()
    try {
      await check()
    } catch {
      // a failed check is retried on the next tick
    }
    running = false
    schedule(intervalMs)
  }

  const onVisibilityChange = () => {
    if (document.hidden) {
      clearTimer()
    } else if (!running) {
      const remaining = lastRunAt + intervalMs - Date.now()
      if (remaining <= 0) run()
      else schedule(remaining)
    }
  }

  document.addEventListener('visibilitychange', onVisibilityChange)
  if (firstDelayMs > 0) {
    // As if a run had been that much less than an interval ago
    lastRunAt = Date.now() - intervalMs + firstDelayMs
    schedule(firstDelayMs)
  } else {
    run()
  }

  return () => {
    stopped = true
    clearTimer()
    document.removeEventListener('visibilitychange', onVisibilityChange)
  }
}
