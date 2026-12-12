import { deferred, jsonScript, mockBackend } from '@/test/mockBackend'
import type { MockResponse } from '@/test/mockBackend'
import {
  nodeResponse,
  rawKItems,
  rawMail,
  rawPerson,
  rawSearchResult,
  rawSubmission,
} from '@/test/fixtures'
import { config } from '@/config'
import {
  fetchBookmarksData,
  fetchFilteredChildren,
  fetchFriendsSubmissions,
  fetchKData,
  fetchMailData,
  fetchMpnData,
  fetchMoreChildren,
  fetchNodeData,
  fetchPeopleData,
  fetchSearch,
  giveKarma,
  submitComment,
  toggleBookmark,
} from './api'

const kPath = `/id/${config.kNodeId}/${config.templates.k}`
const peoplePath = `${config.base}${config.templates.people}`

describe('cached fetches', () => {
  it('serves repeat calls from cache and refetches when forced', async () => {
    const backend = mockBackend({ k: rawKItems(2) })

    expect((await fetchKData()).items).toHaveLength(2)
    await fetchKData()
    expect(backend.gets(kPath)).toHaveLength(1)

    backend.data.k = rawKItems(3)
    expect((await fetchKData(true)).items).toHaveLength(3)
    expect(backend.gets(kPath)).toHaveLength(2)
  })

  it('expires cache entries after a minute', async () => {
    const backend = mockBackend({ k: rawKItems(1) })
    const now = jest.spyOn(Date, 'now')

    now.mockReturnValue(1_000_000)
    await fetchKData()
    now.mockReturnValue(1_000_000 + 59_000)
    await fetchKData()
    expect(backend.gets(kPath)).toHaveLength(1)

    now.mockReturnValue(1_000_000 + 61_000)
    await fetchKData()
    expect(backend.gets(kPath)).toHaveLength(2)
    now.mockRestore()
  })

  it('shares one request between concurrent callers', async () => {
    const backend = mockBackend({ people: [rawPerson()] })

    const [nodes, users] = await Promise.all([fetchMpnData(), fetchPeopleData()])

    expect(backend.gets(peoplePath)).toHaveLength(1)
    expect(nodes).toEqual([{ id: '400', name: 'Parent node', count: 1 }])
    expect(users[0].login).toBe('author')
  })

  it('rejects on HTTP errors and on pages without the payload', async () => {
    const backend = mockBackend()
    backend.on(kPath, () => ({ status: 500 }))
    await expect(fetchKData()).rejects.toThrow('500')

    backend.on(kPath, () => ({ body: '<html>login required</html>' }))
    await expect(fetchKData()).rejects.toThrow('Failed to parse k data')
  })

  it('reads an empty K list, which the template prints as null', async () => {
    mockBackend({ k: [] })

    expect((await fetchKData()).items).toEqual([])
  })

  it('does not cache a failed request', async () => {
    const backend = mockBackend({ bookmarks: [] })
    let fail = true
    backend.on(`${config.base}${config.templates.bookmarks}`, () =>
      fail ? { status: 503 } : undefined
    )

    await expect(fetchBookmarksData()).rejects.toThrow()
    fail = false
    await expect(fetchBookmarksData()).resolves.toEqual([])
  })
})

describe('fetchNodeData', () => {
  it('returns the parsed node, children and CSRF token', async () => {
    mockBackend({ nodes: { '500': nodeResponse({ node_name: 'N' }, [{ node_content: 'c' }]) } })

    const result = await fetchNodeData('500')

    expect(result.node.name).toBe('N')
    expect(result.children.items.map((c) => c.content)).toEqual(['c'])
    expect(result.anticsrf).toBe('test-anticsrf')
  })

  it('reports missing permissions distinctly', async () => {
    mockBackend()
    await expect(fetchNodeData('999')).rejects.toThrow("don't have permissions")
  })
})

