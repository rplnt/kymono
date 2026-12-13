import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, jsonScript, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import { nodeResponse, rawChild } from '@/test/fixtures'
import { navigateTo, renderApp, setHostPage, setStoredConfig } from '@/test/render'

const comment = (text: string) => screen.getByText(text).closest('.comment') as HTMLElement

// A forum (template 3) with two threads: c1 > c2, and c3
const forum = () =>
  nodeResponse({ node_id: '500', node_name: 'Some forum', template_id: '3' }, [
    { node_id: '501', node_content: 'first thread', depth: 8, node_children_count: '1' },
    { node_id: '502', node_parent: '501', node_content: 'nested answer', depth: 16 },
    {
      node_id: '503',
      node_content: 'second thread',
      depth: 8,
      node_created: '2026-03-06 10:00:00',
    },
  ])

describe('Node page', () => {
  // Show every comment batch up front; jsdom has no layout to drive progressive loading
  beforeEach(() => setStoredConfig({ 'node.progressiveComments': false }))

  it('renders the node, its comments and the reply form', async () => {
    mockBackend({ nodes: { '500': forum() } })
    renderApp('/id/500')

    expect(await screen.findByRole('heading', { name: 'Some forum' })).toBeInTheDocument()
    expect(screen.getByText('first thread')).toBeInTheDocument()
    expect(screen.getByText('nested answer')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Content')).toBeInTheDocument()
    expect(document.title).toBe('Some forum | KyMoNo')
  })

  it('marks comments created after the last visit as NEW', async () => {
    mockBackend({ nodes: { '500': forum() } }) // last_visit is 2026-03-05
    renderApp('/id/500')
    await screen.findByText('second thread')

    expect(within(comment('second thread')).getByText('NEW')).toBeInTheDocument()
    expect(within(comment('first thread')).queryByText('NEW')).not.toBeInTheDocument()
  })

  it('highlights the signed-in user and their friends', async () => {
    setHostPage({ userId: '1000', friends: ['2001'] })
    mockBackend({
      nodes: {
        '500': nodeResponse({}, [
          { node_creator: '1000', login: 'me', node_content: 'mine' },
          { node_creator: '2001', login: 'buddy', node_content: 'theirs' },
        ]),
      },
    })
    renderApp('/id/500')
    await screen.findByText('mine')

    expect(screen.getByText('me')).toHaveClass('is-self')
    expect(screen.getByText('buddy')).toHaveClass('is-friend')
  })

  it('cycles a comment header through body-collapsed, subtree-collapsed and open', async () => {
    mockBackend({ nodes: { '500': forum() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    const header = () => comment('first thread').querySelector('.comment-header') as HTMLElement
    const title = () => screen.getByText('comment', { selector: '#comment-501 .comment-title' })

    await userEvent.click(header())
    expect(screen.queryByText('first thread')).not.toBeInTheDocument()
    expect(screen.getByText('nested answer')).toBeInTheDocument()

    await userEvent.click(title().closest('.comment-header') as HTMLElement)
    expect(screen.queryByText('nested answer')).not.toBeInTheDocument()
    expect(screen.getByText('1 child hidden')).toBeInTheDocument()

    await userEvent.click(title().closest('.comment-header') as HTMLElement)
    expect(screen.getByText('first thread')).toBeInTheDocument()
    expect(screen.getByText('nested answer')).toBeInTheDocument()
  })

  it('inserts a link and an image into the reply where the cursor is', async () => {
    mockBackend({ nodes: { '500': forum() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    const content = screen.getByPlaceholderText<HTMLTextAreaElement>('Content')
    await userEvent.type(content, 'see  here')
    content.setSelectionRange(4, 4)

    await userEvent.click(screen.getByTitle('Insert link'))
    await userEvent.type(screen.getByPlaceholderText('URL'), 'https://example.com')
    await userEvent.type(screen.getByPlaceholderText('Title (optional)'), 'this')
    await userEvent.click(screen.getByRole('button', { name: 'Insert' }))

    expect(content).toHaveValue('see <a href="https://example.com">this</a> here')

    content.setSelectionRange(0, 0)
    await userEvent.click(screen.getByTitle('Insert image'))
    await userEvent.type(screen.getByPlaceholderText('URL'), 'https://example.com/a.png')
    await userEvent.type(screen.getByPlaceholderText('Width (optional, e.g. 300)'), '300')
    await userEvent.click(screen.getByRole('button', { name: 'Insert' }))

    expect(content).toHaveValue(
      '<img src="https://example.com/a.png" width="300">see <a href="https://example.com">this</a> here'
    )
  })

  it('posts a reply with the CSRF token and reloads the node', async () => {
    const backend = mockBackend({ nodes: { '500': forum() } })
    renderApp('/id/500')
    await screen.findByText('first thread')

    await userEvent.type(screen.getByPlaceholderText('Content'), 'my reply')
    await userEvent.click(screen.getByText('Add'))

    await waitFor(() => expect(backend.gets('/id/500/9300812')).toHaveLength(2))
    expect(backend.posts('/id/500')[0].form).toEqual({
      node_name: '',
      node_content: 'my reply',
      template_id: '4',
      node_parent: '500',
      event: 'add',
      anticsrf: 'test-anticsrf',
    })
  })

  it('brings back an unsent reply after a reload, only under its own node', async () => {
    mockBackend({
      nodes: { '500': forum(), '600': nodeResponse({ node_id: '600', node_name: 'Other' }) },
    })
    const first = renderApp('/id/500')
    await screen.findByText('first thread')
    await userEvent.type(screen.getByPlaceholderText('Title'), 'my title')
    await userEvent.type(screen.getByPlaceholderText('Content'), 'unsent reply')
    first.unmount()

    renderApp('/id/600')
    expect(await screen.findByPlaceholderText('Content')).toHaveValue('')

    navigateTo('/id/500')
    await screen.findByText('first thread')
    expect(screen.getByPlaceholderText('Title')).toHaveValue('my title')
    expect(screen.getByPlaceholderText('Content')).toHaveValue('unsent reply')
  })

  it('does not bring back an unsent reply older than 15 minutes', async () => {
    mockBackend({ nodes: { '500': forum() } })
    const first = renderApp('/id/500')
    await screen.findByText('first thread')
    await userEvent.type(screen.getByPlaceholderText('Content'), 'unsent reply')
    first.unmount()

    const later = Date.now() + 15 * 60 * 1000
    const now = jest.spyOn(Date, 'now').mockReturnValue(later)
    renderApp('/id/500')
    await screen.findByText('first thread')

    expect(screen.getByPlaceholderText('Content')).toHaveValue('')
    expect(localStorage.getItem('kymono.replyDrafts')).toBeNull()
    now.mockRestore()
  })

  it('forgets the draft once the reply is sent', async () => {
    const backend = mockBackend({ nodes: { '500': forum() } })
    const first = renderApp('/id/500')
    await screen.findByText('first thread')
    await userEvent.type(screen.getByPlaceholderText('Content'), 'my reply')
    expect(localStorage.getItem('kymono.replyDrafts')).toContain('my reply')

    await userEvent.click(screen.getByText('Add'))
    await waitFor(() => expect(backend.gets('/id/500/9300812')).toHaveLength(2))
    expect(localStorage.getItem('kymono.replyDrafts')).toBeNull()
    first.unmount()

    renderApp('/id/500')
    await screen.findByText('first thread')
    expect(screen.getByPlaceholderText('Content')).toHaveValue('')
  })

  it('keeps the draft when sending the reply fails', async () => {
    const backend = mockBackend({ nodes: { '500': forum() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    backend.on('/id/500', () => Promise.reject<MockResponse>(new Error('offline')))

    await userEvent.type(screen.getByPlaceholderText('Content'), 'my reply')
    await userEvent.click(screen.getByText('Add'))

    expect(await screen.findByText('offline')).toBeInTheDocument()
    expect(localStorage.getItem('kymono.replyDrafts')).toContain('my reply')
  })

  it('shows the read-only notice instead of the reply form without write permission', async () => {
    mockBackend({ nodes: { '500': nodeResponse({}, [], { canWrite: false }) } })
    renderApp('/id/500')

    expect(await screen.findByText('prava nie sa')).toBeInTheDocument()
    expect(screen.queryByPlaceholderText('Content')).not.toBeInTheDocument()
  })

  it('reports a node the user may not see', async () => {
    mockBackend()
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    renderApp('/id/999')

    expect(await screen.findByText(/don't have permissions/)).toBeInTheDocument()
    spy.mockRestore()
  })

  it('navigates in-app when a kyberia link inside content is clicked', async () => {
    mockBackend({
      nodes: {
        '500': nodeResponse({
          node_content: '<a href="https://kyberia.sk/id/777">go</a>',
          template_id: '4',
        }),
        '777': nodeResponse({ node_id: '777', node_name: 'Target', template_id: '3' }),
      },
    })
    renderApp('/id/500')

    await userEvent.click(await screen.findByText('go'))

    expect(await screen.findByRole('heading', { name: 'Target' })).toBeInTheDocument()
  })

  it('filters a list of children by name, without regard to case or accents', async () => {
    mockBackend({
      nodes: {
        '500': nodeResponse(
          { node_name: 'A shelf', template_id: '2' },
          ['Čaj a káva', 'caje', 'Pivo'].map((node_name) => ({ node_name }))
        ),
      },
    })
    renderApp('/id/500')
    await screen.findByText('Pivo')
    const listed = () =>
      Array.from(document.querySelectorAll('.node-child-name')).map((a) => a.textContent)

    await userEvent.type(screen.getByPlaceholderText('Filter...'), 'CAJ ')
    expect(listed()).toEqual(['Čaj a káva', 'caje'])

    await userEvent.clear(screen.getByPlaceholderText('Filter...'))
    await userEvent.type(screen.getByPlaceholderText('Filter...'), 'káv')
    expect(listed()).toEqual(['Čaj a káva'])
  })

  it('keeps the thread on screen while it reloads after a reply', async () => {
    const backend = mockBackend({ nodes: { '500': forum() } })
    renderApp('/id/500')
    await screen.findByText('first thread')
    const reload = deferred<MockResponse>()
    backend.on('/id/500/9300812', () => reload.promise)

    await userEvent.type(screen.getByPlaceholderText('Content'), 'my reply')
    await userEvent.click(screen.getByText('Add'))
    await waitFor(() => expect(backend.gets('/id/500/9300812')).toHaveLength(2))

    // Still reloading: nothing was swapped for a spinner
    expect(screen.getByText('first thread')).toBeInTheDocument()

    const updated = forum()
    updated.children.push(rawChild({ node_id: '504', node_content: 'my reply' }))
    await act(async () => reload.resolve({ body: jsonScript('kymono.node', updated) }))

    expect(await screen.findByText('my reply')).toBeInTheDocument()
    expect(screen.getByPlaceholderText('Content')).toHaveValue('')
  })

  it('does not let a slow response for the previous node replace the current one', async () => {
    const backend = mockBackend()
    const slow = deferred<MockResponse>()
    backend.on('/id/1/9300812', () => slow.promise)
    backend.data.nodes['2'] = nodeResponse({ node_id: '2', node_name: 'Second node' })
    renderApp('/id/1')

    navigateTo('/id/2')
    expect(await screen.findByRole('heading', { name: 'Second node' })).toBeInTheDocument()

    // The response for /id/1 arrives only now, after the user has moved on.
    await act(async () => {
      slow.resolve({
        body: jsonScript('kymono.node', nodeResponse({ node_id: '1', node_name: 'First node' })),
      })
      await new Promise((r) => setTimeout(r, 20))
    })

    expect(screen.getByRole('heading', { name: 'Second node' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'First node' })).not.toBeInTheDocument()
  })

  describe('by pages', () => {
    const NODE_PATH = '/id/500/9300812'
    const shown = () =>
      Array.from(document.querySelectorAll('.node-comments .comment')).map((el) => el.id.slice(8))
    const nextPage = () => screen.getByRole('button', { name: 'load next page' })

    // The second page starts in the middle of the first thread
    const paged = () =>
      nodeResponse(
        { node_id: '500', node_name: 'Long forum' },
        [
          { node_id: '501' },
          { node_id: '502', node_parent: '501', depth: 16 },
          { node_id: '503', node_parent: '501', depth: 16, node_created: '2026-03-06 10:00:00' },
          { node_id: '504' },
          { node_id: '505' },
        ],
        { listing_amount: 2 }
      )

    it('loads the next page under the first, joining a thread cut between them', async () => {
      const backend = mockBackend({ nodes: { '500': paged() } })
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Long forum' })
      expect(shown()).toEqual(['501', '502'])

      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toEqual(['501', '502', '503', '504']))
      const joined = document.getElementById('comment-503')!
      expect(joined).not.toHaveClass('comment-orphan')
      expect(joined.style.marginLeft).toBe(document.getElementById('comment-502')!.style.marginLeft)
      // New since the visit before, though the first page was a visit already
      expect(within(joined).getByText('NEW')).toBeInTheDocument()
      expect(screen.getAllByText('NEW')).toHaveLength(1)

      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toHaveLength(5))
      expect(screen.queryByRole('button', { name: 'load next page' })).not.toBeInTheDocument()
      expect(backend.posts(NODE_PATH).map((r) => r.form)).toEqual([
        { get_children_offset: '2' },
        { get_children_offset: '4' },
      ])
    })

    it('reveals what is loaded first, and asks for a page by its button only', async () => {
      // jsdom is always at the end of the page: all that scrolling may reveal is revealed
      setStoredConfig({
        'node.progressiveComments': true,
        'node.autoLoadCommentsOnScroll': true,
      })
      const node = paged()
      node.listing_amount = 4
      const backend = mockBackend({ nodes: { '500': node } })
      renderApp('/id/500')
      await waitFor(() => expect(shown()).toEqual(['501', '502', '503', '504']))
      await act(async () => {
        await new Promise((r) => setTimeout(r, 50))
      })
      expect(backend.posts(NODE_PATH)).toHaveLength(0)

      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toHaveLength(5))
    })

    it('shows something of a page right away where comments are shown by batches', async () => {
      setStoredConfig({
        'node.progressiveComments': true,
        'node.autoLoadCommentsOnScroll': false,
      })
      const node = paged()
      node.listing_amount = 3
      mockBackend({ nodes: { '500': node } })
      renderApp('/id/500')
      await waitFor(() => expect(shown()).toEqual(['501', '502', '503']))

      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toEqual(['501', '502', '503', '504']))
      expect(screen.getByRole('button', { name: /display next 1/ })).toBeInTheDocument()
    })

    it('keeps the later pages after a reply, with what the reply pushed off the first', async () => {
      const backend = mockBackend({ nodes: { '500': paged() } })
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Long forum' })
      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toHaveLength(4))

      backend.data.nodes['500'].children.unshift(rawChild({ node_id: '510' }))
      await userEvent.type(screen.getByPlaceholderText('Content'), 'mine')
      await userEvent.click(screen.getByText('Add'))

      await waitFor(() => expect(shown()).toEqual(['510', '501', '502', '503', '504']))
      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toEqual(['510', '501', '502', '503', '504', '505']))
    })

    it('finds the pages again on the way back, asking for the first alone', async () => {
      const backend = mockBackend({
        nodes: { '500': paged(), '600': nodeResponse({ node_id: '600', node_name: 'Elsewhere' }) },
      })
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Long forum' })
      await userEvent.click(nextPage())
      await waitFor(() => expect(shown()).toHaveLength(4))

      navigateTo('/id/600')
      await screen.findByRole('heading', { name: 'Elsewhere' })
      expect(shown()).toEqual([])
      act(() => window.history.back())

      await waitFor(() => expect(shown()).toEqual(['501', '502', '503', '504']))
      expect(backend.posts(NODE_PATH)).toHaveLength(1)
    })

    it('keeps what is there when a page fails, and tries again when asked', async () => {
      const error = jest.spyOn(console, 'error').mockImplementation(() => {})
      const backend = mockBackend({ nodes: { '500': paged() } })
      let fail = true
      backend.on(NODE_PATH, (req) => (req.method === 'POST' && fail ? { status: 500 } : undefined))
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Long forum' })

      await userEvent.click(nextPage())
      const retry = await screen.findByRole('button', { name: 'Retry' })
      expect(shown()).toEqual(['501', '502'])
      fail = false
      await userEvent.click(retry)
      await waitFor(() => expect(shown()).toHaveLength(4))
      error.mockRestore()
    })

    it('lists children in the order of the server, a page under another', async () => {
      const names = ['Zoo', 'Attic', 'Books', 'Aardvark']
      mockBackend({
        nodes: {
          '500': nodeResponse(
            { node_name: 'A shelf', template_id: '2' },
            names.map((node_name) => ({ node_name })),
            { listing_amount: 3 }
          ),
        },
      })
      renderApp('/id/500')
      await screen.findByText('Zoo')
      const listed = () =>
        Array.from(document.querySelectorAll('.node-child-name')).map((a) => a.textContent)
      expect(listed()).toEqual(names.slice(0, 3))

      await userEvent.click(nextPage())
      await waitFor(() => expect(listed()).toEqual(names))
    })
  })
})
