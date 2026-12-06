import { act, render } from '@testing-library/react'
import { ConfigProvider } from '@/contexts'
import { setStoredConfig } from '@/test/render'
import { usePullToRefresh } from './usePullToRefresh'

function Page({ onRefresh }: { onRefresh: () => void }) {
  usePullToRefresh(onRefresh)
  return null
}

// The hook attaches its indicator to <main id="app">, which Layout normally renders.
function renderPage(onRefresh = jest.fn()) {
  const app = document.createElement('main')
  app.id = 'app'
  document.body.appendChild(app)
  const view = render(
    <ConfigProvider>
      <Page onRefresh={onRefresh} />
    </ConfigProvider>,
    { container: app.appendChild(document.createElement('div')) }
  )
  return { onRefresh, indicator: () => document.getElementById('pull-refresh-indicator'), ...view }
}

function touch(type: 'touchstart' | 'touchmove' | 'touchend' | 'touchcancel', clientY = 0) {
  const event = new Event(type, { bubbles: true, cancelable: true })
  Object.defineProperty(event, 'touches', {
    value: type === 'touchstart' || type === 'touchmove' ? [{ clientY }] : [],
  })
  return act(async () => {
    document.dispatchEvent(event)
  })
}

const setScrollY = (y: number) =>
  Object.defineProperty(window, 'scrollY', { value: y, configurable: true })

describe('usePullToRefresh', () => {
  beforeEach(() => setStoredConfig({ 'global.pullToRefresh': true }))
  afterEach(() => {
    setScrollY(0)
    document.getElementById('app')?.remove()
  })

  it('does nothing when the setting is off', () => {
    setStoredConfig({ 'global.pullToRefresh': false })
    const { indicator } = renderPage()
    expect(indicator()).toBeNull()
  })

  it('refreshes after a pull past the threshold from the top of the page', async () => {
    const { onRefresh, indicator } = renderPage()

    await touch('touchstart', 100)
    await touch('touchmove', 150)
    expect(indicator()).toHaveClass('pulling')
    expect(indicator()).toHaveTextContent('pull to refresh')

    await touch('touchmove', 230)
    expect(indicator()).toHaveTextContent('release to refresh')
    await touch('touchend')

    expect(onRefresh).toHaveBeenCalledTimes(1)
    expect(indicator()).not.toHaveClass('pulling')
  })

  it('cancels a short pull', async () => {
    const { onRefresh } = renderPage()

    await touch('touchstart', 100)
    await touch('touchmove', 150)
    await touch('touchend')

    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('does not treat scrolling up to the top of the page as a pull', async () => {
    const { onRefresh } = renderPage()

    // The finger goes down mid-page and the same drag then reaches the top
    setScrollY(600)
    await touch('touchstart', 300)
    await touch('touchmove', 380)
    setScrollY(0)
    await touch('touchmove', 400)
    await touch('touchend')

    expect(onRefresh).not.toHaveBeenCalled()
  })

  it('forgets an interrupted pull', async () => {
    const { onRefresh, indicator } = renderPage()

    await touch('touchstart', 100)
    await touch('touchmove', 250)
    await touch('touchcancel')
    expect(indicator()).not.toHaveClass('pulling')

    await touch('touchend')
    expect(onRefresh).not.toHaveBeenCalled()
  })
})
