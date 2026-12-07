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
})
