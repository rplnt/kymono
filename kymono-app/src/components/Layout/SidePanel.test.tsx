import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { mockBackend } from '@/test/mockBackend'
import { nodeResponse, rawPerson, rawReply, TEST_USER_ID } from '@/test/fixtures'
import { navigateTo, renderApp, setHostPage } from '@/test/render'
import { config } from '@/config'
import { CONFIG_STORAGE_KEY, SIDEBAR_LOADED_KEY } from '@/utils/configStorage'

const replies = [
  rawReply({ node_id: '803', node_content: 'newest reply', node_created: '2026-03-08 12:00:00' }),
  rawReply({ node_id: '802', node_content: 'middle reply', node_created: '2026-03-08 11:00:00' }),
  rawReply({ node_id: '801', node_content: 'old reply', node_created: '2026-03-01 09:00:00' }),
]

const openSidebar = () => userEvent.click(screen.getByLabelText('Toggle side panel'))

const isFirstInPanel = (el: Element) =>
  el.closest('.side-panel-content')?.firstElementChild?.contains(el) ?? false

describe('side panel', () => {
  it('badges the menu with replies newer than the last time the sidebar was opened', async () => {
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00')
    mockBackend({ replies })
    renderApp('/home')

    expect(await screen.findByText('2')).toHaveClass('menu-badge')
  })

  it('clears the badge and advances the watermark when opened', async () => {
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00')
    mockBackend({ replies })
    renderApp('/home')
    await screen.findByText('2')

    await openSidebar()

    await screen.findByText('newest reply')
    expect(screen.queryByText('2')).not.toBeInTheDocument()
    expect(localStorage.getItem(SIDEBAR_LOADED_KEY)).toBe('2026-03-08 12:00:00')
  })

  it('lists online friends and collapses everybody else', async () => {
    mockBackend({
      people: [
        rawPerson({ userId: '2001', login: 'buddy', friend: true, idleMinutes: 2, idleSeconds: 5 }),
        rawPerson({ userId: '2002', login: 'stranger' }),
      ],
    })
    renderApp('/home')
    await openSidebar()

    expect(await screen.findByText('buddy')).toBeInTheDocument()
    expect(screen.getByText('2m')).toBeInTheDocument()
    expect(screen.getByText('people (1/1)')).toBeInTheDocument()
    expect(screen.queryByText('stranger')).not.toBeInTheDocument()
  })

  it('fades friends and people who have been idle for an hour', async () => {
    mockBackend({
      people: [
        rawPerson({ userId: '2001', login: 'awaybuddy', friend: true, idleMinutes: 125 }),
        rawPerson({ userId: '2002', login: 'buddy', friend: true, idleMinutes: 59 }),
        rawPerson({ userId: '2003', login: 'awaystranger', idleMinutes: 60 }),
        rawPerson({ userId: '2004', login: 'stranger', idleMinutes: 3 }),
        // The people template did not always send idle times for strangers
        rawPerson({ userId: '2005', login: 'unknown' }),
      ].map((p) => ({ ...p, idleSeconds: p.idleMinutes === undefined ? undefined : 0 })),
    })
    renderApp('/home')
    await openSidebar()
    await userEvent.click(await screen.findByText('people (2/3)'))

    const faded = (login: string) => screen.getByText(login).closest('.is-idle') !== null
    expect(faded('awaybuddy')).toBe(true)
    expect(faded('buddy')).toBe(false)
    expect(faded('awaystranger')).toBe(true)
    expect(faded('stranger')).toBe(false)
    expect(faded('unknown')).toBe(false)
    expect(screen.getByText('2h')).toBeInTheDocument()

    expect(screen.getByText('friends (1/2)')).toBeInTheDocument()
    const logins = (selector: string) =>
      [...document.querySelectorAll(selector)].map((el) => el.textContent)
    expect(logins('.friend-entry .friend-name')).toEqual(['buddy', 'awaybuddy'])
    expect(logins('.people-name')).toEqual(['stranger', 'unknown', 'awaystranger'])
  })

  it('shows node details and toggles the bookmark on a node page', async () => {
    const backend = mockBackend({
      nodes: {
        '500': nodeResponse({ node_id: '500', node_name: 'Some forum', node_bookmark: 'no' }),
      },
    })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    await openSidebar()

    await userEvent.click(screen.getByRole('button', { name: 'book' }))

    expect(await screen.findByText('unbook')).toBeInTheDocument()
    expect(backend.posts('/id/500/')[0].form).toEqual({ event: 'book', anticsrf: 'test-anticsrf' })
  })

  it('lists the replies that raised the badge as new when the sidebar opens', async () => {
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00')
    mockBackend({ replies })
    renderApp('/home')
    await screen.findByText('2')

    await openSidebar()
    await screen.findByText('newest reply')
    // let every queued sidebar load settle
    await waitFor(() => expect(screen.queryByText('loading...')).not.toBeInTheDocument())

    expect(screen.getByText('middle reply')).toBeInTheDocument()
    expect(screen.getByText(/show older \(1\)/)).toBeInTheDocument()
  })

  it('lists no reply as new when all of them were shown before', async () => {
    // the mark left by the previous opening: the newest reply's own timestamp
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-08 12:00:00')
    mockBackend({ replies })
    renderApp('/home')

    await openSidebar()

    expect(await screen.findByText(/show older \(3\)/)).toBeInTheDocument()
    expect(screen.queryByText('newest reply')).not.toBeInTheDocument()
  })

  it('shows replies and people on every page that is not a node', async () => {
    mockBackend({ replies, people: [rawPerson({ login: 'buddy', friend: true })] })
    renderApp('/starred')
    await openSidebar()

    expect(await screen.findByText('newest reply')).toBeInTheDocument()
    expect(screen.getByText('buddy')).toBeInTheDocument()
  })
})

