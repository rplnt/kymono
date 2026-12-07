import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawChild } from '@/test/fixtures'
import { navigateTo, renderApp, setStoredConfig } from '@/test/render'

const NODE_PATH = '/id/500/9300812'

// A forum with two threads and a reply; zuzka wrote 501 and 504
const forum = () =>
  nodeResponse({ node_id: '500', node_name: 'Winter cycling', template_id: '3' }, [
    { node_id: '501', node_name: 'studded tyres?', node_content: 'worth it?', login: 'zuzka' },
    {
      node_id: '502',
      node_parent: '501',
      node_name: 're: studded tyres?',
      node_content: 'front only',
      login: 'mrkva',
      depth: 16,
    },
    { node_id: '503', node_name: 'lights', node_content: 'charge them', login: 'kapor' },
    {
      node_id: '504',
      node_name: 'salt',
      node_content: 'wax, and wide <b>Tyres</b>',
      login: 'zuzka',
    },
  ])

/** Ids of the comments on screen, in order. */
const shown = () =>
  Array.from(document.querySelectorAll('.node-comments .comment')).map((el) => el.id)

const everyComment = ['comment-501', 'comment-502', 'comment-503', 'comment-504']

async function openNode() {
  const backend = mockBackend({ nodes: { '500': forum() } })
  renderApp('/id/500')
  await screen.findByRole('heading', { name: 'Winter cycling' })
  return backend
}

const openFilter = () => userEvent.click(screen.getByRole('button', { name: 'Filter comments' }))
const dialog = () => screen.getByRole('dialog', { name: 'Filter comments' })
const field = () => within(dialog()).getByRole('searchbox')

/** Opens the filter, types into it and sends it with the button the modal offers. */
async function filterBy(typed: string, button: string) {
  await openFilter()
  await userEvent.type(field(), typed)
  await userEvent.click(within(dialog()).getByRole('button', { name: button }))
}

