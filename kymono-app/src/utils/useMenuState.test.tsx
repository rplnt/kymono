import { act, fireEvent, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

// jsdom has no layout: `top` is how far the page is scrolled, and a scroll event says it moved
let top = 0
// The hook tells the reader's scrolling from the app's by how recent the input was
let clock = 0
const later = () => (clock += 1000)
const PAGE_HEIGHT = 5000
// What is seen of the page: an on-screen keyboard takes the lower part of it
let viewHeight = 0
const visualViewport = Object.defineProperties(new EventTarget(), {
  height: { get: () => viewHeight },
  scale: { value: 1 },
})

beforeEach(() => {
  top = 0
  clock = 0
  jest.spyOn(performance, 'now').mockImplementation(() => clock)
  Object.defineProperty(window, 'scrollY', { get: () => top, configurable: true })
  Object.defineProperty(document.documentElement, 'scrollHeight', {
    get: () => PAGE_HEIGHT,
    configurable: true,
  })
  viewHeight = window.innerHeight
  Object.defineProperty(window, 'visualViewport', { value: visualViewport, configurable: true })
  setStoredConfig({ 'global.menuShrink': true, 'node.progressiveComments': false })
  mockBackend({ nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) } })
})

afterEach(() => {
  jest.restoreAllMocks()
  Object.defineProperty(window, 'scrollY', { value: 0, configurable: true })
  delete (document.documentElement as unknown as { scrollHeight?: number }).scrollHeight
  delete (window as { visualViewport?: unknown }).visualViewport
  document.querySelectorAll('.test-field').forEach((el) => el.remove())
})

const compact = () => document.querySelector('.menu-compact') !== null

const open = async () => {
  renderApp('/id/500')
  await screen.findByRole('heading', { name: 'Some forum' })
}

/** The page moves to `y` by itself, in steps */
const pageMoves = (to: number) => {
  const step = to > top ? 10 : -10
  while (top !== to) {
    top = Math.abs(to - top) < 10 ? to : top + step
    clock += 16
    act(() => {
      window.dispatchEvent(new Event('scroll'))
    })
  }
}

/** A finger drags the page to `y`; the page then stops there */
const fingerScrolls = (to: number) => {
  fireEvent.touchStart(document.body)
  fireEvent.touchMove(document.body)
  pageMoves(to)
  fireEvent.touchEnd(document.body)
}

const keyboard = (up: boolean) =>
  act(() => {
    viewHeight = window.innerHeight - (up ? 300 : 0)
    visualViewport.dispatchEvent(new Event('resize'))
  })

/** A tap into a field, and the keyboard coming up for it */
const typeIn = async (field: HTMLElement) => {
  await userEvent.click(field)
  keyboard(true)
}

/** A tap outside, and the keyboard going away */
const stopTyping = async () => {
  await userEvent.click(document.body)
  keyboard(false)
}

const addField = (html: string) => {
  document.body.insertAdjacentHTML('beforeend', html)
  return document.body.lastElementChild as HTMLElement
}

describe('the menu shrinking while scrolling', () => {
  it('stays whole when the option is off', async () => {
    setStoredConfig({ 'node.progressiveComments': false })
    await open()
    fingerScrolls(600)
    expect(compact()).toBe(false)
  })

  it('flattens as the reader scrolls down and comes back as they scroll up', async () => {
    await open()
    fingerScrolls(600)
    expect(compact()).toBe(true)
    fingerScrolls(550)
    expect(compact()).toBe(false)
  })

  it('ignores a move too small to mean anything', async () => {
    await open()
    fingerScrolls(600)
    fingerScrolls(590)
    expect(compact()).toBe(true)
  })

  it('is whole near the top of the page, however it got there', async () => {
    await open()
    fingerScrolls(600)
    pageMoves(20)
    expect(compact()).toBe(false)
  })

  it('takes the momentum after the finger is lifted for the reader', async () => {
    await open()
    fireEvent.touchStart(document.body)
    fireEvent.touchMove(document.body)
    fireEvent.touchEnd(document.body)
    pageMoves(600)
    expect(compact()).toBe(true)
  })

  it('stays as it is while the app scrolls the page itself', async () => {
    await open()
    pageMoves(600)
    expect(compact()).toBe(false)
    fingerScrolls(1200)
    later()
    pageMoves(900)
    expect(compact()).toBe(true)
  })

  it('does not take a tap for scrolling, even when what is tapped scrolls the page', async () => {
    await open()
    fireEvent.touchStart(document.body)
    fireEvent.touchEnd(document.body)
    pageMoves(600)
    expect(compact()).toBe(false)
  })

  it('counts the wheel and the keys that scroll, not other keys', async () => {
    await open()
    fireEvent.keyDown(document.body, { key: 'Enter' })
    pageMoves(600)
    expect(compact()).toBe(false)
    fireEvent.wheel(document.body)
    pageMoves(1200)
    expect(compact()).toBe(true)
    later()
    fireEvent.keyDown(document.body, { key: 'PageUp' })
    pageMoves(900)
    expect(compact()).toBe(false)
  })

  it('takes the bounce past the end of the page for no move at all', async () => {
    await open()
    const end = PAGE_HEIGHT - window.innerHeight
    fingerScrolls(end)
    expect(compact()).toBe(true)
    fingerScrolls(end + 60)
    pageMoves(end)
    expect(compact()).toBe(true)
  })

  it('is whole while the side panel is open', async () => {
    await open()
    fingerScrolls(600)
    await userEvent.click(screen.getByLabelText('Toggle side panel'))
    expect(compact()).toBe(false)
    await userEvent.click(screen.getByLabelText('Toggle side panel'))
    expect(compact()).toBe(true)
  })
})

