import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawMail, rawPerson, TEST_USER_ID } from '@/test/fixtures'
import { renderApp, setStoredConfig } from '@/test/render'
import { config } from '@/config'

const NODE_PATH = '/id/500/9300812'
const PEOPLE_PATH = `${config.base}${config.templates.people}`

// A forum by "author": zuzka wrote twice in it, mrkva and kapor once
const forum = () =>
  nodeResponse({ node_id: '500', node_name: 'Winter cycling', template_id: '3' }, [
    { node_id: '501', node_content: 'studded tyres?', node_creator: '2002', login: 'mrkva' },
    { node_id: '502', node_content: 'front only', node_creator: '2001', login: 'zuzka' },
    { node_id: '503', node_content: 'lights', node_creator: '2003', login: 'kapor' },
    { node_id: '504', node_content: 'salt', node_creator: '2001', login: 'zuzka' },
  ])

// Online: a friend who did not write in the node, one who did, and one more
const online = () => [
  rawPerson({ userId: '3001', login: 'zuzana', friend: true }),
  rawPerson({ userId: '2003', login: 'kapor' }),
  rawPerson({ userId: '3002', login: 'azuz' }),
]

async function openNode() {
  const backend = mockBackend({ nodes: { '500': forum() }, people: online() })
  renderApp('/id/500')
  await screen.findByRole('heading', { name: 'Winter cycling' })
  return backend
}

/** The logins offered, in order; none while nothing is offered. */
const offered = () => screen.queryAllByRole('option').map((option) => option.textContent)
const marked = () => screen.getByRole('option', { selected: true }).textContent