describe('own node link', () => {
  const ownLink = () => screen.findByRole('link', { name: /^(me|tester|my node)$/ })

  it("opens the reader's node from the top of the panel, named as the host page says", async () => {
    setHostPage({ userName: 'tester' })
    mockBackend({ replies })
    renderApp('/home')
    await openSidebar()

    const link = await ownLink()
    expect(link).toHaveTextContent('tester')
    expect(link).toHaveAttribute('href', `#/id/${TEST_USER_ID}`)
    expect(link.querySelector('img')?.src).toContain(`/${TEST_USER_ID}.gif`)
    expect(isFirstInPanel(link)).toBe(true)
    await screen.findByText('newest reply')

    await userEvent.click(link)
    expect(window.location.hash).toBe(`#/id/${TEST_USER_ID}`)
  })

  it('takes the name from the people online when the host page has none', async () => {
    setHostPage()
    mockBackend({ people: [rawPerson({ userId: TEST_USER_ID, login: 'me' })] })
    renderApp('/home')
    await openSidebar()

    await waitFor(async () => expect(await ownLink()).toHaveTextContent('me'))
  })

  it('still links the node without a name anywhere', async () => {
    setHostPage()
    mockBackend()
    renderApp('/home')
    await openSidebar()

    expect(await ownLink()).toHaveTextContent('my node')
  })

  it('is not on a node page, where the node has the panel', async () => {
    setHostPage({ userName: 'tester' })
    mockBackend({ nodes: { '500': nodeResponse({ node_id: '500' }) } })
    renderApp('/id/500')
    await openSidebar()
    await screen.findByText('by:')

    expect(screen.queryByRole('link', { name: 'tester' })).not.toBeInTheDocument()
  })
})

