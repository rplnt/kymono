import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawKItem } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'

const PHOTO = 'https://img.example/photo.jpg'
const ALBUM = 'https://example.com/album/123'

const PLAIN = `look <img src="${PHOTO}" alt="a photo">`
const LINKED = `<a href="${ALBUM}"><img src="${PHOTO}" alt="a photo"></a>`
const NODE_LINKED = `<a href="https://kyberia.sk/id/777"><img src="${PHOTO}" alt="a photo"></a>`

const menu = () => screen.queryByRole('menu')
const viewer = () => screen.queryByRole('dialog')
const photo = () => document.querySelector(`#app img[src="${PHOTO}"]`) as HTMLElement
const item = (name: string) => within(menu() as HTMLElement).getByRole('menuitem', { name })
const itemNames = () =>
  within(menu() as HTMLElement)
    .getAllByRole('menuitem')
    .map((el) => el.textContent)

async function openForum(content = PLAIN) {
  const backend = mockBackend({
    nodes: {
      '500': nodeResponse({ node_id: '500', node_name: 'Some forum', template_id: '3' }, [
        { node_id: '501', node_content: content, depth: 8 },
        { node_id: '502', node_content: 'second thread', depth: 8 },
      ]),
      '777': nodeResponse({ node_id: '777', node_name: 'Linked node', template_id: '3' }),
    },
  })
  renderApp('/id/500')
  await screen.findByRole('heading', { name: 'Some forum' })
  return backend
}

async function openMenu(content = PLAIN) {
  await openForum(content)
  await userEvent.click(photo())
  expect(menu()).toBeInTheDocument()
}

const pause = (ms: number) => act(() => new Promise((resolve) => setTimeout(resolve, ms)))

const goBack = () =>
  act(async () => {
    window.history.back()
    await new Promise((resolve) => setTimeout(resolve, 20))
  })

function setClipboard(writeText: (text: string) => Promise<void>) {
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true })
}