describe('User suggestions', () => {
  // Show every comment batch up front; jsdom has no layout to drive progressive loading
  beforeEach(() => setStoredConfig({ 'node.progressiveComments': false }))

  describe('in the filter of a node', () => {
    const dialog = () => screen.getByRole('dialog', { name: 'Filter comments' })
    const field = () => within(dialog()).getByRole<HTMLInputElement>('searchbox')

    async function openFilter() {
      const backend = await openNode()
      await userEvent.click(screen.getByRole('button', { name: 'Filter comments' }))
      return backend
    }

    it('asks for the people online only once @@ is typed', async () => {
      const backend = await openFilter()
      await userEvent.type(field(), 'zu')
      expect(offered()).toEqual([])
      expect(backend.gets(PEOPLE_PATH)).toHaveLength(0)

      await userEvent.clear(field())
      await userEvent.type(field(), '@@')

      await waitFor(() => expect(backend.gets(PEOPLE_PATH)).toHaveLength(1))
    })

    it('offers who wrote in the node, then who is online, each once', async () => {
      await openFilter()

      await userEvent.type(field(), '@@')

      await waitFor(() =>
        expect(offered()).toEqual(['author', 'zuzka', 'mrkva', 'kapor', 'zuzana', 'azuz'])
      )
      expect(marked()).toBe('author')
    })

    it('narrows the offer as the name is typed', async () => {
      await openFilter()

      await userEvent.type(field(), '@@zu')
      await waitFor(() => expect(offered()).toEqual(['zuzka', 'zuzana', 'azuz']))

      await userEvent.type(field(), 'zk')
      expect(offered()).toEqual(['zuzka'])

      await userEvent.type(field(), 'x')
      expect(offered()).toEqual([])
    })

    it('fills in the first user on Enter without sending the filter', async () => {
      const backend = await openFilter()
      await userEvent.type(field(), '@@zu')
      await waitFor(() => expect(offered()).toHaveLength(3))

      await userEvent.keyboard('{Enter}')

      expect(field()).toHaveValue('@@zuzka@@')
      expect(offered()).toEqual([])
      expect(within(dialog()).getByRole('button', { name: 'Filter by user' })).toBeEnabled()
      expect(backend.posts(NODE_PATH)).toHaveLength(0)

      await userEvent.keyboard('{Enter}')

      await waitFor(() => expect(backend.posts(NODE_PATH)).toHaveLength(1))
      expect(backend.posts(NODE_PATH)[0].form).toMatchObject({ node_content: 'zuzka' })
    })

    it('fills in another user picked with the arrows', async () => {
      await openFilter()
      await userEvent.type(field(), '@@zu')
      await waitFor(() => expect(offered()).toHaveLength(3))

      await userEvent.keyboard('{ArrowDown}')
      expect(marked()).toBe('zuzana')
      await userEvent.keyboard('{ArrowDown}{ArrowDown}{ArrowUp}')
      expect(marked()).toBe('azuz')
      await userEvent.keyboard('{Tab}')

      expect(field()).toHaveValue('@@azuz@@')
      expect(field()).toHaveFocus()
    })

    it('fills in a user that is clicked, and keeps the field focused', async () => {
      await openFilter()
      await userEvent.type(field(), '@@zu')

      await userEvent.click(await screen.findByRole('option', { name: 'zuzana' }))

      expect(field()).toHaveValue('@@zuzana@@')
      expect(field()).toHaveFocus()
      expect(dialog()).toBeInTheDocument()
    })

    it('puts the offer away on Escape, and closes the filter on the next one', async () => {
      await openFilter()
      await userEvent.type(field(), '@@zu')
      await waitFor(() => expect(offered()).toHaveLength(3))

      await userEvent.keyboard('{Escape}')
      expect(offered()).toEqual([])
      expect(dialog()).toBeInTheDocument()

      // Away for this name, however it is typed on
      await userEvent.type(field(), 'z')
      expect(offered()).toEqual([])

      await userEvent.keyboard('{Escape}')
      expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    })

    it('lets a name be typed out and closed by hand', async () => {
      const backend = await openFilter()

      await userEvent.type(field(), '@@nobody@@{Enter}')

      await waitFor(() => expect(backend.posts(NODE_PATH)).toHaveLength(1))
      expect(backend.posts(NODE_PATH)[0].form).toMatchObject({ node_content: 'nobody' })
    })

    it('offers no one for a name with text beside it, which is not filtered by', async () => {
      const backend = await openFilter()

      await userEvent.type(field(), 'tyres @@zu')

      expect(offered()).toEqual([])
      expect(backend.gets(PEOPLE_PATH)).toHaveLength(0)
    })

    it('still offers who wrote in the node when the people online cannot be loaded', async () => {
      const backend = await openFilter()
      backend.on(PEOPLE_PATH, () => ({ status: 500 }))

      await userEvent.type(field(), '@@zu')

      await waitFor(() => expect(backend.gets(PEOPLE_PATH)).toHaveLength(1))
      expect(offered()).toEqual(['zuzka'])
    })
  })

  describe('in a reply', () => {
    const content = () => screen.getByPlaceholderText<HTMLTextAreaElement>('Content')

    it('asks for the people online only once @@ is typed', async () => {
      const backend = await openNode()

      await userEvent.type(content(), 'hi @')
      expect(backend.gets(PEOPLE_PATH)).toHaveLength(0)

      await userEvent.type(content(), '@')
      await waitFor(() => expect(backend.gets(PEOPLE_PATH)).toHaveLength(1))
    })

    it('finishes the name on Enter and lets the reply go on behind it', async () => {
      await openNode()

      await userEvent.type(content(), 'hi @@kap')
      await waitFor(() => expect(offered()).toEqual(['kapor']))
      await userEvent.keyboard('{Enter}')

      expect(content()).toHaveValue('hi @@kapor@@')
      expect(offered()).toEqual([])

      await userEvent.keyboard(', how are the lights?')
      expect(content()).toHaveValue('hi @@kapor@@, how are the lights?')
      expect(localStorage.getItem('kymono.replyDrafts')).toContain('@@kapor@@, how')
    })

    it('finishes a name in the middle of the text and leaves the caret behind it', async () => {
      await openNode()
      await userEvent.type(content(), 'hello there')

      await userEvent.type(content(), '@@mr', { initialSelectionStart: 6, initialSelectionEnd: 6 })
      expect(offered()).toEqual(['mrkva'])
      await userEvent.click(screen.getByRole('option', { name: 'mrkva' }))

      expect(content()).toHaveValue('hello @@mrkva@@there')
      expect(content()).toHaveFocus()
      expect(content().selectionStart).toBe(15)
      expect(content().selectionEnd).toBe(15)
    })

    it('offers users again when the caret comes back into a name', async () => {
      await openNode()
      await userEvent.type(content(), '@@zu and more')
      expect(offered()).toEqual([])

      await userEvent.type(content(), 'z', { initialSelectionStart: 4, initialSelectionEnd: 4 })

      await waitFor(() => expect(offered()).toEqual(['zuzka', 'zuzana', 'azuz']))
    })

    it('leaves Enter alone while no one is offered', async () => {
      await openNode()

      await userEvent.type(content(), '@@nobody{Enter}next @@kapor@@{Enter}line')

      expect(content()).toHaveValue('@@nobody\nnext @@kapor@@\nline')
    })

    it('puts the offer away when the reply loses the focus', async () => {
      await openNode()
      await userEvent.type(content(), '@@zu')
      await waitFor(() => expect(offered()).toHaveLength(3))

      await userEvent.click(screen.getByPlaceholderText('Title'))

      expect(offered()).toEqual([])
    })
  })

  it('offers no one where a node is edited', async () => {
    const backend = mockBackend({
      nodes: { '500': nodeResponse({ node_id: '500', node_creator: TEST_USER_ID }) },
      people: online(),
    })
    renderApp('/configure/500')

    await userEvent.type(await screen.findByLabelText('Content'), ' @@zu')

    expect(offered()).toEqual([])
    expect(backend.gets(PEOPLE_PATH)).toHaveLength(0)
  })

  describe('where someone to write to is looked for', () => {
    it('offers the people online and those written with before, and opens the one picked', async () => {
      mockBackend({
        people: online(),
        mail: [
          rawMail({ mail_from: '4000', mail_from_name: 'Zuzi', mail_to: TEST_USER_ID }),
          rawMail({ mail_from: '3001', mail_from_name: 'zuzana', mail_to: TEST_USER_ID }),
        ],
      })
      renderApp('/mail')
      await userEvent.click(await screen.findByRole('button', { name: 'new mail' }))

      await userEvent.type(screen.getByPlaceholderText(/Search by login|Loading people/), 'zu')

      await waitFor(() => expect(offered()).toEqual(['zuzana', 'Zuzi', 'azuz']))

      await userEvent.click(screen.getByRole('option', { name: 'Zuzi' }))
      expect(await screen.findByPlaceholderText('Write a message...')).toBeInTheDocument()
      expect(document.querySelector('.conv-header-name')).toHaveTextContent('Zuzi')
    })

    it('offers a user by a number typed as their id', async () => {
      mockBackend({ people: online() })
      renderApp('/mail')
      await userEvent.click(await screen.findByRole('button', { name: 'new mail' }))

      await userEvent.type(screen.getByPlaceholderText(/Search by login|Loading people/), '777')

      expect(offered()).toEqual(['user #777'])
    })
  })
})
