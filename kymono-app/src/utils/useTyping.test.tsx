import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

// What is seen of the page: an on-screen keyboard takes the lower part of it
let viewHeight = 0
const visualViewport = Object.defineProperties(new EventTarget(), {
  height: { get: () => viewHeight },
  scale: { value: 1 },
})

const menuAt = (position: 'top' | 'bottom') =>
  setStoredConfig({ 'global.menuPosition': position, 'node.progressiveComments': false })

beforeEach(() => {
  viewHeight = window.innerHeight
  Object.defineProperty(window, 'visualViewport', { value: visualViewport, configurable: true })
  menuAt('bottom')
  mockBackend({ nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) } })
})

afterEach(() => {
  delete (window as { visualViewport?: unknown }).visualViewport
  document.querySelectorAll('.test-field').forEach((el) => el.remove())
})

const hidden = () => document.querySelector('.menu-hidden') !== null

const open = async () => {
  const app = renderApp('/id/500')
  await screen.findByRole('heading', { name: 'Some forum' })
  return app
}

/** What is over the lower part of the page takes this much of it */
const covered = (px: number) =>
  act(() => {
    viewHeight = window.innerHeight - px
    visualViewport.dispatchEvent(new Event('resize'))
  })

const keyboard = (up: boolean) => covered(up ? 300 : 0)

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

describe('the menu at the bottom', () => {
  it('goes away while a field is typed in with an on-screen keyboard', async () => {
    await open()
    expect(document.querySelector('.menu-bottom')).not.toBeNull()
    await typeIn(addField('<textarea class="test-field"></textarea>'))
    expect(hidden()).toBe(true)
    await stopTyping()
    expect(hidden()).toBe(false)
  })

  it('stays away when the typing moves from one field to another', async () => {
    await open()
    const first = addField('<input class="test-field" type="text">')
    const second = addField('<input class="test-field" type="search">')
    await typeIn(first)
    await userEvent.click(second)
    expect(hidden()).toBe(true)
  })

  it('does not go away for a checkbox', async () => {
    await open()
    await typeIn(addField('<input class="test-field" type="checkbox">'))
    expect(hidden()).toBe(false)
  })

  it('does not go away for typing with a keyboard of its own', async () => {
    await open()
    await userEvent.click(addField('<textarea class="test-field"></textarea>'))
    expect(hidden()).toBe(false)
  })

  it('goes away when the keyboard comes up for a field the page focused itself', async () => {
    addField('<input class="test-field" type="search">').focus()
    await open()
    expect(hidden()).toBe(false)
    keyboard(true)
    expect(hidden()).toBe(true)
  })

  it('does not take a smaller toolbar for a keyboard', async () => {
    await open()
    await userEvent.click(addField('<textarea class="test-field"></textarea>'))
    covered(80)
    expect(hidden()).toBe(false)
  })

  it('lets the page reach under the home indicator, only while it is at the bottom', async () => {
    const meta = document.createElement('meta')
    meta.name = 'viewport'
    meta.content = 'width=device-width, initial-scale=1.0'
    document.head.appendChild(meta)
    const { unmount } = await open()
    expect(meta.content).toBe('width=device-width, initial-scale=1.0, viewport-fit=cover')
    unmount()
    expect(meta.content).toBe('width=device-width, initial-scale=1.0')
    meta.remove()
  })
})

describe('the menu at the top', () => {
  it('stays while a field is typed in with an on-screen keyboard', async () => {
    menuAt('top')
    await open()
    await typeIn(addField('<textarea class="test-field"></textarea>'))
    expect(hidden()).toBe(false)
  })
})