describe('image tap menu', () => {
  let copied: string[]

  beforeEach(() => {
    setStoredConfig({ 'node.progressiveComments': false, 'global.imageTap': 'menu' })
    copied = []
    setClipboard(async (text) => {
      copied.push(text)
    })
  })

  describe('opening', () => {
    it('offers the image actions for a tapped image', async () => {
      await openMenu()

      expect(itemNames()).toEqual(['View image', 'Copy image URL', 'Open image'])
      expect(viewer()).not.toBeInTheDocument()
    })

    it('shows where the image comes from', async () => {
      await openMenu()

      const preview = within(menu() as HTMLElement).getByText('img.example/photo.jpg')
      expect(preview).toHaveAttribute('title', PHOTO)
    })

    it('adds the link actions for an image inside a link', async () => {
      await openMenu(LINKED)

      expect(itemNames()).toEqual([
        'Open link',
        'Copy link URL',
        'View image',
        'Copy image URL',
        'Open image',
      ])
      expect(within(menu() as HTMLElement).getByText('example.com/…/123')).toHaveAttribute(
        'title',
        ALBUM
      )
    })

    it('does not follow the link of a tapped image', async () => {
      await openForum(LINKED)
      let click: Event | undefined
      window.addEventListener('click', (e) => (click = e), { capture: true, once: true })

      await userEvent.click(photo())

      expect(click?.defaultPrevented).toBe(true)
      expect(menu()).toBeInTheDocument()
    })

    it('does not open the node a tapped image links to', async () => {
      await openForum(NODE_LINKED)

      await userEvent.click(photo())
      await pause(50)

      expect(menu()).toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/500')
      expect(screen.getByRole('heading', { name: 'Some forum' })).toBeInTheDocument()
    })

    it('leaves a click with a modifier key to the browser', async () => {
      await openForum()
      const user = userEvent.setup()

      await user.keyboard('{Meta>}')
      await user.click(photo())
      await user.keyboard('{/Meta}')

      expect(menu()).not.toBeInTheDocument()
    })

    it('does not open for images that are part of the app, not of the content', async () => {
      await openForum()
      const nodeImage = document.querySelector('.side-panel-node .node-image img') as HTMLElement

      await userEvent.click(nodeImage)

      expect(menu()).not.toBeInTheDocument()
    })
  })

  describe('closing', () => {
    beforeEach(() => openMenu())

    it('closes with a tap outside the menu', async () => {
      await userEvent.click(document.querySelector('.image-menu-backdrop') as HTMLElement)

      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      expect(window.location.hash).toBe('#/id/500')
    })

    it('covers the page, so that a tap outside the menu cannot land on it', () => {
      const backdrop = document.querySelector('.image-menu-backdrop') as HTMLElement

      expect(backdrop).toContainElement(menu())
      expect(document.getElementById('app')).not.toContainElement(backdrop)
    })

    it('stays open on a tap on the menu itself', async () => {
      await userEvent.click(within(menu() as HTMLElement).getByText('img.example/photo.jpg'))
      await pause(50)

      expect(menu()).toBeInTheDocument()
    })

    it('closes with Escape', async () => {
      await userEvent.keyboard('{Escape}')

      await waitFor(() => expect(menu()).not.toBeInTheDocument())
    })

    it('closes on going back, and stays on the page', async () => {
      await goBack()

      expect(menu()).not.toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/500')
      expect(screen.getByText('second thread')).toBeInTheDocument()
    })

    it('goes back in history only once when asked to close twice in a row', async () => {
      const backdrop = document.querySelector('.image-menu-backdrop') as HTMLElement
      // A real browser would go back two entries and leave the page; jsdom would not
      const back = jest.spyOn(window.history, 'back')

      await act(async () => {
        backdrop.click()
        backdrop.click()
      })
      await pause(50)

      expect(back).toHaveBeenCalledTimes(1)
      expect(menu()).not.toBeInTheDocument()
      back.mockRestore()
    })
  })

  describe('copying', () => {
    it('copies the address of the image, says so, then closes', async () => {
      await openMenu()

      await userEvent.click(item('Copy image URL'))

      expect(copied).toEqual([PHOTO])
      expect(await within(menu() as HTMLElement).findByText('Copied')).toBeInTheDocument()
      await waitFor(() => expect(menu()).not.toBeInTheDocument(), { timeout: 2000 })
      expect(window.location.hash).toBe('#/id/500')
    })

    it('copies the address of the link', async () => {
      await openMenu(LINKED)

      await userEvent.click(item('Copy link URL'))

      expect(copied).toEqual([ALBUM])
    })

    it('copies the full address of a linked node', async () => {
      await openMenu(NODE_LINKED)

      await userEvent.click(item('Copy link URL'))

      expect(copied).toEqual([`${window.location.origin}/id/777`])
    })

    it('says so when the browser refuses to copy, and stays open', async () => {
      setClipboard(() => Promise.reject(new Error('denied')))
      await openMenu()

      await userEvent.click(item('Copy image URL'))

      expect(await within(menu() as HTMLElement).findByText('Copy failed')).toBeInTheDocument()
      await pause(1200)
      expect(menu()).toBeInTheDocument()
      expect(itemNames()).toContain('Copy image URL')
    })

    it('does not leave the page when the menu is closed before "Copied" is over', async () => {
      await openMenu()
      await userEvent.click(item('Copy image URL'))
      await within(menu() as HTMLElement).findByText('Copied')

      await goBack()
      await pause(1200)

      expect(menu()).not.toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/500')
    })
  })

  describe('copying, then something else at once', () => {
    it('keeps the viewer open when it was opened while "Copied" was still showing', async () => {
      await openMenu()
      await userEvent.click(item('Copy image URL'))
      await within(menu() as HTMLElement).findByText('Copied')

      await userEvent.click(item('View image'))
      await pause(1200)

      expect(viewer()).toBeInTheDocument()
    })

    it('copies once when tapped twice before the browser has answered', async () => {
      const answers: (() => void)[] = []
      setClipboard(
        (text) =>
          new Promise((resolve) => {
            copied.push(text)
            answers.push(resolve)
          })
      )
      await openMenu()

      await userEvent.click(item('Copy image URL'))
      await userEvent.click(item('Copy image URL'))
      await act(async () => answers.forEach((answer) => answer()))

      expect(copied).toEqual([PHOTO])
      // ...and only one "Copied" is on its way out: the viewer opened meanwhile stays
      await within(menu() as HTMLElement).findByText('Copied')
      await userEvent.click(item('View image'))
      await pause(1200)
      expect(viewer()).toBeInTheDocument()
    })
  })

  describe('viewing', () => {
    beforeEach(async () => {
      await openMenu(LINKED)
      await userEvent.click(item('View image'))
    })

    it('opens the image in the viewer instead of the menu', () => {
      expect(menu()).not.toBeInTheDocument()
      expect(within(viewer() as HTMLElement).getByRole('img')).toHaveAttribute('src', PHOTO)
    })

    it('closes the viewer on going back, and stays on the page', async () => {
      await goBack()

      expect(viewer()).not.toBeInTheDocument()
      expect(menu()).not.toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/500')
      expect(screen.getByText('second thread')).toBeInTheDocument()
    })

    it("returns to the page's own history entry when the viewer is closed", async () => {
      await userEvent.keyboard('{Escape}')
      await waitFor(() => expect(viewer()).not.toBeInTheDocument())

      expect(window.history.state?.imageViewer).toBeUndefined()
      expect(window.location.hash).toBe('#/id/500')
    })
  })

  describe('opening the image or the link', () => {
    it('opens the image address in a new tab and closes', async () => {
      const open = jest.spyOn(window, 'open').mockImplementation(() => null)
      await openMenu()

      await userEvent.click(item('Open image'))

      expect(open).toHaveBeenCalledWith(PHOTO, '_blank', 'noopener')
      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      open.mockRestore()
    })

    it('hands the tap on to an outside link', async () => {
      await openMenu(LINKED)
      const followed: { target: EventTarget | null; prevented: boolean }[] = []
      const onClick = (e: Event) => {
        followed.push({ target: e.target, prevented: e.defaultPrevented })
        // jsdom cannot follow the link; stop it after the app has had its say
        e.preventDefault()
      }
      window.addEventListener('click', onClick)

      await userEvent.click(item('Open link'))
      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      window.removeEventListener('click', onClick)

      // The first click is the one on the menu item; the second went to the link itself
      const link = document.querySelector(`#app a[href="${ALBUM}"]`)
      expect(followed[followed.length - 1]).toEqual({ target: link, prevented: false })
      expect(followed).toHaveLength(2)
    })

    it('opens a link that asks for a new tab within the tap itself', async () => {
      // Browsers only let a tap open a new tab while that tap is being handled:
      // not a moment later, once the menu has left its history entry
      await openMenu(`<a href="${ALBUM}" target="_blank"><img src="${PHOTO}" alt="a photo"></a>`)
      const link = document.querySelector(`#app a[href="${ALBUM}"]`)
      let menuStillOpen: boolean | undefined
      const onClick = (e: Event) => {
        if (e.target === link) menuStillOpen = Boolean(window.history.state?.imageViewer)
        e.preventDefault()
      }
      window.addEventListener('click', onClick)

      await userEvent.click(item('Open link'))
      await waitFor(() => expect(menu()).not.toBeInTheDocument())
      window.removeEventListener('click', onClick)

      expect(menuStillOpen).toBe(true)
      expect(window.location.hash).toBe('#/id/500')
    })

    it('opens a linked node inside the app', async () => {
      await openMenu(NODE_LINKED)

      await userEvent.click(item('Open link'))

      expect(await screen.findByRole('heading', { name: 'Linked node' })).toBeInTheDocument()
      expect(menu()).not.toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/777')
    })

    it('goes back from a linked node to the page, with the menu gone', async () => {
      await openMenu(NODE_LINKED)
      await userEvent.click(item('Open link'))
      await screen.findByRole('heading', { name: 'Linked node' })

      await goBack()

      expect(await screen.findByRole('heading', { name: 'Some forum' })).toBeInTheDocument()
      expect(window.location.hash).toBe('#/id/500')
      expect(menu()).not.toBeInTheDocument()
      expect(window.history.state?.imageViewer).toBeUndefined()
    })
  })

  describe('pull-to-refresh under the menu', () => {
    const touch = (target: EventTarget, type: string, clientY: number) => {
      const event = new Event(type, { bubbles: true, cancelable: true })
      Object.defineProperty(event, 'touches', { value: type === 'touchend' ? [] : [{ clientY }] })
      return act(async () => {
        target.dispatchEvent(event)
      })
    }

    const indicator = () => document.getElementById('pull-refresh-indicator')

    // Pull-to-refresh lives on the K page, not on node pages
    beforeEach(async () => {
      setStoredConfig({
        'k.autoLoadOnScroll': false,
        'global.imageTap': 'menu',
        'global.pullToRefresh': true,
      })
      mockBackend({ k: [rawKItem({ node_content: PLAIN })] })
      renderApp('/k')
      await screen.findByText('k item')
    })

    it('reacts to a pull on the page itself', async () => {
      await touch(photo(), 'touchstart', 100)
      await touch(photo(), 'touchmove', 300)

      expect(indicator()).toHaveClass('pulling')
    })

    it('does not react to a pull on the open menu', async () => {
      await userEvent.click(photo())
      const backdrop = document.querySelector('.image-menu-backdrop') as HTMLElement

      await touch(backdrop, 'touchstart', 100)
      await touch(backdrop, 'touchmove', 300)

      expect(indicator()).not.toHaveClass('pulling')
    })
  })
})

describe('image tap in viewer mode', () => {
  it('still leaves an image that is part of a link to the link', async () => {
    setStoredConfig({ 'node.progressiveComments': false })
    await openForum(LINKED)
    window.addEventListener('click', (e) => e.preventDefault(), { once: true })

    await userEvent.click(photo())

    expect(menu()).not.toBeInTheDocument()
    expect(viewer()).not.toBeInTheDocument()
  })
})
