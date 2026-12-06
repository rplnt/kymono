import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawBookmarkCategory } from '@/test/fixtures'
import { renderApp } from '@/test/render'

const child = (id: string, name: string, extra = {}) => ({
  id,
  name,
  unread: 0,
  hasDescendants: false,
  lastVisit: '2026-03-05 10:00:00',
  ...extra,
})

const bookmarks = () => [
  rawBookmarkCategory({
    id: '300',
    name: 'Music',
    children: [child('501', 'Jazz 2024'), child('502', 'Čierna <b>diera</b>', { unread: '3' })],
  }),
  rawBookmarkCategory({ id: '301', name: 'Code', children: [child('503', 'React hooks')] }),
]

describe('Bookmarks page', () => {
  it('lists bookmarks by category with unread counts', async () => {
    mockBackend({ bookmarks: bookmarks() })
    renderApp('/bookmarks')

    expect(await screen.findByText('Music')).toBeInTheDocument()
    expect(screen.getByText('Jazz 2024')).toBeInTheDocument()
    expect(screen.getByText('3')).toHaveClass('book-unread-count')
  })

  it('links bookmarks with hash URLs so they also open in a new tab', async () => {
    mockBackend({ bookmarks: bookmarks() })
    renderApp('/bookmarks')

    expect((await screen.findByText('Jazz 2024')).closest('a')).toHaveAttribute('href', '#/id/501')
  })

  it('opens a bookmark inside the app', async () => {
    mockBackend({
      bookmarks: bookmarks(),
      nodes: { '503': nodeResponse({ node_id: '503', node_name: 'React hooks' }) },
    })
    renderApp('/bookmarks')

    await userEvent.click(await screen.findByText('React hooks'))

    expect(await screen.findByRole('heading', { name: 'React hooks' })).toBeInTheDocument()
  })

  it('filters by word prefix, ignoring diacritics', async () => {
    mockBackend({ bookmarks: bookmarks() })
    renderApp('/bookmarks')
    await screen.findByText('Jazz 2024')

    await userEvent.type(screen.getByPlaceholderText('Filter Bookmarks'), 'cier')

    expect(screen.getByText('diera')).toBeInTheDocument()
    expect(screen.queryByText('Jazz 2024')).not.toBeInTheDocument()
    expect(screen.queryByText('Code')).not.toBeInTheDocument()
  })

  it('finds bookmarks by a number in the name', async () => {
    mockBackend({ bookmarks: bookmarks() })
    renderApp('/bookmarks')
    await screen.findByText('Jazz 2024')

    await userEvent.type(screen.getByPlaceholderText('Filter Bookmarks'), '2024')

    expect(screen.getByText('Jazz 2024')).toBeInTheDocument()
    expect(screen.queryByText('React hooks')).not.toBeInTheDocument()
  })

  it('remembers the NEW filter between visits', async () => {
    mockBackend({ bookmarks: bookmarks() })
    const first = renderApp('/bookmarks')
    await screen.findByText('Jazz 2024')

    // Both filter buttons start as ALL; the first one is the NEW/ALL toggle
    await userEvent.click(screen.getAllByText('ALL', { selector: '.btn-filter' })[0])
    expect(screen.queryByText('Jazz 2024')).not.toBeInTheDocument()
    expect(screen.getByText('diera')).toBeInTheDocument()

    first.unmount()
    renderApp('/bookmarks')
    await screen.findByText('diera')
    expect(screen.queryByText('Jazz 2024')).not.toBeInTheDocument()
  })
})