describe('new replies under several nodes', () => {
  const scattered = [
    rawReply({
      node_id: '813',
      node_parent: '510',
      parent_name: 'Thread A',
      node_content: 'reply in A',
      node_created: '2026-03-08 12:00:00',
    }),
    rawReply({
      node_id: '812',
      node_parent: '520',
      parent_name: 'Thread B',
      node_content: 'reply in B',
      node_created: '2026-03-08 11:00:00',
    }),
    rawReply({
      node_id: '811',
      node_parent: '530',
      parent_name: 'Thread C',
      node_content: 'reply in C',
      node_created: '2026-03-08 10:00:00',
    }),
    rawReply({
      node_id: '801',
      node_parent: '540',
      parent_name: 'Thread D',
      node_content: 'seen before',
      node_created: '2026-03-01 09:00:00',
    }),
  ]
  const listed = () =>
    ['reply in A', 'reply in B', 'reply in C', 'seen before'].filter((text) =>
      screen.queryByText(text)
    )
  const settle = () => act(() => new Promise((resolve) => setTimeout(resolve, 30)))

  beforeEach(() => {
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00')
    mockBackend({ replies: scattered })
  })

  it('lists all of them when the sidebar opens', async () => {
    renderApp('/home')
    await screen.findByText('3')

    await openSidebar()
    await screen.findByText('reply in A')
    await settle()

    expect(listed()).toEqual(['reply in A', 'reply in B', 'reply in C'])
  })

  it('keeps them listed when the page updates behind the open sidebar', async () => {
    renderApp('/home')
    await screen.findByText('3')
    await openSidebar()
    await screen.findByText('reply in A')
    await settle()

    // Anything that re-renders the layout: here a setting changed in another tab
    localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify({ global: { fontSize: 'L' } }))
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: CONFIG_STORAGE_KEY }))
    })
    await waitFor(() => expect(document.documentElement.style.fontSize).toBe('21px'))
    await settle()

    expect(listed()).toEqual(['reply in A', 'reply in B', 'reply in C'])
  })
})

describe('reply badge on a node page', () => {
  // A node's sidebar shows the node, not the replies, so the badge points at Home instead
  const badgeOn = (title: string) =>
    screen.getByTitle(title).closest('.menu-item')?.querySelector('.menu-badge')?.textContent ??
    null
  const sidebarIsOpen = () => document.querySelector('.side-panel')?.classList.contains('open')

  const visitNode = async (repliesToServe = replies) => {
    const backend = mockBackend({
      replies: repliesToServe,
      nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) },
    })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    return backend
  }

  beforeEach(() => localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-05 00:00:00'))

  it('sits on Home instead of the menu button', async () => {
    await visitNode()

    await waitFor(() => expect(badgeOn('Home')).toBe('2'))
    expect(badgeOn('Menu')).toBeNull()
  })

  it('goes back to the menu button on other pages', async () => {
    await visitNode()
    await waitFor(() => expect(badgeOn('Home')).toBe('2'))

    await userEvent.click(screen.getByTitle('Starred'))

    expect(badgeOn('Menu')).toBe('2')
    expect(badgeOn('Home')).toBeNull()
  })

  it('opens the sidebar with the replies when Home is clicked', async () => {
    await visitNode()
    await waitFor(() => expect(badgeOn('Home')).toBe('2'))

    await userEvent.click(screen.getByTitle('Home'))

    expect(await screen.findByText('newest reply')).toBeInTheDocument()
    expect(screen.getByText('middle reply')).toBeInTheDocument()
    expect(sidebarIsOpen()).toBe(true)
    expect(window.location.hash).toBe('#/home')
    await waitFor(() => expect(badgeOn('Home')).toBeNull())
    expect(badgeOn('Menu')).toBeNull()
  })

  it('leaves the sidebar closed when Home is clicked without new replies', async () => {
    localStorage.setItem(SIDEBAR_LOADED_KEY, '2026-03-08 12:00:00')
    const backend = await visitNode()
    // the reply check has run and found nothing new
    await waitFor(() =>
      expect(backend.gets(`${config.base}${config.templates.replies}`)).toHaveLength(1)
    )

    await userEvent.click(screen.getByTitle('Home'))

    await waitFor(() => expect(window.location.hash).toBe('#/home'))
    expect(sidebarIsOpen()).toBe(false)
  })

  it('does not open the sidebar here when Home is opened in a new tab', async () => {
    await visitNode()
    await waitFor(() => expect(badgeOn('Home')).toBe('2'))
    const user = userEvent.setup()

    await user.keyboard('{Control>}')
    await user.click(screen.getByTitle('Home'))
    await user.keyboard('{/Control}')

    expect(sidebarIsOpen()).toBe(false)
  })

  it('still shows the node details when the menu button is used on a node page', async () => {
    await visitNode()
    await waitFor(() => expect(badgeOn('Home')).toBe('2'))

    await openSidebar()

    expect(sidebarIsOpen()).toBe(true)
    expect(screen.getByRole('button', { name: 'book' })).toBeInTheDocument()
    expect(screen.queryByText('newest reply')).not.toBeInTheDocument()
    expect(badgeOn('Home')).toBe('2')
  })
})

