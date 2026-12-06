import { act, screen, waitFor, within } from '@testing-library/react'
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
})

describe('image viewer setting', () => {
  it('is offered in the settings, switched on', async () => {
    mockBackend()
    renderApp('/settings')

    const row = (await screen.findByText('Tap images to open in a viewer')).closest(
      '.setting-row'
    ) as HTMLElement
    expect(within(row).getByRole('checkbox')).toBeChecked()
  })
})
