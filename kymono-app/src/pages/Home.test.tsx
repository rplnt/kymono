import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { rawBookmarkCategory, rawLastKItem, rawPerson, rawSubmission } from '@/test/fixtures'
import { renderApp, setHostPage, setStoredConfig } from '@/test/render'
import { config } from '@/config'

const path = (template: keyof typeof config.templates) =>
  `${config.base}${config.templates[template]}`

const moduleBox = (title: string) => screen.getByText(title).closest('.home-module') as HTMLElement

const people = (nodeId: string, name: string, count: number, firstUser: number) =>
  Array.from({ length: count }, (_, i) =>
    rawPerson({ id: nodeId, name, userId: String(firstUser + i), login: `u${firstUser + i}` })
  )

describe('Home page', () => {
  const mpnNames = () =>
    Array.from(moduleBox('most.populated.nodes').querySelectorAll('.mpn-link')).map(
      (el) => el.textContent
    )
  const solos = (count: number, firstId: number) =>
    Array.from(
      { length: count },
      (_, i) => people(String(firstId + i), `Solo${firstId + i}`, 1, firstId + i)[0]
    )

  it('shows the most populated nodes in the order the server lists them', async () => {
    mockBackend({
      people: [
        ...people('401', 'Quiet', 1, 10),
        ...people('402', 'Busy', 3, 20),
        ...people('403', 'Mid', 2, 30),
      ],
    })
    renderApp('/home')
    await screen.findByText('Busy')

    expect(mpnNames()).toEqual(['Quiet', 'Busy', 'Mid'])
    expect(screen.getByText('Busy')).toHaveAttribute('title', 'Busy (3)')
  })

  it('shows at most ten single-user nodes after the last shared one', async () => {
    mockBackend({ people: [...people('402', 'Busy', 2, 20), ...solos(14, 500)] })
    renderApp('/home')
    await screen.findByText('Busy')

    expect(mpnNames()).toHaveLength(11)
  })

  it('keeps every node listed before the last shared one', async () => {
    mockBackend({
      people: [...solos(12, 500), ...people('402', 'Busy', 2, 20), ...solos(3, 600)],
    })
    renderApp('/home')
    await screen.findByText('Busy')

    expect(mpnNames()).toHaveLength(16)
    expect(mpnNames()[12]).toBe('Busy')
  })

  it('lists bookmarks with unread replies first in quick bookmarks', async () => {
    const recently = new Date(Date.now() - 3600_000)
    const pad = (n: number) => String(n).padStart(2, '0')
    const lastVisit = `${recently.getFullYear()}-${pad(recently.getMonth() + 1)}-${pad(recently.getDate())} ${pad(recently.getHours())}:${pad(recently.getMinutes())}:00`
    mockBackend({
      bookmarks: [
        rawBookmarkCategory({
          children: [
            { id: '501', name: 'Read already', unread: 0, hasDescendants: false, lastVisit },
            { id: '502', name: 'Has unread', unread: '4', hasDescendants: false, lastVisit },
            {
              id: '503',
              name: 'Ancient',
              unread: '9',
              hasDescendants: false,
              lastVisit: '2001-01-01 00:00:00',
            },
          ],
        }),
      ],
    })
    renderApp('/home')
    await screen.findByText('Has unread')

    const names = Array.from(moduleBox('quick.bookmarks').querySelectorAll('.book-name')).map(
      (el) => el.textContent
    )
    expect(names).toEqual(['Has unread', 'Read already'])
  })

  it('shows only friends in friends.submissions and groups busy parents in hot.nodes', async () => {
    setHostPage({ friends: ['2001'] })
    mockBackend({
      submissions: [
        rawSubmission({
          node_id: '901',
          node_name: 'from a friend',
          node_creator: '2001',
          node_parent: '410',
          parent_name: 'Hot place',
        }),
        rawSubmission({
          node_id: '902',
          node_name: 'from a stranger',
          node_creator: '2002',
          node_parent: '410',
          parent_name: 'Hot place',
        }),
        rawSubmission({
          node_id: '903',
          node_name: 'another stranger',
          node_creator: '2003',
          node_parent: '410',
          parent_name: 'Hot place',
        }),
        rawSubmission({
          node_id: '904',
          node_name: 'elsewhere',
          node_creator: '2003',
          node_parent: '411',
          parent_name: 'Cold place',
        }),
      ],
    })
    renderApp('/home')
    await screen.findByText('from a friend')

    expect(
      within(moduleBox('friends.submissions')).queryByText('from a stranger')
    ).not.toBeInTheDocument()
    expect(within(moduleBox('hot.nodes')).getByText('Hot place')).toBeInTheDocument()
    expect(within(moduleBox('hot.nodes')).getByText('3')).toBeInTheDocument()
    expect(within(moduleBox('hot.nodes')).queryByText('Cold place')).not.toBeInTheDocument()
  })

  it('loads the submissions endpoint once for all modules that use it', async () => {
    setStoredConfig({ 'home.latestSubmissionsEnabled': true })
    const backend = mockBackend({ submissions: [rawSubmission()] })
    renderApp('/home')
    await screen.findAllByText('submission')

    expect(backend.gets(path('friendsSubmissions'))).toHaveLength(1)
  })

  describe('how many submissions are shown', () => {
    const submissions = Array.from({ length: 20 }, (_, i) =>
      rawSubmission({ node_id: String(900 + i), node_name: `post ${i}`, node_creator: '2001' })
    )
    const shown = (title: string) => within(moduleBox(title)).queryAllByText(/^post \d+$/).length
    const showMore = (title: string) => within(moduleBox(title)).queryByText(/^show \d+ more$/)

    beforeEach(() => {
      setHostPage({ friends: ['2001'] })
      mockBackend({ submissions })
    })

    it('is 5 at first and 15 at most by default', async () => {
      renderApp('/home')
      await screen.findByText('post 0')
      expect(shown('friends.submissions')).toBe(5)

      await userEvent.click(showMore('friends.submissions') as HTMLElement)
      await userEvent.click(showMore('friends.submissions') as HTMLElement)

      expect(shown('friends.submissions')).toBe(15)
      expect(showMore('friends.submissions')).not.toBeInTheDocument()
    })

    it('follows the settings of each module', async () => {
      setStoredConfig({
        'home.latestSubmissionsEnabled': true,
        'home.friendsSubmissionsCount': 10,
        'home.friendsSubmissionsMax': 15,
        'home.latestSubmissionsCount': 3,
        'home.latestSubmissionsMax': 100,
      })
      renderApp('/home')
      await screen.findAllByText('post 0')
      expect(shown('friends.submissions')).toBe(10)
      expect(shown('latest.submissions')).toBe(3)

      // Only what is left up to the maximum
      expect(showMore('friends.submissions')).toHaveTextContent('show 5 more')
      await userEvent.click(showMore('friends.submissions') as HTMLElement)

      expect(shown('friends.submissions')).toBe(15)
      expect(showMore('friends.submissions')).not.toBeInTheDocument()
      expect(shown('latest.submissions')).toBe(3)
    })

    it('never goes over the maximum, even at first', async () => {
      setStoredConfig({ 'home.friendsSubmissionsCount': 20, 'home.friendsSubmissionsMax': 5 })
      renderApp('/home')
      await screen.findByText('post 0')

      expect(shown('friends.submissions')).toBe(5)
      expect(showMore('friends.submissions')).not.toBeInTheDocument()
    })
  })

  it('does not fetch for a disabled module', async () => {
    setStoredConfig({ 'home.mpnEnabled': false })
    const backend = mockBackend()
    renderApp('/home')
    await screen.findByText('quick.bookmarks')
    await waitFor(() => expect(backend.gets(path('bookmarks'))).toHaveLength(1))

    expect(screen.queryByText('most.populated.nodes')).not.toBeInTheDocument()
    expect(backend.gets(path('people'))).toHaveLength(0)
  })

  it('shows fresh K when enabled', async () => {
    setStoredConfig({ 'home.freshKEnabled': true })
    mockBackend({
      lastK: [rawLastKItem({ node_name: 'fresh one', node_content: '<b>bold</b> text' })],
    })
    renderApp('/home')

    expect(await screen.findByText('fresh one')).toBeInTheDocument()
    expect(within(moduleBox('fresh.k')).getByText('bold text')).toBeInTheDocument()
  })

  it('shows the module error with a retry that refetches', async () => {
    const backend = mockBackend({ people: people('402', 'Busy', 2, 20) })
    let failing = true
    backend.on(path('people'), () => (failing ? { status: 500 } : undefined))
    const spy = jest.spyOn(console, 'error').mockImplementation(() => {})
    renderApp('/home')

    expect(await screen.findByText(/errorrrr/)).toBeInTheDocument()
    failing = false
    await userEvent.click(within(moduleBox('most.populated.nodes')).getByText('Retry'))

    expect(await screen.findByText('Busy')).toBeInTheDocument()
    spy.mockRestore()
  })

  it('reload on a module bypasses the cache', async () => {
    const backend = mockBackend({ people: people('402', 'Busy', 2, 20) })
    renderApp('/home')
    await screen.findByText('Busy')

    backend.data.people = people('403', 'Newer', 2, 40)
    await userEvent.click(within(moduleBox('most.populated.nodes')).getByTitle('Reload'))

    expect(await screen.findByText('Newer')).toBeInTheDocument()
  })

  it('orders modules as configured', async () => {
    setStoredConfig({ 'home.hotNodesOrder': 0, 'home.mpnOrder': 3 })
    mockBackend()
    renderApp('/home')
    await screen.findByText('hot.nodes')

    const titles = Array.from(document.querySelectorAll('.module-title')).map(
      (el) => el.textContent
    )
    expect(titles).toEqual([
      'hot.nodes',
      'quick.bookmarks',
      'friends.submissions',
      'most.populated.nodes',
      'fresh.k',
    ])
  })

  it('opens a single module on its own page', async () => {
    mockBackend({ people: people('402', 'Busy', 2, 20) })
    renderApp('/module/mpn')

    expect(await screen.findByText('Busy')).toBeInTheDocument()
    expect(screen.queryByText('quick.bookmarks')).not.toBeInTheDocument()
  })

  it('links visited-node history with hash URLs', async () => {
    localStorage.setItem('kymono.visitHistory', JSON.stringify([{ id: '77', name: 'Seen before' }]))
    mockBackend()
    renderApp('/home')

    expect(await screen.findByText('Seen before')).toHaveAttribute('href', '#/id/77')
  })
})
