import { rawBookmarkCategory, rawChild, rawKItem, rawNode, rawPerson } from '@/test/fixtures'
import {
  getImageUrl,
  parseBookmarksJson,
  parseChildJson,
  parseKItem,
  parseMpnJson,
  parseNodeJson,
  parsePeopleUsers,
} from './parse'

describe('getImageUrl', () => {
  it('builds the node image path from the first two digits', () => {
    expect(getImageUrl('1234')).toMatch(/\/images\/nodes\/1\/2\/1234\.gif$/)
    expect(getImageUrl('7')).toBe('')
  })
})

describe('parseBookmarksJson', () => {
  it('parses categories and bookmarks', () => {
    const result = parseBookmarksJson([
      rawBookmarkCategory({
        name: 'Test Category',
        unread: 5,
        children: [
          {
            id: '123',
            name: 'Test Bookmark',
            unread: '3',
            hasDescendants: true,
            lastVisit: '2024-03-15 14:30:00',
          },
          { id: '456', name: 'Another', unread: 0, hasDescendants: false, lastVisit: '' },
        ],
      }),
    ])

    expect(result).toHaveLength(1)
    expect(result[0]).toMatchObject({ name: 'Test Category', unread: 5 })
    expect(result[0].bookmarks[0]).toMatchObject({
      node: '123',
      name: 'Test Bookmark',
      unread: 3,
      hasDescendants: true,
    })
    expect(result[0].bookmarks[0].visitedAt?.getFullYear()).toBe(2024)
    expect(result[0].bookmarks[1].visitedAt).toBeNull()
  })

  it('skips empty categories and names the uncategorized one', () => {
    const result = parseBookmarksJson([
      rawBookmarkCategory({ name: 'Empty', children: [] }),
      rawBookmarkCategory({ id: null, name: '', unread: null }),
    ])

    expect(result.map((c) => c.name)).toEqual(['uncategorized'])
    expect(result[0].unread).toBe(0)
  })

  it('keeps safe formatting in names and a plain-text copy for search', () => {
    const [cat] = parseBookmarksJson([
      rawBookmarkCategory({
        children: [
          {
            id: '1',
            name: '<b>Bold</b> and <font color="red">red</font>',
            unread: 0,
            hasDescendants: false,
            lastVisit: '',
          },
        ],
      }),
    ])

    expect(cat.bookmarks[0].nameHtml).toBe('<b>Bold</b> and <span style="color:red">red</span>')
    expect(cat.bookmarks[0].name).toBe('Bold and red')
  })
})

describe('parseMpnJson', () => {
  it('counts users per node, in the order the server lists them', () => {
    const result = parseMpnJson([
      { id: '1', name: 'First' },
      { id: '3', name: 'Third' },
      { id: '2', name: 'Second' },
      { id: '3', name: 'Third' },
      { id: '3', name: 'Third' },
      { id: '2', name: 'Second' },
    ])

    expect(result).toEqual([
      { id: '1', name: 'First', count: 1 },
      { id: '3', name: 'Third', count: 3 },
      { id: '2', name: 'Second', count: 2 },
    ])
  })

  it('handles no users', () => {
    expect(parseMpnJson([])).toEqual([])
  })
})

describe('parsePeopleUsers', () => {
  it('lists each user once and keeps the friend flag from either row', () => {
    const result = parsePeopleUsers([
      rawPerson({ userId: '1', login: 'a', friend: false }),
      rawPerson({ userId: '1', login: 'a', friend: true }),
      rawPerson({ userId: '2', login: 'b' }),
      { id: '9', name: 'row without a user' },
    ])

    expect(result.map((p) => [p.userId, p.isFriend])).toEqual([
      ['1', true],
      ['2', false],
    ])
    expect(result[0]).toMatchObject({ locationId: '400', location: 'Parent node' })
  })
})

describe('parseNodeJson', () => {
  it('normalises server strings into typed fields', () => {
    const node = parseNodeJson(
      rawNode({
        node_name: 'Fooo <font color="#00cc00">x</font>',
        node_content: 'line1\nline2 https://kyberia.sk/id/42',
        nl2br: '1',
        k: '13',
        node_children_count: '2',
        given_k: 'yes',
        node_bookmark: 'yes',
        node_updated: '2026-03-02 10:00:00',
        ancestors: [{ link: '1', name: '<b>root</b>' }],
      }),
      true,
      71
    )

    expect(node).toMatchObject({
      name: 'Fooo x',
      nameHtml: 'Fooo <span style="color:#00cc00">x</span>',
      content: 'line1<br>\nline2 /id/42',
      karma: 13,
      childrenCount: 2,
      views: 71,
      canWrite: true,
      givenK: true,
      bookmarked: true,
      ancestors: [{ id: '1', name: 'root' }],
    })
    expect(node.updatedAt).toBeInstanceOf(Date)
  })
})

describe('parseChildJson', () => {
  const lastVisit = new Date('2026-03-05 10:00:00')

  it('flags comments created after the last visit as new', () => {
    expect(parseChildJson(rawChild({ node_created: '2026-03-06 10:00:00' }), lastVisit).isNew).toBe(
      true
    )
    expect(parseChildJson(rawChild({ node_created: '2026-03-04 10:00:00' }), lastVisit).isNew).toBe(
      false
    )
    expect(parseChildJson(rawChild({ node_created: '2026-03-06 10:00:00' })).isNew).toBe(false)
  })

  it('flags edits after the last visit as changed', () => {
    const edited = rawChild({
      node_created: '2026-03-01 10:00:00',
      node_updated: '2026-03-06 10:00:00',
    })
    expect(parseChildJson(edited, lastVisit)).toMatchObject({ isNew: false, contentChanged: true })
  })

  it('reads depth, orphan and hardlink markers', () => {
    const child = parseChildJson(
      rawChild({ depth: '16', orphan: 1, node_status: 'linked' }),
      lastVisit
    )
    expect(child).toMatchObject({ depth: 16, isOrphan: true, isHardlink: true, isNew: false })
  })
})

describe('parseKItem', () => {
  it('maps creator and parent names', () => {
    expect(
      parseKItem(rawKItem({ creator: 'someone', parent_name: '<b>P</b>', k: '7' }))
    ).toMatchObject({
      owner: 'someone',
      parentName: 'P',
      karma: 7,
    })
  })
})