describe('fetchFilteredChildren', () => {
  const nodePath = `/id/500/${config.templates.node}`
  const thread = () =>
    nodeResponse({}, [
      { node_name: 'studded tyres?', node_content: 'worth it?', login: 'zuzka' },
      { node_name: 'lights', node_content: 'charge them', login: 'kapor' },
      { node_name: 're: lights', node_content: 'like winter Tyres', login: 'zuz' },
    ])

  it('asks the node for the children with a text in their title or content', async () => {
    const backend = mockBackend({ nodes: { '500': thread() } })

    const matches = await fetchFilteredChildren(
      '500',
      { kind: 'text', value: 'tyres' },
      'test-anticsrf'
    )

    expect(matches.items.map((c) => c.name)).toEqual(['studded tyres?', 're: lights'])
    expect(backend.posts(nodePath).map((r) => r.form)).toEqual([
      {
        template_event: 'filter_by',
        search_type: 'title_content',
        node_content: 'tyres',
        anticsrf: 'test-anticsrf',
      },
    ])
  })

  it('asks for the children written by a user', async () => {
    const backend = mockBackend({ nodes: { '500': thread() } })

    const matches = await fetchFilteredChildren(
      '500',
      { kind: 'user', value: 'zuzka' },
      'test-anticsrf'
    )

    expect(matches.items.map((c) => c.owner)).toEqual(['zuzka'])
    expect(backend.posts(nodePath)[0].form).toMatchObject({
      search_type: 'user',
      node_content: 'zuzka',
    })
  })

  it('fails when the answer is not the node', async () => {
    const backend = mockBackend({ nodes: { '500': thread() } })
    backend.on(nodePath, () => ({ body: '<html>prihlas sa</html>' }))

    await expect(
      fetchFilteredChildren('500', { kind: 'text', value: 'tyres' }, 'test-anticsrf')
    ).rejects.toThrow('Failed to filter node 500')
  })
})

describe('fetchMoreChildren', () => {
  const children = [
    { node_id: '501', node_created: '2026-03-06 10:00:00' },
    { node_id: '502', node_parent: '501', depth: 16, node_created: '2026-03-07 10:00:00' },
    { node_id: '503', node_parent: '999', depth: 16 },
    { node_id: '504' },
  ]

  it('tells what is new by the visit before, and who is cut off by what is listed', async () => {
    const backend = mockBackend({
      nodes: { '500': nodeResponse({}, children, { listing_amount: 1 }) },
    })
    const first = await fetchNodeData('500')
    expect(first.children.nextOffset).toBe(1)

    const second = await fetchMoreChildren('500', 1, first.children.items, first.lastVisit)
    // Its parent is on the page before, and it came after the last visit
    expect(second.items[0]).toMatchObject({ id: '502', isOrphan: false, isNew: true })
    const third = await fetchMoreChildren('500', 2, first.children.items, first.lastVisit)
    // Its parent is nowhere
    expect(third.items[0]).toMatchObject({ id: '503', isOrphan: true })

    expect(backend.posts(`/id/500/${config.templates.node}`).map((r) => r.form)).toEqual([
      { get_children_offset: '1' },
      { get_children_offset: '2' },
    ])
  })

  it('does not count linked nodes, which the server adds to a page after counting it off', async () => {
    mockBackend({
      nodes: {
        '500': nodeResponse({}, [{}, { node_status: 'linked' }, {}, {}], { listing_amount: 3 }),
      },
    })
    expect((await fetchNodeData('500')).children.nextOffset).toBe(2)
  })
})

describe('fetchMailData', () => {
  it('reads an empty page, which the template prints as null, but not a page without mail', async () => {
    const backend = mockBackend({ mail: [] })
    expect(await fetchMailData()).toMatchObject({ items: [], nextOffset: null, paged: true })

    backend.on(`${config.base}${config.templates.mail}`, () => ({ body: '<html>login</html>' }))
    await expect(fetchMailData(true)).rejects.toThrow('Failed to parse mail data')
  })

  it('returns messages with the read flag and the CSRF token', async () => {
    mockBackend({ mail: [rawMail({ mail_read: 'no' })] })

    const { items, anticsrf } = await fetchMailData()

    expect(items[0]).toMatchObject({ fromId: '2000', toId: '1000', text: 'hello', read: false })
    expect(anticsrf).toBe('test-anticsrf')
  })
})

