import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawBookmarkCategory } from '@/test/fixtures'
import { renderApp } from '@/test/render'
import { clearScrollPositions } from './scrollPositions'

// jsdom has no layout. The test stands in for it: `top` is how far the page is
// scrolled, `pageHeight` how tall the document is, and growing the page notifies
// ResizeObservers the way a browser would after new content is laid out.
let top = 0
let pageHeight = 0
const resizeListeners = new Set<() => void>()
const VIEWPORT = 768 // window.innerHeight in jsdom

const originalScrollTo = window.scrollTo

beforeEach(() => {
  top = 0
  pageHeight = VIEWPORT
  resizeListeners.clear()
  clearScrollPositions()

  window.scrollTo = ((x?: number | ScrollToOptions, y?: number) => {
    const wanted = typeof x === 'object' ? (x.top ?? 0) : (y ?? 0)
    top = Math.max(0, Math.min(wanted, pageHeight - VIEWPORT))
  }) as typeof window.scrollTo
  Object.defineProperty(window, 'scrollY', { get: () => top, configurable: true })
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    get: () => pageHeight,
    configurable: true,
  })
  globalThis.ResizeObserver = class {
    private notify: () => void
    constructor(callback: ResizeObserverCallback) {
      this.notify = () => callback([], this as unknown as ResizeObserver)
    }
    observe() {
      resizeListeners.add(this.notify)
    }
    unobserve() {}
    disconnect() {
      resizeListeners.delete(this.notify)
    }
  } as unknown as typeof ResizeObserver
})

afterEach(() => {
  window.scrollTo = originalScrollTo
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  delete (document.documentElement as unknown as { scrollHeight?: number }).scrollHeight
  delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver
})

const pageBecomes = (height: number) =>
  act(() => {
    pageHeight = height
    // A browser clamps the scroll position when the page gets shorter
    top = Math.min(top, Math.max(0, pageHeight - VIEWPORT))
    resizeListeners.forEach((notify) => notify())
  })

const readerScrollsTo = (y: number) =>
  act(() => {
    window.dispatchEvent(new Event('touchstart'))
    top = y
    window.dispatchEvent(new Event('scroll'))
  })

const traverse = (step: () => void) =>
  act(async () => {
    step()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })
const goBack = () => traverse(() => window.history.back())
const goForward = () => traverse(() => window.history.forward())

const bookmarkList = () => [
  rawBookmarkCategory({
    children: [{ id: '501', name: 'Jazz', unread: 0, hasDescendants: false, lastVisit: '' }],
  }),
]

/** Bookmarks, scrolled to 2500, then into a node: the starting point of most tests. */
async function leaveBookmarksAt2500() {
  mockBackend({
    bookmarks: bookmarkList(),
    nodes: { '501': nodeResponse({ node_id: '501', node_name: 'Elsewhere' }) },
  })
  renderApp('/bookmarks')
  await screen.findByText('Jazz')
  await pageBecomes(6000)
  await readerScrollsTo(2500)

  await userEvent.click(screen.getByText('Jazz'))
  await screen.findByRole('heading', { name: 'Elsewhere' })
}

describe('scroll position across navigation', () => {
  it('takes over scroll restoration from the browser', () => {
    // jsdom does not implement the property; a browser starts with "auto"
    Object.defineProperty(window.history, 'scrollRestoration', {
      value: 'auto',
      writable: true,
      configurable: true,
    })
    mockBackend()
    const app = renderApp('/home')
    expect(window.history.scrollRestoration).toBe('manual')

    app.unmount()
    expect(window.history.scrollRestoration).toBe('auto')
    delete (window.history as { scrollRestoration?: string }).scrollRestoration
  })

  it('starts a newly opened page at the top', async () => {
    await leaveBookmarksAt2500()

    expect(top).toBe(0)
  })

  it('returns to where the reader was once the page is tall enough again', async () => {
    await leaveBookmarksAt2500()
    await pageBecomes(3000)
    await readerScrollsTo(400)

    await goBack()
    // The list is back, but still loading: only a spinner's worth of page
    await pageBecomes(VIEWPORT)
    expect(top).toBe(0)

    await pageBecomes(6000)
    expect(top).toBe(2500)
  })

  it('returns to the position on the page the reader went forward to as well', async () => {
    await leaveBookmarksAt2500()
    await pageBecomes(3000)
    await readerScrollsTo(400)
    await goBack()
    await pageBecomes(6000)

    await goForward()
    await screen.findByRole('heading', { name: 'Elsewhere' })
    await pageBecomes(3000)

    expect(top).toBe(400)
  })

  it('holds the position while content above is still arriving', async () => {
    await leaveBookmarksAt2500()
    await goBack()
    await pageBecomes(6000)
    expect(top).toBe(2500)

    // An image above loads: the browser keeps the same content in view by scrolling along
    act(() => {
      top = 2800
      window.dispatchEvent(new Event('scroll'))
    })
    await pageBecomes(6300)

    expect(top).toBe(2500)
  })

  it('leaves the page alone once the reader has touched it', async () => {
    await leaveBookmarksAt2500()
    await goBack()
    await pageBecomes(VIEWPORT)

    await readerScrollsTo(0)
    await pageBecomes(6000)

    expect(top).toBe(0)
  })

  it('remembers where the reader stopped after returning', async () => {
    await leaveBookmarksAt2500()
    await goBack()
    await pageBecomes(6000)
    await readerScrollsTo(1200)

    await userEvent.click(screen.getByText('Jazz'))
    await screen.findByRole('heading', { name: 'Elsewhere' })
    await goBack()
    await pageBecomes(6000)

    expect(top).toBe(1200)
  })

  it('goes as far down as it can when the page stays shorter than before', async () => {
    await leaveBookmarksAt2500()
    await pageBecomes(VIEWPORT) // the node is a short page
    await goBack()
    await pageBecomes(2000)
    expect(top).toBe(0)

    await act(() => new Promise((resolve) => setTimeout(resolve, 1700)))

    expect(top).toBe(2000 - VIEWPORT)
  })

  it('starts at the top when going back to a page that was at the top', async () => {
    mockBackend({
      bookmarks: bookmarkList(),
      nodes: { '501': nodeResponse({ node_id: '501', node_name: 'Elsewhere' }) },
    })
    renderApp('/bookmarks')
    await userEvent.click(await screen.findByText('Jazz'))
    await screen.findByRole('heading', { name: 'Elsewhere' })
    await pageBecomes(3000)
    await readerScrollsTo(900)

    await goBack()
    await screen.findByText('Jazz')

    expect(top).toBe(0)
  })
})
