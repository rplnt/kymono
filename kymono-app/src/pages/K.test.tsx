import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, jsonScript, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import { config } from '@/config'
import { rawKItem, rawKItems, rawLastKItem } from '@/test/fixtures'
import { renderApp, setHostPage, setStoredConfig } from '@/test/render'

const lastKPath = `${config.base}${config.templates.lastK}`
const card = (name: string) => screen.getByText(name).closest('.comment') as HTMLElement

describe('K page', () => {
  // jsdom has no layout, so "fill the screen" auto-loading would reveal everything at once
  beforeEach(() => setStoredConfig({ 'k.autoLoadOnScroll': false }))

  it('shows the first batch and reveals one more item per click', async () => {
    mockBackend({ k: rawKItems(6) })
    renderApp('/k')

    expect(await screen.findByText('k item 4')).toBeInTheDocument()
    expect(screen.queryByText('k item 5')).not.toBeInTheDocument()

    await userEvent.click(screen.getByText(/display next/))
    expect(screen.getByText('k item 5')).toBeInTheDocument()
    expect(screen.getByText(/1 remaining/)).toBeInTheDocument()
  })

  it('starts a tab from its first batch again after another one was shown', async () => {
    mockBackend({ k: rawKItems(6), lastK: [rawLastKItem({ node_name: 'daily pick' })] })
    renderApp('/k')
    await screen.findByText('k item 4')
    await userEvent.click(screen.getByText(/display next/))
    expect(screen.getByText('k item 5')).toBeInTheDocument()

    await userEvent.click(screen.getByText('1D'))
    await screen.findByText('daily pick')
    await userEvent.click(screen.getByText('K', { selector: '.k-tab' }))

    expect(await screen.findByText('k item 4')).toBeInTheDocument()
    expect(screen.queryByText('k item 5')).not.toBeInTheDocument()
    expect(screen.getByText('display next (2 remaining)')).toBeInTheDocument()
  })

  it('marks the names of the reader and of friends', async () => {
    setHostPage({ userId: '1000', friends: ['2001'] })
    mockBackend({
      k: [
        rawKItem({ node_id: '601', node_creator: '1000', creator: 'me' }),
        rawKItem({ node_id: '602', node_creator: '2001', creator: 'buddy' }),
        rawKItem({ node_id: '603', node_creator: '2002', creator: 'stranger' }),
      ],
    })
    renderApp('/k')

    expect(await screen.findByText('me')).toHaveClass('is-self')
    expect(screen.getByText('buddy')).toHaveClass('is-friend')
    expect(screen.getByText('stranger')).toHaveClass('comment-author', { exact: true })
  })

  it('hides NSFW items when the filter is on', async () => {
    mockBackend({
      k: [
        rawKItem({ node_id: '601', node_name: 'safe' }),
        rawKItem({ node_id: '602', node_name: 'NSFW pic' }),
      ],
    })
    renderApp('/k')

    expect(await screen.findByText('NSFW pic')).toBeInTheDocument()
    await userEvent.click(screen.getByText('ALL'))
    expect(screen.queryByText('NSFW pic')).not.toBeInTheDocument()
    expect(screen.getByText('safe')).toBeInTheDocument()
  })

  it('loads the weekly list with a POST for the interval', async () => {
    const backend = mockBackend({ k: rawKItems(1) })
    renderApp('/k')
    await screen.findByText('k item 1')

    await userEvent.click(screen.getByText('1W'))
    await screen.findByText('No karma items')

    const post = backend.posts().at(-1)
    expect(post?.form).toEqual({ interval: '168', template_event: 'Hour' })
  })

  it('marks an item as given after a successful K', async () => {
    const backend = mockBackend({ k: rawKItems(2) })
    renderApp('/k')
    await screen.findByText('k item 1')

    await userEvent.click(within(card('k item 1')).getByText('give k'))

    expect(await within(card('k item 1')).findByText('4K')).toBeInTheDocument()
    expect(backend.posts('/id/601/')).toHaveLength(1)
    expect(backend.posts('/id/601/')[0].form.event).toBe('K')
  })

  it('keeps the "k given" state on the item after giving K', async () => {
    mockBackend({ k: rawKItems(2) })
    renderApp('/k')
    await screen.findByText('k item 1')

    await userEvent.click(within(card('k item 1')).getByText('give k'))
    await within(card('k item 1')).findByText('4K')

    expect(within(card('k item 1')).getByText('k given')).toBeInTheDocument()
    expect(within(card('k item 1')).queryByText('give k')).not.toBeInTheDocument()
  })

  it('keeps the revealed items in place after giving K', async () => {
    mockBackend({ k: rawKItems(8) })
    renderApp('/k')
    await screen.findByText('k item 1')
    await userEvent.click(screen.getByText(/display next/))
    await userEvent.click(screen.getByText(/display next/))
    expect(screen.getByText('k item 6')).toBeInTheDocument()

    await userEvent.click(within(card('k item 6')).getByText('give k'))
    await screen.findByText('4K')

    expect(screen.getByText('k item 6')).toBeInTheDocument()
  })

  it('sends the anti-CSRF token with a K given from the list', async () => {
    const backend = mockBackend({ k: rawKItems(1) })
    renderApp('/k')
    await screen.findByText('k item 1')

    await userEvent.click(within(card('k item 1')).getByText('give k'))
    await screen.findByText('4K')

    expect(backend.posts('/id/601/')[0].form).toEqual({ event: 'K', anticsrf: 'test-anticsrf' })
  })

  it('lets a K that failed to send be retried', async () => {
    const backend = mockBackend({ k: rawKItems(1) })
    let failing = true
    backend.on('/id/601/', () => (failing ? { status: 500 } : undefined))
    renderApp('/k')
    await screen.findByText('k item 1')

    await userEvent.click(screen.getByText('give k'))
    const error = await screen.findByText('err')
    failing = false
    await userEvent.click(error)

    expect(await screen.findByText('k given')).toBeInTheDocument()
    expect(backend.posts('/id/601/')).toHaveLength(2)
  })

  it('shows the tab selected last when responses arrive out of order', async () => {
    const backend = mockBackend({ k: rawKItems(1) })
    const slowDay = deferred<MockResponse>()
    backend.on(lastKPath, (req) => (req.form.interval === '24' ? slowDay.promise : undefined))
    backend.data.lastK = [rawLastKItem({ node_name: 'weekly pick' })]
    renderApp('/k')
    await screen.findByText('k item 1')

    await userEvent.click(screen.getByText('1D'))
    await userEvent.click(screen.getByText('1W'))
    await screen.findByText('weekly pick')
    await act(async () => {
      slowDay.resolve({
        body: jsonScript('kymono.lastk', [rawLastKItem({ node_name: 'daily pick' })]),
      })
      await new Promise((r) => setTimeout(r, 20))
    })

    expect(screen.getByText('weekly pick')).toBeInTheDocument()
    expect(screen.queryByText('daily pick')).not.toBeInTheDocument()
  })

  describe('by pages', () => {
    const kPath = `/id/${config.kNodeId}/${config.templates.k}`
    const titles = () =>
      Array.from(document.querySelectorAll('.k-view .comment-title')).map((a) => a.textContent)

    it('offers the next page once what is loaded is shown', async () => {
      const backend = mockBackend({ k: rawKItems(8), listingAmount: 5 })
      renderApp('/k')
      await screen.findByText('k item 4')
      expect(screen.queryByText('load next page')).not.toBeInTheDocument()
      await userEvent.click(screen.getByText('display next (1 remaining)'))

      await userEvent.click(screen.getByText('load next page'))
      expect(await screen.findByText('k item 6')).toBeInTheDocument()
      expect(backend.posts(kPath).map((r) => r.form)).toEqual([{ get_children_offset: '5' }])
      expect(screen.getByText('display next (2 remaining)')).toBeInTheDocument()
    })

    it('loads pages as the reader reaches the end, when that is on', async () => {
      setStoredConfig({ 'k.autoLoadOnScroll': true })
      const backend = mockBackend({ k: rawKItems(7), listingAmount: 3 })
      renderApp('/k')

      // jsdom is always at the end of the page
      expect(await screen.findByText('k item 7')).toBeInTheDocument()
      expect(titles()).toHaveLength(7)
      expect(backend.posts(kPath)).toHaveLength(2)
    })

    it('has none of it for what got K lately', async () => {
      mockBackend({
        k: rawKItems(4),
        listingAmount: 2,
        lastK: [rawLastKItem({ node_id: '701' }), rawLastKItem({ node_id: '702' })],
      })
      renderApp('/k')
      await screen.findByText('load next page')
      await userEvent.click(screen.getByText('1D'))
      await waitFor(() => expect(titles()).toEqual(['fresh k item', 'fresh k item']))
      expect(screen.queryByText('load next page')).not.toBeInTheDocument()
    })
  })
})
