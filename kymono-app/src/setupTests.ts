import '@testing-library/jest-dom'
import { TextEncoder, TextDecoder } from 'util'
import { clearApiCache } from '@/utils/api'
import { clearHistoryState } from '@/utils/historyStateStore'
import { clearScrollPositions } from '@/utils/scrollPositions'
import { forgetFailedImages } from '@/utils/failedImages'
import { forgetReplyTimes } from '@/utils/replyTimes'

// Polyfills for jsdom
Object.assign(globalThis, { TextEncoder, TextDecoder })

if (typeof AbortSignal.timeout !== 'function') {
  AbortSignal.timeout = (ms: number) => {
    const controller = new AbortController()
    setTimeout(() => controller.abort(), ms)
    return controller.signal
  }
}

// jsdom has no layout: scrolling is a no-op that would otherwise log "not implemented"
window.scrollTo = jest.fn() as unknown as typeof window.scrollTo

beforeEach(() => {
  // Real (jsdom) localStorage, wiped per test, so storage-backed code runs for real
  localStorage.clear()
  // api.ts keeps a module-level response cache
  clearApiCache()
  // ...and useHistoryState keeps per-history-entry page state
  clearHistoryState()
  clearScrollPositions()
  // NodeImage remembers the pictures that did not load
  forgetFailedImages()
  // ...and what is known of the latest replies counts as fresh for a while
  forgetReplyTimes()
  document.querySelectorAll('script[id^="kymono."]').forEach((el) => el.remove())
  document.title = ''
  window.location.hash = ''

  // No network by default: a test that fetches must install mockBackend() (src/test/mockBackend.ts)
  globalThis.fetch = jest.fn((input: RequestInfo | URL) =>
    Promise.reject(
      new Error(`Unexpected fetch in test (no mockBackend installed): ${String(input)}`)
    )
  ) as unknown as typeof fetch
})