describe('configure link', () => {
  const openNode = async (node: Parameters<typeof nodeResponse>[0]) => {
    mockBackend({
      nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum', ...node }) },
    })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    await openSidebar()
  }

  it('opens the configuration of a node the reader created', async () => {
    await openNode({ node_creator: TEST_USER_ID })

    await userEvent.click(screen.getByRole('link', { name: 'configure' }))

    expect(await screen.findByLabelText('Title')).toHaveValue('Some forum')
    expect(document.querySelector('.side-panel')).not.toHaveClass('open')
  })

  it.each(['master', 'op'])('is offered to a %s of the node', async (permission) => {
    await openNode({ node_creator: '2000', node_permission: permission })

    expect(screen.getByRole('link', { name: 'configure' })).toHaveAttribute(
      'href',
      '#/configure/500'
    )
  })

  it('is not offered to anybody else', async () => {
    await openNode({ node_creator: '2000', node_permission: 'access' })

    expect(screen.getByRole('button', { name: 'book' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'configure' })).not.toBeInTheDocument()
  })
})

describe('user links', () => {
  const openNode = async (node: Parameters<typeof nodeResponse>[0]) => {
    mockBackend({
      nodes: { '3000': nodeResponse({ node_id: '3000', node_name: 'alice', ...node }) },
    })
    renderApp('/id/3000')
    await screen.findByRole('heading', { name: 'alice' })
    await openSidebar()
  }

  it("link a user's lists on the site, each in a new tab", async () => {
    await openNode({ external_link: 'session://user', template_id: '7' })

    const links = Array.from(document.querySelectorAll('.sidebar-user-links a'))
    expect(links.map((a) => [a.textContent, a.getAttribute('href')])).toEqual([
      ['movement', 'https://kyberia.sk/id/3000/1911535'],
      ['forums', 'https://kyberia.sk/id/3000/1761254'],
      ['submissions', 'https://kyberia.sk/id/3000/1573668'],
      ['articles', 'https://kyberia.sk/id/3000/1773535'],
      ['blogs', 'https://kyberia.sk/id/3000/1757556'],
      ['datas', 'https://kyberia.sk/id/3000/1757626'],
      ['K', 'https://kyberia.sk/id/3000/1752584'],
    ])
    links.forEach((a) => {
      expect(a).toHaveAttribute('target', '_blank')
      // Marked as opening on the site, as polls is
      expect(a.querySelector('.sidebar-external-icon svg')).not.toBeNull()
    })
  })

  it('come after the links every node has', async () => {
    await openNode({ external_link: 'session://user', template_id: '7' })

    const nodeLinks = document.querySelector('.sidebar-node-links') as Element
    const userLinks = document.querySelector('.sidebar-user-links') as Element
    expect(nodeLinks.compareDocumentPosition(userLinks) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
      Node.DOCUMENT_POSITION_FOLLOWING
    )
  })

  it('are not shown for a node that is not a user', async () => {
    await openNode({ template_id: '3' })

    expect(screen.getByRole('button', { name: 'book' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'movement' })).not.toBeInTheDocument()
  })
})