describe('writes', () => {
  it('treats the redirect after a comment as success and an HTTP error as failure', async () => {
    const backend = mockBackend()
    await expect(submitComment('500', 't', 'c', 'tok')).resolves.toBeUndefined()

    backend.on('/id/500', () => ({ status: 500 }))
    await expect(submitComment('500', 't', 'c', 'tok')).rejects.toThrow('500')
  })

  it('maps K responses to ok / nehul / neda-sa', async () => {
    const backend = mockBackend()
    expect(await giveKarma('5', 'tok')).toBe('ok')

    backend.on('/id/5/', () => ({ body: 'node uz si Kcko udelil. uz to nehul' }))
    expect(await giveKarma('5', 'tok')).toBe('nehul')

    backend.on('/id/5/', () => ({ body: 'na vykonanie tohto skutku musis byt prihlaseny' }))
    expect(await giveKarma('5', 'tok')).toBe('neda-sa')
  })

  it('drops the cached bookmark list after booking a node', async () => {
    const backend = mockBackend({ bookmarks: [] })
    const bookmarksPath = `${config.base}${config.templates.bookmarks}`
    await fetchBookmarksData()

    await toggleBookmark('5', false, 'tok')
    await fetchBookmarksData()

    expect(backend.gets(bookmarksPath)).toHaveLength(2)
  })

  it('sends book or unbook depending on the current state', async () => {
    const backend = mockBackend()

    expect(await toggleBookmark('5', false, 'tok')).toBe(true)
    expect(await toggleBookmark('5', true, 'tok')).toBe(false)
    expect(backend.posts('/id/5/').map((r) => r.form.event)).toEqual(['book', 'unbook'])
  })
})

describe('forced refreshes', () => {
  const submissionsPath = `${config.base}${config.templates.friendsSubmissions}`
  const page = (ids: string[]) => ({
    body: jsonScript(
      'kymono.friendsSubmissions',
      ids.map((node_id) => rawSubmission({ node_id }))
    ),
  })

  it('share one request between concurrent callers', async () => {
    // Pull-to-refresh on Home remounts every module with forceRefresh, and three of
    // them (friends submissions, hot nodes, latest submissions) read the same endpoint.
    const backend = mockBackend()

    await Promise.all([
      fetchFriendsSubmissions(true),
      fetchFriendsSubmissions(true),
      fetchFriendsSubmissions(true),
    ])

    expect(backend.gets(submissionsPath)).toHaveLength(1)
  })

  it('are not overwritten in the cache by an older request that finishes later', async () => {
    const backend = mockBackend()
    const slow = deferred<MockResponse>()
    const responses = [() => slow.promise, () => page(['fresh'])]
    backend.on(submissionsPath, () => responses.shift()?.())

    const stale = fetchFriendsSubmissions() // started first, answered last
    const fresh = await fetchFriendsSubmissions(true)
    slow.resolve(page(['stale']))
    await stale

    expect(fresh.map((s) => s.id)).toEqual(['fresh'])
    expect((await fetchFriendsSubmissions()).map((s) => s.id)).toEqual(['fresh'])
  })
})

describe('fetchSearch', () => {
  const searchPath = `/id/${config.searchNodeId}/${config.templates.search}`

  it("searches on the search node with what the site's form posts", async () => {
    const backend = mockBackend({
      searchable: [rawSearchResult({ node_id: '1', node_name: 'linux tips' })],
      listingAmount: 32,
    })

    const page = await fetchSearch('linux', 'node_created')

    expect(page.items.map((r) => r.id)).toEqual(['1'])
    expect(page.nextOffset).toBeNull()
    expect(backend.posts(searchPath)).toHaveLength(1)
    expect(backend.posts(searchPath)[0].form).toEqual({
      search: 'linux',
      order_by: 'node_created',
      template_event: 'search',
    })
  })

  it('finds nothing when the template prints null', async () => {
    mockBackend({ searchable: [] })
    expect((await fetchSearch('nothing', 'default')).items).toEqual([])
  })

  it('fails when the page has no results in it, as for a reader who is not signed in', async () => {
    const backend = mockBackend()
    backend.on(searchPath, () => ({ body: '<html><body>login</body></html>' }))
    await expect(fetchSearch('linux', 'default')).rejects.toThrow('Failed to parse search results')
  })
})