describe('Node filter', () => {
  // Show every comment batch up front; jsdom has no layout to drive progressive loading
  beforeEach(() => setStoredConfig({ 'node.progressiveComments': false }))

  it('shows the comments with a text in their title or content in place of the thread', async () => {
    const backend = await openNode()
    expect(shown()).toEqual(everyComment)

    await filterBy('tyres', 'Filter by text')

    await waitFor(() => expect(shown()).toEqual(['comment-501', 'comment-502', 'comment-504']))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getByText('3 found')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'title or content: “tyres”' })).toBeInTheDocument()
    expect(backend.posts(NODE_PATH).map((r) => r.form)).toEqual([
      {
        template_event: 'filter_by',
        search_type: 'title_content',
        node_content: 'tyres',
        anticsrf: 'test-anticsrf',
      },
    ])
  })

  it('shows the matches flat, whatever their place in the thread', async () => {
    await openNode()
    await filterBy('tyres', 'Filter by text')
    await screen.findByText('3 found')

    const reply = document.getElementById('comment-502') as HTMLElement
    expect(reply.style.marginLeft).toBe('0px')
  })

  it('marks the text that was looked for', async () => {
    await openNode()
    await filterBy('tyres', 'Filter by text')
    await screen.findByText('3 found')

    const marked = Array.from(document.querySelectorAll('.node-comments mark'))
    expect(marked.map((m) => m.textContent)).toEqual(['tyres', 'tyres', 'Tyres'])
  })

  it('filters by a user written as @@name@@', async () => {
    const backend = await openNode()

    await filterBy('@@zuzka@@', 'Filter by user')

    await waitFor(() => expect(shown()).toEqual(['comment-501', 'comment-504']))
    expect(screen.getByRole('button', { name: 'user: “zuzka”' })).toBeInTheDocument()
    expect(backend.posts(NODE_PATH)[0].form).toMatchObject({
      search_type: 'user',
      node_content: 'zuzka',
    })
    expect(document.querySelector('.node-comments mark')).toBeNull()
  })

  it('sends on Enter', async () => {
    await openNode()
    await openFilter()

    await userEvent.type(field(), 'lights{Enter}')

    await waitFor(() => expect(shown()).toEqual(['comment-503']))
  })

  it('does not send a name that is still being typed, or a name with text beside it', async () => {
    const backend = await openNode()
    await openFilter()

    await userEvent.type(field(), '@@zuz')
    expect(within(dialog()).getByRole('button', { name: 'Filter by user' })).toBeDisabled()
    expect(screen.queryByText(/one at a time/)).not.toBeInTheDocument()

    await userEvent.type(field(), 'ka@@ tyres{Enter}')
    expect(within(dialog()).getByRole('button', { name: 'Filter' })).toBeDisabled()
    expect(screen.getByText(/one at a time/)).toBeInTheDocument()

    expect(backend.posts(NODE_PATH)).toHaveLength(0)
    expect(shown()).toEqual(everyComment)
  })

  it('closes without filtering on Cancel and on Escape', async () => {
    const backend = await openNode()

    await openFilter()
    await userEvent.type(field(), 'tyres')
    await userEvent.click(within(dialog()).getByRole('button', { name: 'Cancel' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    await openFilter()
    await userEvent.type(field(), 'tyres{Escape}')
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()

    expect(backend.posts(NODE_PATH)).toHaveLength(0)
    expect(shown()).toEqual(everyComment)
  })

  it('brings the thread back on clear, without loading it again', async () => {
    const backend = await openNode()
    await filterBy('tyres', 'Filter by text')
    await screen.findByText('3 found')

    await userEvent.click(screen.getByRole('button', { name: 'clear' }))

    expect(shown()).toEqual(everyComment)
    expect(screen.queryByText('3 found')).not.toBeInTheDocument()
    expect(backend.gets(NODE_PATH)).toHaveLength(1)
  })

  it('opens the filter again from what was looked for, ready to change', async () => {
    await openNode()
    await filterBy('tyres', 'Filter by text')
    await screen.findByText('3 found')

    await userEvent.click(screen.getByRole('button', { name: 'title or content: “tyres”' }))
    expect(field()).toHaveValue('tyres')

    await userEvent.clear(field())
    await userEvent.type(field(), '@@kapor@@{Enter}')
    await waitFor(() => expect(shown()).toEqual(['comment-503']))
  })

  it('says so when nothing is found', async () => {
    await openNode()

    await filterBy('xyz', 'Filter by text')

    expect(await screen.findByText('nothing found')).toBeInTheDocument()
    expect(screen.getByText('0 found')).toBeInTheDocument()
    expect(shown()).toEqual([])
  })

  it('reports a filter that failed and tries again when asked', async () => {
    const backend = await openNode()
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    let fail = true
    backend.on(NODE_PATH, (req) => (req.method === 'POST' && fail ? { status: 500 } : undefined))

    await filterBy('tyres', 'Filter by text')
    expect(await screen.findByText('Failed to fetch: 500')).toBeInTheDocument()
    expect(shown()).toEqual([])

    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(await screen.findByText('3 found')).toBeInTheDocument()
    spy.mockRestore()
  })

  it('still has the filter on when the reader comes back to the node', async () => {
    const backend = await openNode()
    backend.data.nodes['600'] = nodeResponse({ node_id: '600', node_name: 'Elsewhere' })
    await filterBy('@@zuzka@@', 'Filter by user')
    await waitFor(() => expect(shown()).toEqual(['comment-501', 'comment-504']))

    navigateTo('/id/600')
    await screen.findByRole('heading', { name: 'Elsewhere' })
    expect(screen.queryByText('2 found')).not.toBeInTheDocument()

    act(() => window.history.back())

    expect(await screen.findByText('2 found')).toBeInTheDocument()
    expect(shown()).toEqual(['comment-501', 'comment-504'])
  })

  it('looks for the matches again after a reply', async () => {
    const backend = await openNode()
    await filterBy('tyres', 'Filter by text')
    await screen.findByText('3 found')

    backend.data.nodes['500'].children.push(
      rawChild({ node_id: '505', node_name: 'more tyres', node_content: 'mine' })
    )
    await userEvent.type(screen.getByPlaceholderText('Content'), 'mine')
    await userEvent.click(screen.getByText('Add'))

    expect(await screen.findByText('4 found')).toBeInTheDocument()
  })

  it('shows a long list of matches a part at a time', async () => {
    setStoredConfig({ 'node.progressiveComments': true, 'node.autoLoadCommentsOnScroll': false })
    const many = Array.from({ length: 70 }, (_, i) => ({ node_name: `tyres ${i + 1}` }))
    mockBackend({ nodes: { '500': nodeResponse({ node_name: 'Winter cycling' }, many) } })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Winter cycling' })

    await filterBy('tyres', 'Filter by text')

    expect(await screen.findByText('70 found')).toBeInTheDocument()
    expect(shown()).toHaveLength(30)

    await userEvent.click(screen.getByRole('button', { name: 'display next 30 (40 remaining)' }))
    expect(shown()).toHaveLength(60)

    await userEvent.click(screen.getByRole('button', { name: 'display next 10 (10 remaining)' }))
    expect(shown()).toHaveLength(70)
    expect(screen.queryByRole('button', { name: /display next/ })).not.toBeInTheDocument()
  })

  describe('narrowing the matches down', () => {
    const narrow = () => screen.getByRole('searchbox', { name: 'Narrow down the matches' })

    async function filteredByTyres() {
      const backend = await openNode()
      await filterBy('tyres', 'Filter by text')
      await screen.findByText('3 found')
      return backend
    }

    it('keeps the matches that have what is typed above them, without asking again', async () => {
      const backend = await filteredByTyres()

      await userEvent.type(narrow(), 'ZUZKA')
      expect(shown()).toEqual(['comment-501', 'comment-504'])
      expect(screen.getByText('2 of 3 found')).toBeInTheDocument()

      // Every word has to be there, each in the title, the content or the author
      await userEvent.type(narrow(), ' wax')
      expect(shown()).toEqual(['comment-504'])
      expect(screen.getByText('1 of 3 found')).toBeInTheDocument()

      expect(backend.posts(NODE_PATH)).toHaveLength(1)
    })

    it('brings every match back when the field is emptied', async () => {
      await filteredByTyres()
      await userEvent.type(narrow(), 'zuzka')

      await userEvent.clear(narrow())

      expect(shown()).toEqual(['comment-501', 'comment-502', 'comment-504'])
      expect(screen.getByText('3 found')).toBeInTheDocument()
    })

    it('marks the words typed, along with the text the filter looked for', async () => {
      await filteredByTyres()

      await userEvent.type(narrow(), 'wax wide')

      const marked = Array.from(document.querySelectorAll('.node-comments mark'))
      expect(marked.map((m) => m.textContent)).toEqual(['wax', 'wide', 'Tyres'])
    })

    it('says so when nothing is left, and can still be changed', async () => {
      await filteredByTyres()

      await userEvent.type(narrow(), 'qqq')

      expect(screen.getByText('nothing found')).toBeInTheDocument()
      expect(screen.getByText('0 of 3 found')).toBeInTheDocument()
      expect(narrow()).toHaveValue('qqq')
    })

    it('starts over with a new filter', async () => {
      await filteredByTyres()
      await userEvent.type(narrow(), 'mrkva')
      expect(shown()).toEqual(['comment-502'])

      await userEvent.click(screen.getByRole('button', { name: 'title or content: “tyres”' }))
      await userEvent.clear(field())
      await userEvent.type(field(), '@@zuzka@@{Enter}')

      await waitFor(() => expect(shown()).toEqual(['comment-501', 'comment-504']))
      expect(narrow()).toHaveValue('')
    })

    it('is still there when the reader comes back to the node', async () => {
      const backend = await filteredByTyres()
      backend.data.nodes['600'] = nodeResponse({ node_id: '600', node_name: 'Elsewhere' })
      await userEvent.type(narrow(), 'zuzka')

      navigateTo('/id/600')
      await screen.findByRole('heading', { name: 'Elsewhere' })
      act(() => window.history.back())

      expect(await screen.findByText('2 of 3 found')).toBeInTheDocument()
      expect(narrow()).toHaveValue('zuzka')
      expect(shown()).toEqual(['comment-501', 'comment-504'])
    })

    it('is not offered for a single match', async () => {
      await openNode()
      await filterBy('lights', 'Filter by text')
      await screen.findByText('1 found')

      expect(screen.queryByRole('searchbox')).not.toBeInTheDocument()
    })
  })

  it('is not offered where the children are not a thread', async () => {
    mockBackend({
      nodes: {
        '500': nodeResponse({ node_id: '500', node_name: 'A shelf', template_id: '2' }, [{}]),
        '700': nodeResponse({ node_id: '700', node_name: 'somebody', external_link: 'db://user' }),
      },
    })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'A shelf' })
    expect(screen.queryByRole('button', { name: 'Filter comments' })).not.toBeInTheDocument()

    navigateTo('/id/700')
    await screen.findByText('Add Friend')
    expect(screen.queryByRole('button', { name: 'Filter comments' })).not.toBeInTheDocument()
  })
})