describe('node links', () => {
  const openNode = async (node: Parameters<typeof nodeResponse>[0]) => {
    mockBackend({
      nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum', ...node }) },
    })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    await openSidebar()
  }
  const rows = () =>
    Array.from(document.querySelectorAll('.sidebar-node-links .sidebar-links-row')).map(
      (row) => row.textContent
    )
  const sidebarNodeLinks = () => document.querySelector('.sidebar-node-links') as HTMLElement
  const links = () =>
    Array.from(document.querySelectorAll('.sidebar-node-links a')).map((a) => [
      a.textContent,
      a.getAttribute('href'),
      a.getAttribute('target'),
    ])

  it("open the node's stats and K here, and its other lists on the site in a new tab", async () => {
    await openNode({ node_children_count: '2' })

    expect(rows()).toEqual(['polls', 'stats', 'K'])
    expect(links()).toEqual([
      ['polls', 'https://kyberia.sk/id/500/1549314', '_blank'],
      ['stats', '#/stats/500', null],
      ['K', '#/k/500', null],
    ])
  })

  it('leave out K for a node without children, as the site does', async () => {
    await openNode({ node_children_count: '0' })

    expect(rows()).toEqual(['polls', 'stats'])
  })

  it('show the node of its K page, and close when the K is opened', async () => {
    await openNode({ node_children_count: '2' })

    await userEvent.click(within(sidebarNodeLinks()).getByRole('link', { name: 'K' }))

    expect(await screen.findByRole('button', { name: 'my K' })).toBeInTheDocument()
    expect(document.querySelector('.side-panel')).not.toHaveClass('open')
    await openSidebar()
    expect(document.querySelector('.side-panel-node .node-name')).toHaveTextContent('Some forum')
  })

  it.each([
    ['stats', '#/stats/500'],
    ['K', '#/k/500'],
  ])('lead to %s, whose arrow steps back to the node', async (name, hash) => {
    mockBackend({
      nodes: {
        '500': nodeResponse({
          node_id: '500',
          node_name: 'Some forum',
          node_children_count: '2',
        }),
      },
    })
    renderApp('/home')
    await screen.findByTitle('Home')
    navigateTo('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    await openSidebar()
    await userEvent.click(within(sidebarNodeLinks()).getByRole('link', { name }))
    await waitFor(() => expect(window.location.hash).toBe(hash))

    const entries = window.history.length
    await userEvent.click(await screen.findByRole('button', { name: 'Back to the node' }))
    await waitFor(() => expect(window.location.hash).toBe('#/id/500'))
    expect(window.history.length).toBe(entries)

    // The node's own entry, not another one for it: the page before it is next
    act(() => window.history.back())
    await waitFor(() => expect(window.location.hash).toBe('#/home'))
  })

  it('show the node of its stats page, and close when the stats are opened', async () => {
    await openNode({})

    await userEvent.click(screen.getByRole('link', { name: 'stats' }))

    expect(await screen.findByLabelText('Filter users')).toBeInTheDocument()
    expect(document.querySelector('.side-panel')).not.toHaveClass('open')
    await openSidebar()
    expect(document.querySelector('.side-panel-node .node-name')).toHaveTextContent('Some forum')
  })
})

describe('search link', () => {
  it("opens the app's search page from the bottom of the sidebar, and closes the sidebar", async () => {
    mockBackend({ replies })
    renderApp('/home')
    await openSidebar()

    const link = screen.getByRole('link', { name: /Search/ })
    expect(link).toHaveAttribute('href', '#/search')
    expect(link).not.toHaveAttribute('target')
    expect(link.closest('.side-panel-footer')).not.toBeNull()

    await userEvent.click(link)
    expect(await screen.findByRole('searchbox', { name: 'Search for' })).toBeInTheDocument()
    expect(document.querySelector('.side-panel.open')).toBeNull()
  })

  it('carries the same kind of icon as the settings link', async () => {
    mockBackend({ replies })
    renderApp('/home')
    await openSidebar()

    for (const name of [/Search/, /Settings/]) {
      const icon = screen.getByRole('link', { name }).querySelector('svg')
      expect(icon).toHaveClass('side-panel-link-icon')
    }
  })

  it('is in the sidebar of a node too, as settings is', async () => {
    mockBackend({
      nodes: { '500': nodeResponse({ node_id: '500', node_name: 'Some forum' }) },
    })
    renderApp('/id/500')
    await screen.findByRole('heading', { name: 'Some forum' })
    await openSidebar()

    expect(screen.getByRole('button', { name: 'book' })).toBeInTheDocument()
    const link = screen.getByRole('link', { name: /Search/ })
    expect(link).toHaveAttribute('href', '#/search')
    expect(link.closest('.side-panel-footer')).not.toBeNull()
  })
})
