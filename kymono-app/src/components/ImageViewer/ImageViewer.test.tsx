import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawKItem } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

const PHOTO = 'https://img.example/photo.jpg'

const forumWith = (content: string) =>
  nodeResponse({ node_id: '500', node_name: 'Some forum', template_id: '3' }, [
    { node_id: '501', node_content: content, depth: 8 },
    { node_id: '502', node_content: 'second thread', depth: 8 },
  ])

const viewer = () => screen.queryByRole('dialog')
const photo = () => document.querySelector(`#app img[src="${PHOTO}"]`) as HTMLElement

async function openForum(content = `look <img src="${PHOTO}" alt="a photo">`) {
  const backend = mockBackend({ nodes: { '500': forumWith(content) } })
  renderApp('/id/500')
  await screen.findByRole('heading', { name: 'Some forum' })
  return backend
}

// jsdom has no PointerEvent; React only looks at the event type and these fields
function pointer(target: Element, type: string, clientX: number, clientY: number, pointerId = 1) {
  const event = new MouseEvent(type, { bubbles: true, cancelable: true, clientX, clientY })
  Object.defineProperty(event, 'pointerId', { value: pointerId })
  return act(async () => {
    target.dispatchEvent(event)
  })
}

const goBack = () =>
  act(async () => {
    window.history.back()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

describe('image viewer', () => {
  beforeEach(() => setStoredConfig({ 'node.progressiveComments': false }))

  it('opens the tapped image full screen', async () => {
    await openForum()
    expect(viewer()).not.toBeInTheDocument()

    await userEvent.click(photo())

    const shown = within(viewer() as HTMLElement).getByRole('img')
    expect(shown).toHaveAttribute('src', PHOTO)
    expect(shown).toHaveAttribute('alt', 'a photo')
  })

  it('leaves an image that is part of a link to the link', async () => {
    await openForum(`<a href="https://example.com/album"><img src="${PHOTO}" alt="a photo"></a>`)
    // jsdom cannot follow the link; stop it after the app has had its say
    window.addEventListener('click', (e) => e.preventDefault(), { once: true })

    await userEvent.click(photo())

    expect(viewer()).not.toBeInTheDocument()
  })

  it('does nothing when the setting is off', async () => {
    setStoredConfig({ 'node.progressiveComments': false, 'global.imageTap': 'off' })
    await openForum()

    await userEvent.click(photo())

    expect(viewer()).not.toBeInTheDocument()
  })

  it('stays off for someone who switched the viewer off before the setting changed', async () => {
    setStoredConfig({ 'node.progressiveComments': false, 'global.imageViewer': false })
    await openForum()

    await userEvent.click(photo())

    expect(viewer()).not.toBeInTheDocument()
  })

  it('leaves a click with a modifier key to the browser', async () => {
    await openForum()
    const user = userEvent.setup()

    await user.keyboard('{Meta>}')
    await user.click(photo())
    await user.keyboard('{/Meta}')

    expect(viewer()).not.toBeInTheDocument()
  })

  it('opens images in K items too', async () => {
    setStoredConfig({ 'k.autoLoadOnScroll': false })
    mockBackend({ k: [rawKItem({ node_content: `<img src="${PHOTO}" alt="a photo">` })] })
    renderApp('/k')
    await screen.findByText('k item')

    await userEvent.click(photo())

    expect(viewer()).toBeInTheDocument()
  })

  it('does not open for images that are part of the app, not of the content', async () => {
    await openForum()
    // The node's own picture in the side panel
    const nodeImage = document.querySelector('.side-panel-node .node-image img') as HTMLElement
    expect(nodeImage).toBeInTheDocument()

    await userEvent.click(nodeImage)

    expect(viewer()).not.toBeInTheDocument()
  })

  describe('closing', () => {
    beforeEach(async () => {
      await openForum()
      await userEvent.click(photo())
      expect(viewer()).toBeInTheDocument()
    })

    it('closes with a tap beside the image', async () => {
      await userEvent.click(viewer() as HTMLElement)

      await waitFor(() => expect(viewer()).not.toBeInTheDocument())
    })

    it('stays open on a tap on the image itself', async () => {
      await userEvent.click(within(viewer() as HTMLElement).getByRole('img'))
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))

      expect(viewer()).toBeInTheDocument()
    })

    it('closes with Escape', async () => {
      await userEvent.keyboard('{Escape}')

      await waitFor(() => expect(viewer()).not.toBeInTheDocument())
    })

    it('closes when the image is swiped down', async () => {
      const shown = within(viewer() as HTMLElement).getByRole('img')

      await pointer(shown, 'pointerdown', 200, 300)
      await pointer(shown, 'pointermove', 200, 360)
      await pointer(shown, 'pointermove', 205, 460)
      await pointer(shown, 'pointerup', 205, 460)

      await waitFor(() => expect(viewer()).not.toBeInTheDocument())
    })

    it('stays open after a short drag', async () => {
      const shown = within(viewer() as HTMLElement).getByRole('img')

      await pointer(shown, 'pointerdown', 200, 300)
      await pointer(shown, 'pointermove', 200, 330)
      await pointer(shown, 'pointerup', 200, 330)
      await act(() => new Promise((resolve) => setTimeout(resolve, 50)))

      expect(viewer()).toBeInTheDocument()
    })

    it('closes on going back, and stays on the page', async () => {
      await goBack()

      expect(viewer()).not.toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/500')
      expect(screen.getByText('second thread')).toBeInTheDocument()
    })

    it("returns to the page's own history entry when closed", async () => {
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(viewer()).not.toBeInTheDocument())

      // The entry the viewer added for the back button is no longer the current one
      expect(window.history.state?.imageViewer).toBeUndefined()
      expect(window.location.hash).toBe('#/id/500')
    })
  })

  describe('action bar', () => {
    let copied: string[]
    const bar = () => document.querySelector('.image-viewer-bar') as HTMLElement
    const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

    beforeEach(async () => {
      copied = []
      Object.defineProperty(navigator, 'clipboard', {
        value: { writeText: async (text: string) => void copied.push(text) },
        configurable: true,
      })
      await openForum()
      await userEvent.click(photo())
    })

    it('shows where the image comes from', () => {
      expect(within(bar()).getByText('img.example/photo.jpg')).toHaveAttribute('title', PHOTO)
    })

    it('copies the address of the image, says so, and stays open', async () => {
      await userEvent.click(within(bar()).getByRole('button', { name: 'Copy URL' }))

      expect(copied).toEqual([PHOTO])
      expect(await within(bar()).findByRole('button', { name: 'Copied' })).toBeInTheDocument()
      await pause(1200)
      expect(viewer()).toBeInTheDocument()
      expect(within(bar()).getByRole('button', { name: 'Copy URL' })).toBeInTheDocument()
    })

    it('opens the image address in a new tab', async () => {
      const open = jest.spyOn(window, 'open').mockImplementation(() => null)

      await userEvent.click(within(bar()).getByRole('button', { name: 'Open image' }))

      expect(open).toHaveBeenCalledWith(PHOTO, '_blank', 'noopener')
      expect(viewer()).toBeInTheDocument()
      open.mockRestore()
    })

    it('does not close the viewer when the bar itself is tapped', async () => {
      await userEvent.click(within(bar()).getByText('img.example/photo.jpg'))
      await pause(50)

      expect(viewer()).toBeInTheDocument()
    })

    it('does not start a swipe that closes the viewer', async () => {
      await pointer(bar(), 'pointerdown', 200, 700)
      await pointer(bar(), 'pointermove', 200, 500)
      await pointer(bar(), 'pointerup', 200, 500)
      await pause(50)

      expect(viewer()).toBeInTheDocument()
    })

    it('gets out of the way while the image is zoomed', async () => {
      const shown = within(viewer() as HTMLElement).getByRole('img')
      // jsdom loads no images: tell the viewer the size a real one would report
      Object.defineProperty(shown, 'naturalWidth', { value: 3000 })
      Object.defineProperty(shown, 'naturalHeight', { value: 2000 })
      fireEvent.load(shown)

      await userEvent.dblClick(shown)
      expect(bar()).not.toBeVisible()

      await userEvent.dblClick(shown)
      expect(bar()).toBeVisible()
    })
  })

  describe('room for the action bar', () => {
    const BAR_HEIGHT = 56

    beforeEach(async () => {
      // jsdom has no layout: report the height a browser would measure for the bar
      jest.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockImplementation(function (
        this: HTMLElement
      ) {
        return this.classList.contains('image-viewer-bar') ? BAR_HEIGHT : 0
      })
      await openForum()
      await userEvent.click(photo())
    })
    afterEach(() => jest.restoreAllMocks())

    it('fits a tall image above the bar, not underneath it', () => {
      const shown = within(viewer() as HTMLElement).getByRole('img')
      Object.defineProperty(shown, 'naturalWidth', { value: 1000 })
      Object.defineProperty(shown, 'naturalHeight', { value: 4000 })
      fireEvent.load(shown)

      // All of the height that the bar leaves, and centred in it
      expect(shown).toHaveStyle({ height: `${window.innerHeight - BAR_HEIGHT}px` })
      expect(viewer()).toHaveStyle({ paddingBottom: `${BAR_HEIGHT}px` })
    })

    it('keeps that room while the image is zoomed and the bar is out of sight', async () => {
      const shown = within(viewer() as HTMLElement).getByRole('img')
      Object.defineProperty(shown, 'naturalWidth', { value: 1000 })
      Object.defineProperty(shown, 'naturalHeight', { value: 4000 })
      fireEvent.load(shown)

      await userEvent.dblClick(shown)

      expect(document.querySelector('.image-viewer-bar')).not.toBeVisible()
      // Nothing jumps: the image is still laid out in the same room
      expect(shown).toHaveStyle({ height: `${window.innerHeight - BAR_HEIGHT}px` })
      expect(viewer()).toHaveStyle({ paddingBottom: `${BAR_HEIGHT}px` })
    })
  })

  describe('pull-to-refresh under the viewer', () => {
    const touch = (target: EventTarget, type: string, clientY: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientY }] })
      return act(async () => {
        target.dispatchEvent(event)
      })
    }
    const pullDownOn = async (target: EventTarget) => {
      await touch(target, 'touchstart', 100)
      await touch(target, 'touchmove', 300)
    }
    const indicator = () => document.getElementById('pull-refresh-indicator')

    beforeEach(async () => {
      setStoredConfig({ 'k.autoLoadOnScroll': false, 'global.pullToRefresh': true })
      mockBackend({ k: [rawKItem({ node_content: `<img src="${PHOTO}" alt="a photo">` })] })
      renderApp('/k')
      await screen.findByText('k item')
    })

    it('reacts to a pull on the page itself', async () => {
      await pullDownOn(photo())

      expect(indicator()).toHaveClass('pulling')
    })

    it('does not react to a pull on the open viewer', async () => {
      await userEvent.click(photo())

      await pullDownOn(within(viewer() as HTMLElement).getByRole('img'))

      expect(indicator()).not.toHaveClass('pulling')
    })
  })

  // The browser's own long-press menu (copy, save) only opens while no touchmove of
  // the press has been cancelled
  describe('long press on the viewed image', () => {
    type Finger = { clientX: number; clientY: number }
    /** Sends the touch event and tells whether the viewer cancelled it */
    const touch = async (target: EventTarget, type: string, ...touches: Finger[]) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'touches', { value: touches })
      await act(async () => {
        target.dispatchEvent(event)
      })
      return event.defaultPrevented
    }
    const at = (clientX: number, clientY: number): Finger => ({ clientX, clientY })
    let shown: HTMLElement

    beforeEach(async () => {
      await openForum()
      await userEvent.click(photo())
      shown = within(viewer() as HTMLElement).getByRole('img')
    })

    it('leaves a resting finger to the browser', async () => {
      expect(await touch(shown, 'touchstart', at(100, 100))).toBe(false)
      // A finger held in place still moves a little
      expect(await touch(shown, 'touchmove', at(101, 102))).toBe(false)
      expect(await touch(shown, 'touchmove', at(99, 97))).toBe(false)
    })

    it('takes over once the finger moves away, for the rest of the gesture', async () => {
      await touch(shown, 'touchstart', at(100, 100))

      expect(await touch(shown, 'touchmove', at(100, 130))).toBe(true)
      // Back where it started: it is a drag all the same
      expect(await touch(shown, 'touchmove', at(100, 101))).toBe(true)
    })

    it('takes over when a second finger joins', async () => {
      await touch(shown, 'touchstart', at(100, 100))
      await touch(shown, 'touchstart', at(100, 100), at(200, 200))

      expect(await touch(shown, 'touchmove', at(100, 100), at(201, 200))).toBe(true)
      // One finger lifted: still the same gesture
      expect(await touch(shown, 'touchmove', at(100, 101))).toBe(true)
    })

    it('starts afresh with the next touch', async () => {
      await touch(shown, 'touchstart', at(100, 100))
      await touch(shown, 'touchmove', at(100, 200))
      await touch(shown, 'touchend')

      await touch(shown, 'touchstart', at(150, 150))

      expect(await touch(shown, 'touchmove', at(151, 151))).toBe(false)
    })
  })
})

describe('image tap setting', () => {
  const choice = async () => {
    const row = (await screen.findByText('Tapping an image opens')).closest(
      '.setting-row'
    ) as HTMLElement
    return within(row).getByRole('combobox')
  }

  it('is offered in the settings, set to the viewer', async () => {
    mockBackend()
    renderApp('/settings')

    expect(await choice()).toHaveValue('viewer')
    expect(
      within(await choice())
        .getAllByRole('option')
        .map((o) => o.textContent)
    ).toEqual(['viewer', 'menu', 'off'])
  })

  it('shows "off" to someone who had switched the viewer off', async () => {
    setStoredConfig({ 'global.imageViewer': false })
    mockBackend()
    renderApp('/settings')

    expect(await choice()).toHaveValue('off')
  })

  it('stores the choice and drops the old setting', async () => {
    setStoredConfig({ 'global.imageViewer': false })
    mockBackend()
    renderApp('/settings')

    await userEvent.selectOptions(await choice(), 'menu')

    const stored = JSON.parse(localStorage.getItem('kymono.config') || '{}')
    expect(stored.global).toEqual({ imageTap: 'menu' })
  })
})
