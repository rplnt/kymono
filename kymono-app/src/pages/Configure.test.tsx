import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { deferred, mockBackend } from '@/test/mockBackend'
import type { MockBackend, MockResponse } from '@/test/mockBackend'
import { nodeResponse, rawReply, TEST_USER_ID } from '@/test/fixtures'
import type { RawNode } from '@/utils/parse'
import { navigateTo, renderApp } from '@/test/render'
import { SIDEBAR_LOADED_KEY } from '@/utils/configStorage'

/** A backend with node 500, which the signed-in user created unless told otherwise. */
const backendWith = (node: Partial<RawNode> = {}): MockBackend =>
  mockBackend({
    nodes: {
      '500': nodeResponse({
        node_id: '500',
        node_name: 'Old title',
        node_content: '<b>old</b> content',
        node_creator: TEST_USER_ID,
        ...node,
      }),
    },
  })

const titleField = () => screen.findByLabelText('Title')
const contentField = () => screen.findByLabelText('Content')
const button = (name: string) => screen.getByRole('button', { name })

async function retype(field: HTMLElement, text: string) {
  await userEvent.clear(field)
  await userEvent.type(field, text)
}

describe('Configure page', () => {
  it('shows the title and the content as they are stored', async () => {
    backendWith()
    renderApp('/configure/500')

    expect(await titleField()).toHaveValue('Old title')
    expect(await contentField()).toHaveValue('<b>old</b> content')
  })

  it('offers an update only for a field that was changed', async () => {
    backendWith()
    renderApp('/configure/500')
    const title = await titleField()

    expect(button('Update title')).toBeDisabled()
    expect(button('Update content')).toBeDisabled()

    await userEvent.type(title, '!')

    expect(button('Update title')).toBeEnabled()
    expect(button('Update content')).toBeDisabled()
  })

  it('sends nothing until an update is clicked', async () => {
    const backend = backendWith()
    renderApp('/configure/500')

    await retype(await titleField(), 'New title')
    await retype(await contentField(), 'new content')

    expect(backend.posts()).toHaveLength(0)
  })

  it('updates the title', async () => {
    const backend = backendWith()
    renderApp('/configure/500')
    await retype(await titleField(), 'New title')

    await userEvent.click(button('Update title'))

    expect(await screen.findByText('Updated')).toBeInTheDocument()
    expect(backend.posts('/id/500/')).toHaveLength(1)
    expect(backend.posts('/id/500/')[0].form).toEqual({
      node_name: 'New title',
      event: 'configure_node_name',
      anticsrf: 'test-anticsrf',
    })
    expect(await titleField()).toHaveValue('New title')
    expect(button('Update title')).toBeDisabled()
  })

  it('updates the content', async () => {
    const backend = backendWith()
    renderApp('/configure/500')
    await retype(await contentField(), 'new <i>content</i>')

    await userEvent.click(button('Update content'))

    expect(await screen.findByText('Updated')).toBeInTheDocument()
    expect(backend.posts('/id/500/')[0].form).toEqual({
      node_content: 'new <i>content</i>',
      event: 'configure_content',
      anticsrf: 'test-anticsrf',
    })
    expect(button('Update content')).toBeDisabled()
  })

  it('edits the content with the editor of the add form', async () => {
    backendWith({ node_content: 'old content' })
    renderApp('/configure/500')
    const content = (await contentField()) as HTMLTextAreaElement
    content.setSelectionRange(3, 3)

    await userEvent.click(screen.getByTitle('Insert link'))
    await userEvent.type(screen.getByPlaceholderText('URL'), 'https://example.com')
    await userEvent.click(screen.getByRole('button', { name: 'Insert' }))

    expect(content).toHaveValue('old<a href="https://example.com">https://example.com</a> content')
    expect(button('Update content')).toBeEnabled()
  })

  it('marks the content of a template node as code, like the original form does', async () => {
    const backend = backendWith({ template_id: '14', external_link: 'template://500' })
    renderApp('/configure/500')
    await retype(await contentField(), 'new source')

    await userEvent.click(button('Update content'))

    await screen.findByText('Updated')
    expect(backend.posts('/id/500/')[0].form.code).toBe('yes')
  })

  it('shows what the server stored when that differs from what was sent', async () => {
    const backend = backendWith()
    backend.on('/id/500/', () => {
      backend.data.nodes['500'].node.node_name = 'Cleaned title'
      return { type: 'opaqueredirect' }
    })
    renderApp('/configure/500')
    await retype(await titleField(), 'New <script>title')

    await userEvent.click(button('Update title'))

    expect(await screen.findByText('Updated')).toBeInTheDocument()
    expect(await titleField()).toHaveValue('Cleaned title')
  })

  it('reports an update that the server accepted but did not apply', async () => {
    const backend = backendWith()
    backend.on('/id/500/', () => ({ type: 'opaqueredirect' }))
    renderApp('/configure/500')
    await retype(await titleField(), 'New title')

    await userEvent.click(button('Update title'))

    expect(await screen.findByText('Not updated')).toBeInTheDocument()
    expect(screen.queryByText('Updated')).not.toBeInTheDocument()
    // What was typed is kept, so the update can be tried again
    expect(await titleField()).toHaveValue('New title')
    expect(button('Update title')).toBeEnabled()
  })

  it('reports an update that the server refused', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const backend = backendWith()
    backend.on('/id/500/', () => ({ status: 500 }))
    renderApp('/configure/500')
    await retype(await contentField(), 'new content')

    await userEvent.click(button('Update content'))

    expect(await screen.findByText('Not updated')).toBeInTheDocument()
    expect(await contentField()).toHaveValue('new content')
    error.mockRestore()
  })

  it('removes the result once the field is edited again', async () => {
    backendWith()
    renderApp('/configure/500')
    await retype(await titleField(), 'New title')
    await userEvent.click(button('Update title'))
    await screen.findByText('Updated')

    await userEvent.type(await titleField(), '!')

    expect(screen.queryByText('Updated')).not.toBeInTheDocument()
  })

  it('keeps an unsaved change of the content when the title is updated', async () => {
    backendWith()
    renderApp('/configure/500')
    await retype(await contentField(), 'unsaved content')
    await retype(await titleField(), 'New title')

    await userEvent.click(button('Update title'))

    await screen.findByText('Updated')
    expect(await contentField()).toHaveValue('unsaved content')
    expect(button('Update content')).toBeEnabled()
  })

  it('keeps an unsaved change when the reader leaves and comes back', async () => {
    backendWith()
    renderApp('/configure/500')
    await retype(await contentField(), 'unsaved content')

    navigateTo('/starred')
    await waitFor(() => expect(screen.queryByLabelText('Content')).not.toBeInTheDocument())
    act(() => window.history.back())

    await waitFor(async () => expect(await contentField()).toHaveValue('unsaved content'))
  })

  it('leaves another node usable when it is opened during an update', async () => {
    const backend = backendWith()
    backend.data.nodes['600'] = nodeResponse({
      node_id: '600',
      node_name: 'Other node',
      node_creator: TEST_USER_ID,
    })
    const updated = deferred<MockResponse>()
    backend.on('/id/500/', () => updated.promise)
    renderApp('/configure/500')
    await retype(await titleField(), 'New title')
    await userEvent.click(button('Update title'))

    navigateTo('/configure/600')
    await waitFor(async () => expect(await titleField()).toHaveValue('Other node'))
    await act(async () => updated.resolve({ type: 'opaqueredirect' }))
    await waitFor(() => expect(backend.gets('/id/500/9352953')).toHaveLength(2))

    expect(await titleField()).toHaveValue('Other node')
    expect(await titleField()).toBeEnabled()
    expect(screen.queryByText('Updating...')).not.toBeInTheDocument()
  })

  describe('moving to the bin', () => {
    it('asks first and then moves the node under the bin', async () => {
      const backend = backendWith()
      renderApp('/configure/500')
      await titleField()

      await userEvent.click(button('Move to Recycle Bin'))

      expect(backend.posts()).toHaveLength(0)

      await userEvent.click(button('Set parent to 123456'))

      // The node page opens once the move is confirmed by the server
      expect(await screen.findByRole('heading', { name: 'Old title' })).toBeInTheDocument()
      expect(backend.posts('/id/500/')).toHaveLength(1)
      expect(backend.posts('/id/500/')[0].form).toEqual({
        new_parent: '123456',
        event: 'set_parent',
        anticsrf: 'test-anticsrf',
      })
    })

    it('is called off by a click anywhere else', async () => {
      const backend = backendWith()
      renderApp('/configure/500')
      await userEvent.click(await screen.findByRole('button', { name: 'Move to Recycle Bin' }))

      await userEvent.click(await titleField())

      expect(screen.queryByRole('button', { name: 'Set parent to 123456' })).not.toBeInTheDocument()
      expect(button('Move to Recycle Bin')).toBeInTheDocument()
      expect(backend.posts()).toHaveLength(0)
    })

    it('stays in the view and says so when the node was not moved', async () => {
      const backend = backendWith()
      backend.on('/id/500/', () => ({ type: 'opaqueredirect' }))
      renderApp('/configure/500')
      await userEvent.click(await screen.findByRole('button', { name: 'Move to Recycle Bin' }))

      await userEvent.click(button('Set parent to 123456'))

      expect(await screen.findByText('Not updated')).toBeInTheDocument()
      expect(await titleField()).toBeInTheDocument()
      expect(button('Move to Recycle Bin')).toBeEnabled()
    })

    it('does not open the node when the reader has left in the meantime', async () => {
      const backend = backendWith()
      const moved = deferred<MockResponse>()
      backend.on('/id/500/', () => moved.promise)
      renderApp('/configure/500')
      await userEvent.click(await screen.findByRole('button', { name: 'Move to Recycle Bin' }))
      await userEvent.click(button('Set parent to 123456'))

      navigateTo('/starred')
      await waitFor(() => expect(screen.queryByText('Updating...')).not.toBeInTheDocument())
      backend.data.nodes['500'].node.node_parent = '123456'
      await act(async () => moved.resolve({ type: 'opaqueredirect' }))

      await waitFor(() => expect(backend.gets('/id/500/9352953')).toHaveLength(2))
      expect(window.location.hash).toBe('#/starred')
    })

    it('is not offered for a node that is already there', async () => {
      backendWith({ node_parent: '123456' })
      renderApp('/configure/500')
      await titleField()

      expect(screen.queryByRole('button', { name: 'Move to Recycle Bin' })).not.toBeInTheDocument()
    })

    it("is not offered for the reader's own user node", async () => {
      mockBackend({
        nodes: {
          [TEST_USER_ID]: nodeResponse({ node_id: TEST_USER_ID, node_creator: TEST_USER_ID }),
        },
      })
      renderApp(`/configure/${TEST_USER_ID}`)
      await titleField()

      expect(screen.queryByRole('button', { name: 'Move to Recycle Bin' })).not.toBeInTheDocument()
    })
  })

  describe('permissions', () => {
    it('lets a master change everything', async () => {
      backendWith({ node_creator: '2000', node_permission: 'master' })
      renderApp('/configure/500')

      expect(await titleField()).toBeInTheDocument()
      expect(await contentField()).toBeInTheDocument()
      expect(button('Move to Recycle Bin')).toBeInTheDocument()
    })

    it('lets an op change only the content', async () => {
      backendWith({ node_creator: '2000', node_permission: 'op' })
      renderApp('/configure/500')

      expect(await contentField()).toBeInTheDocument()
      expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Move to Recycle Bin' })).not.toBeInTheDocument()
    })

    it('offers nothing to anybody else', async () => {
      backendWith({ node_creator: '2000' })
      renderApp('/configure/500')

      expect(await screen.findByText('prava nie sa')).toBeInTheDocument()
      expect(screen.queryByLabelText('Title')).not.toBeInTheDocument()
      expect(screen.queryByLabelText('Content')).not.toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Move to Recycle Bin' })).not.toBeInTheDocument()
    })
  })

  describe('sidebar', () => {
    const openSidebar = () => userEvent.click(screen.getByLabelText('Toggle side panel'))
    const sidebar = () => within(document.querySelector('.side-panel') as HTMLElement)

    it('shows the details of the node instead of replies and people', async () => {
      const backend = backendWith({ owner: 'me', node_parent_name: 'Parent node' })
      backend.data.replies = [rawReply({ node_content: 'a reply' })]
      renderApp('/configure/500')
      await titleField()

      await openSidebar()

      expect(sidebar().getByText('Old title')).toBeInTheDocument()
      expect(sidebar().getByText('Parent node')).toHaveAttribute('href', '#/id/400')
      expect(sidebar().queryByText('a reply')).not.toBeInTheDocument()
      // The view is open already
      expect(sidebar().queryByRole('link', { name: 'configure' })).not.toBeInTheDocument()
    })

    it('bookmarks the node from there', async () => {
      const backend = backendWith({ node_bookmark: 'no' })
      renderApp('/configure/500')
      await titleField()
      await openSidebar()

      await userEvent.click(sidebar().getByText('book'))

      expect(await sidebar().findByText('unbook')).toBeInTheDocument()
      expect(backend.posts('/id/500/')[0].form).toEqual({
        event: 'book',
        anticsrf: 'test-anticsrf',
      })
    })

    it('follows an update of the title', async () => {
      backendWith()
      renderApp('/configure/500')
      await retype(await titleField(), 'New title')
      await userEvent.click(button('Update title'))
      await screen.findByText('Updated')

      await openSidebar()

      expect(sidebar().getByText('New title')).toBeInTheDocument()
    })

    it('puts the reply badge on Home, as on a node page', async () => {
      localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00')
      const backend = backendWith()
      backend.data.replies = [rawReply({ node_created: '2026-03-08 12:00:00' })]
      // The replies are asked for with the node: its configuration does not tell them
      renderApp('/id/500')
      await screen.findByRole('heading', { name: 'Old title' })
      navigateTo('/configure/500')
      await titleField()

      await waitFor(() =>
        expect(
          screen.getByTitle('Home').closest('.menu-item')?.querySelector('.menu-badge')
        ).toHaveTextContent('1')
      )
    })
  })

  it('offers a retry when the node cannot be loaded', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => {})
    const backend = backendWith()
    let fail = true
    backend.on('/id/500/9352953', () => (fail ? { status: 500 } : undefined))
    renderApp('/configure/500')

    await screen.findByText('Failed to fetch: 500')
    fail = false
    await userEvent.click(button('Retry'))

    expect(await titleField()).toHaveValue('Old title')
    error.mockRestore()
  })
})
