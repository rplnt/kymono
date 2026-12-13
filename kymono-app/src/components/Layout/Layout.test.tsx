import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import type { MockBackend } from '@/test/mockBackend'
import { nodeResponse, rawReply } from '@/test/fixtures'
import { navigateTo, renderApp, setStoredConfig } from '@/test/render'
import { config } from '@/config'
import { SIDEBAR_LOADED_KEY } from '@/utils/configStorage'

const FIVE_MINUTES = 5 * 60 * 1000
const REPLIES_PATH = `${config.base}${config.templates.replies}`
const nodePath = (id: string) => `/id/${id}/${config.templates.node}`

const reply = (id: string, created: string) => rawReply({ node_id: id, node_created: created })

const badge = () => document.querySelector('.menu-badge')?.textContent ?? null

/** Whether each request for the node's page asked for the replies too, oldest first. */
const askedWith = (backend: MockBackend, id: string) =>
  backend.requests.filter((r) => r.path === nodePath(id)).map((r) => r.query.replies === '1')

describe('checking for new replies', () => {
  let backend: MockBackend
  let now: jest.SpyInstance<number, []> | undefined

  /** Have the app find itself that much later. */
  const pass = (ms: number) => {
    const later = Date.now() + ms
    now?.mockRestore()
    now = jest.spyOn(Date, 'now').mockReturnValue(later)
  }

  /** Timers that run as the clock does, and can be wound forward besides. */
  const windableTimers = () => jest.useFakeTimers({ advanceTimers: true })
  const wind = (ms: number) =>
    act(async () => {
      await jest.advanceTimersByTimeAsync(ms)
    })

  beforeEach(() => {
    // Comments by pages with a button: jsdom has no layout to scroll by
    setStoredConfig({ 'node.progressiveComments': false })
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00')
    backend = mockBackend({
      replies: [reply('801', '2026-03-08 12:00:00'), reply('800', '2026-03-01 09:00:00')],
      nodes: {
        '500': nodeResponse(
          { node_id: '500', node_name: 'Some forum' },
          [{ node_id: '501' }, { node_id: '502' }, { node_id: '503' }],
          { listing_amount: 2 }
        ),
        '600': nodeResponse({ node_id: '600', node_name: 'Another forum' }),
      },
    })
  })
  afterEach(() => {
    now?.mockRestore()
    now = undefined
    jest.useRealTimers()
  })

  const openNode = async (id: string, name: string) => {
    navigateTo(`/id/${id}`)
    await screen.findByRole('heading', { name })
  }

  describe('on a node page', () => {
    it('asks for them with the node, not by a request that would move the reader', async () => {
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })

      await waitFor(() => expect(badge()).toBe('1'))
      expect(askedWith(backend, '500')).toEqual([true])
      expect(backend.gets(REPLIES_PATH)).toHaveLength(0)
    })

    it('does not ask again while what it knows is under five minutes old', async () => {
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })

      pass(FIVE_MINUTES - 1000)
      await openNode('600', 'Another forum')

      expect(askedWith(backend, '600')).toEqual([false])
    })

    it('asks again with the next node once five minutes have passed', async () => {
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })
      await waitFor(() => expect(badge()).toBe('1'))
      backend.data.replies.unshift(reply('802', '2026-03-09 08:00:00'))

      pass(FIVE_MINUTES)
      await openNode('600', 'Another forum')

      expect(askedWith(backend, '600')).toEqual([true])
      await waitFor(() => expect(badge()).toBe('2'))
      expect(backend.gets(REPLIES_PATH)).toHaveLength(0)
    })

    it('asks with a further page of the node too', async () => {
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })
      backend.data.replies.unshift(reply('802', '2026-03-09 08:00:00'))

      pass(FIVE_MINUTES)
      await userEvent.click(screen.getByRole('button', { name: 'load next page' }))

      await waitFor(() => expect(badge()).toBe('2'))
      expect(askedWith(backend, '500')).toEqual([true, true])
      expect(backend.posts(nodePath('500'))[0].form).toEqual({ get_children_offset: '2' })
    })

    it('keeps asking when the page does not tell them', async () => {
      // A node template on the server that does not know of the question yet
      backend.on(nodePath('500'), () => ({
        body: `<script type="application/json" id="kymono.node">${JSON.stringify(backend.data.nodes['500'])}</script>`,
      }))
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })

      await openNode('600', 'Another forum')

      expect(askedWith(backend, '600')).toEqual([true])
    })

    it('makes no check of its own, however long the page stays open', async () => {
      windableTimers()
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })

      await wind(3 * FIVE_MINUTES)

      expect(backend.gets(REPLIES_PATH)).toHaveLength(0)
    })
  })

  describe('on a page that is not about a node', () => {
    it('checks at once when nothing is known yet, and then every five minutes', async () => {
      windableTimers()
      renderApp('/home')
      await waitFor(() => expect(badge()).toBe('1'))
      expect(backend.gets(REPLIES_PATH)).toHaveLength(1)

      await wind(FIVE_MINUTES - 1000)
      expect(backend.gets(REPLIES_PATH)).toHaveLength(1)
      await wind(1000)
      expect(backend.gets(REPLIES_PATH)).toHaveLength(2)
    })

    it('waits out the five minutes since a node told them', async () => {
      windableTimers()
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Some forum' })
      await waitFor(() => expect(badge()).toBe('1'))

      navigateTo('/starred')
      await wind(FIVE_MINUTES - 2000)
      expect(backend.gets(REPLIES_PATH)).toHaveLength(0)

      await wind(2000)
      expect(backend.gets(REPLIES_PATH)).toHaveLength(1)
    })

    it('stops checking once a node page is opened', async () => {
      windableTimers()
      renderApp('/home')
      await waitFor(() => expect(badge()).toBe('1'))
      await openNode('500', 'Some forum')

      await wind(3 * FIVE_MINUTES)

      expect(backend.gets(REPLIES_PATH)).toHaveLength(1)
      // What the check told was fresh, so the node was not asked either
      expect(askedWith(backend, '500')).toEqual([false])
    })
  })
})
