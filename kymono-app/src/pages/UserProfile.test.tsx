import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, TEST_USER_ID } from '@/test/fixtures'
import type { RawChild, RawNodeResponse } from '@/utils/parse'
import { renderApp, setStoredConfig } from '@/test/render'

// alice's user node with two wall posts; the first one has a reply
const WALL: Partial<RawChild>[] = [
  { node_id: '3001', node_content: 'first post', login: 'bob', node_children_count: '1' },
  { node_id: '3002', node_parent: '3001', node_content: 'reply to bob', depth: 16 },
  { node_id: '3003', node_content: 'second post', login: 'carol' },
]

const profile = (
  children: Partial<RawChild>[] = WALL,
  overrides: Partial<Omit<RawNodeResponse, 'node' | 'children'>> = {}
) =>
  nodeResponse(
    {
      node_id: '3000',
      node_name: 'alice',
      node_content: 'about alice',
      template_id: '7',
      external_link: 'session://user',
    },
    children,
    overrides
  )

const isBefore = (first: Element, second: Element) =>
  Boolean(first.compareDocumentPosition(second) & Node.DOCUMENT_POSITION_FOLLOWING)

describe('User profile', () => {
  it.each([
    { external_link: 'db://user', template_id: '3' },
    { external_link: 'session://user', template_id: '3' },
    { external_link: '', template_id: '7' },
  ])('treats a node with $external_link / template $template_id as a user', async (node) => {
    mockBackend({ nodes: { '3000': nodeResponse({ node_id: '3000', ...node }) } })
    renderApp('/id/3000')

    expect(await screen.findByRole('button', { name: 'Add Friend' })).toBeInTheDocument()
  })

  it('shows the profile text although topics are hidden by default', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    await screen.findByRole('heading', { name: 'alice' })

    expect(screen.getByText('about alice')).toBeInTheDocument()
  })

  it('still hides the profile text when its header is tapped', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')

    await userEvent.click(await screen.findByRole('heading', { name: 'alice' }))

    expect(screen.queryByText('about alice')).not.toBeInTheDocument()
  })

  it('shows the posts made directly on the wall and leaves out replies to them', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')

    expect(await screen.findByText('first post')).toBeInTheDocument()
    expect(screen.getByText('second post')).toBeInTheDocument()
    expect(screen.queryByText('reply to bob')).not.toBeInTheDocument()
  })

  it('links a wall post that has replies to its own page', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    await screen.findByText('first post')

    expect(screen.getByRole('link', { name: '1 reply' })).toHaveAttribute('href', '#/id/3001')
    // The second post has none
    expect(screen.getAllByRole('link', { name: /repl/ })).toHaveLength(1)
  })

  it('sets the wall apart from the profile text with a divider', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    await screen.findByText('first post')

    const divider = screen.getByRole('separator')
    expect(isBefore(screen.getByText('about alice'), divider)).toBe(true)
    expect(isBefore(divider, screen.getByText('first post'))).toBe(true)
  })

  it('has no such divider on a node that is not a user', async () => {
    mockBackend({
      nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }, WALL) },
    })
    renderApp('/id/500')
    await screen.findByText('first post')

    expect(screen.queryByRole('separator')).not.toBeInTheDocument()
  })

  it("puts the reader's own posts first, set apart from the others", async () => {
    const wall: Partial<RawChild>[] = [
      { node_id: '3001', node_content: 'from bob', login: 'bob', node_creator: '2001' },
      { node_id: '3002', node_content: 'mine, older', login: 'me', node_creator: TEST_USER_ID },
      { node_id: '3003', node_content: 'from carol', login: 'carol', node_creator: '2002' },
      { node_id: '3004', node_content: 'mine, newer', login: 'me', node_creator: TEST_USER_ID },
    ]
    mockBackend({ nodes: { '3000': profile(wall) } })
    renderApp('/id/3000')
    await screen.findByText('from bob')

    const posts = Array.from(document.querySelectorAll('.wall-post .comment-content')).map(
      (el) => el.textContent
    )
    expect(posts).toEqual(['mine, older', 'mine, newer', 'from bob', 'from carol'])
    const divider = screen.getByRole('separator', { name: 'Left by others' })
    expect(isBefore(screen.getByText('mine, newer'), divider)).toBe(true)
    expect(isBefore(divider, screen.getByText('from bob'))).toBe(true)
  })

  it("has no such divider when the wall holds only the reader's posts", async () => {
    const mine: Partial<RawChild>[] = [
      { node_id: '3002', node_content: 'mine', login: 'me', node_creator: TEST_USER_ID },
    ]
    mockBackend({ nodes: { '3000': profile(mine) } })
    renderApp('/id/3000')
    await screen.findByText('mine')
    expect(screen.queryByRole('separator', { name: 'Left by others' })).not.toBeInTheDocument()
  })

  it('has no thread controls on wall posts', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')

    // In a thread, tapping the author line collapses the comment
    await userEvent.click((await screen.findByText('bob')).closest('.comment-header') as Element)

    expect(screen.getByText('first post')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'prev' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'next' })).not.toBeInTheDocument()
  })

  it('puts the form after the wall', async () => {
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    await screen.findByText('second post')

    expect(isBefore(screen.getByText('second post'), screen.getByPlaceholderText('Content'))).toBe(
      true
    )
  })

  it('adds a friend with a friend node under the user and reloads the wall', async () => {
    const backend = mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    await screen.findByText('first post')

    await userEvent.type(screen.getByPlaceholderText('Title'), 'hi')
    await userEvent.type(screen.getByPlaceholderText('Content'), 'hello alice')
    await userEvent.click(screen.getByRole('button', { name: 'Add Friend' }))

    await waitFor(() => expect(backend.gets('/id/3000/9300812')).toHaveLength(2))
    expect(backend.posts('/id/3000')).toHaveLength(1)
    expect(backend.posts('/id/3000')[0].form).toEqual({
      node_name: 'hi',
      node_content: 'hello alice',
      template_id: '8',
      external_link: 'session://friend',
      node_parent: '3000',
      event: 'add',
      anticsrf: 'test-anticsrf',
    })
  })

  it('does not add a friend from an empty form', async () => {
    const backend = mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    const button = await screen.findByRole('button', { name: 'Add Friend' })

    expect(button).toBeDisabled()
    await userEvent.click(button)

    expect(backend.posts()).toHaveLength(0)
  })

  it('shows the read-only notice after the wall without write permission', async () => {
    mockBackend({ nodes: { '3000': profile(WALL, { canWrite: false }) } })
    renderApp('/id/3000')
    await screen.findByText('second post')

    expect(isBefore(screen.getByText('second post'), screen.getByText('prava nie sa'))).toBe(true)
    expect(screen.queryByPlaceholderText('Content')).not.toBeInTheDocument()
  })

  it('shows the whole wall at once even when progressive display is on', async () => {
    setStoredConfig({ 'node.progressiveComments': true, 'node.autoLoadCommentsOnScroll': false })
    mockBackend({ nodes: { '3000': profile() } })
    renderApp('/id/3000')
    await screen.findByText('first post')

    expect(screen.getByText('second post')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /display next/ })).not.toBeInTheDocument()
  })

  it('loads a further page of the wall before the form', async () => {
    const posts = [1, 2, 3].map((n) => ({ node_content: `post ${n}` }))
    mockBackend({
      nodes: {
        '500': nodeResponse({ node_name: 'somebody', template_id: '7' }, posts, {
          listing_amount: 2,
        }),
      },
    })
    renderApp('/id/500')
    await screen.findByText('post 2')
    expect(screen.queryByText('post 3')).not.toBeInTheDocument()

    const button = screen.getByRole('button', { name: 'load next page' })
    const form = screen.getByPlaceholderText('Content')
    expect(button.compareDocumentPosition(form) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await userEvent.click(button)
    expect(await screen.findByText('post 3')).toBeInTheDocument()
  })
})