describe('the menu shrinking while typing', () => {
  it('flattens while a field is typed in with an on-screen keyboard', async () => {
    await open()
    await typeIn(addField('<textarea class="test-field"></textarea>'))
    expect(compact()).toBe(true)
    await stopTyping()
    expect(compact()).toBe(false)
  })

  it('stays flat when the typing moves from one field to another', async () => {
    await open()
    const first = addField('<input class="test-field" type="text">')
    const second = addField('<input class="test-field" type="search">')
    await typeIn(first)
    await userEvent.click(second)
    expect(compact()).toBe(true)
  })

  it('does not flatten for a checkbox', async () => {
    await open()
    await typeIn(addField('<input class="test-field" type="checkbox">'))
    expect(compact()).toBe(false)
  })

  it('does not flatten for typing with a keyboard of its own', async () => {
    await open()
    await userEvent.click(addField('<textarea class="test-field"></textarea>'))
    expect(compact()).toBe(false)
  })

  it('flattens when the keyboard comes up for a field the page focused itself', async () => {
    const field = addField('<input class="test-field" type="search">')
    field.focus()
    await open()
    expect(compact()).toBe(false)
    keyboard(true)
    expect(compact()).toBe(true)
  })

  it('does not take a smaller toolbar for a keyboard', async () => {
    await open()
    await userEvent.click(addField('<textarea class="test-field"></textarea>'))
    act(() => {
      viewHeight = window.innerHeight - 80
      visualViewport.dispatchEvent(new Event('resize'))
    })
    expect(compact()).toBe(false)
  })
})

describe('the menu at the bottom', () => {
  const atBottom = (shrink: boolean) =>
    setStoredConfig({
      'global.menuPosition': 'bottom',
      'global.menuShrink': shrink,
      'node.progressiveComments': false,
    })

  it('goes away while a field is typed in with an on-screen keyboard, shrinking or not', async () => {
    atBottom(false)
    await open()
    expect(document.querySelector('.menu-bottom')).not.toBeNull()
    await typeIn(addField('<textarea class="test-field"></textarea>'))
    expect(document.querySelector('.menu-hidden')).not.toBeNull()
    expect(compact()).toBe(false)
    await stopTyping()
    expect(document.querySelector('.menu-hidden')).toBeNull()
  })

  it('does not go away for typing with a keyboard of its own', async () => {
    atBottom(true)
    await open()
    await userEvent.click(addField('<textarea class="test-field"></textarea>'))
    expect(document.querySelector('.menu-hidden')).toBeNull()
  })

  it('is whole again at the end of the page', async () => {
    atBottom(true)
    await open()
    const end = PAGE_HEIGHT - window.innerHeight
    fingerScrolls(end - 200)
    expect(compact()).toBe(true)
    fingerScrolls(end)
    expect(compact()).toBe(false)
  })

  it('stays flat at the end of the page when it is at the top', async () => {
    await open()
    fingerScrolls(PAGE_HEIGHT - window.innerHeight)
    expect(compact()).toBe(true)
  })

  it('lets the page reach under the home indicator, only while it is at the bottom', async () => {
    const meta = document.createElement('meta')
    meta.name = 'viewport'
    meta.content = 'width=device-width, initial-scale=1.0'
    document.head.appendChild(meta)
    atBottom(false)
    const { unmount } = renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    expect(meta.content).toBe('width=device-width, initial-scale=1.0, viewport-fit=cover')
    unmount()
    expect(meta.content).toBe('width=device-width, initial-scale=1.0')
    meta.remove()
  })
})
