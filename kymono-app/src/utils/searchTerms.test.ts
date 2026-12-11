import type { SearchResult } from '@/types'
import {
  filterResults,
  forgetSearch,
  isCapped,
  loadRecentSearches,
  mixResults,
  needsFetch,
  nextFreeOrder,
  parseResultFilter,
  queryWords,
  rememberSearch,
  snippet,
  sortResults,
} from './searchTerms'
import type { SearchTerm } from './searchTerms'

const result = (id: string, overrides: Partial<SearchResult> = {}): SearchResult => ({
  id,
  name: `node ${id}`,
  text: '',
  creatorId: '2000',
  owner: 'author',
  createdAt: new Date(2026, 0, Number(id) % 28 || 1),
  updatedAt: null,
  karma: 0,
  childrenCount: 0,
  creatorImageUrl: '',
  ...overrides,
})

const term = (
  id: string,
  query: string,
  ids: string[] = [],
  order: SearchTerm['order'] = 'default',
  listingAmount = 10
): SearchTerm => ({
  id,
  query,
  order,
  fetched: { order, results: ids.map((i) => result(i)), listingAmount },
})

describe('mixing the results of several searches', () => {
  it('lists each result once, those found by more searches first', () => {
    const mixed = mixResults([term('a', 'linux', ['1', '2', '3']), term('b', 'kava', ['4', '2'])])

    expect(mixed.map((r) => r.id)).toEqual(['2', '1', '4', '3'])
    expect(mixed[0].termIndexes).toEqual([0, 1])
    expect(mixed[1].termIndexes).toEqual([0])
  })

  it('lets the searches take turns, by the place each gave a result', () => {
    const mixed = mixResults([term('a', 'x', ['1', '2', '3']), term('b', 'y', ['4', '5'])])
    expect(mixed.map((r) => r.id)).toEqual(['1', '4', '2', '5', '3'])
  })

  it('has nothing of a search that has not answered yet', () => {
    const waiting: SearchTerm = { id: 'b', query: 'kava', order: 'k' }
    expect(mixResults([term('a', 'x', ['1']), waiting]).map((r) => r.id)).toEqual(['1'])
  })
})

describe('the terms', () => {
  it('are asked for until the server has answered for their order', () => {
    const t = term('a', 'linux', ['1'], 'k')
    expect(needsFetch(t)).toBe(false)
    expect(needsFetch({ ...t, order: 'node_created' })).toBe(true)
    expect(needsFetch({ ...t, fetched: { ...t.fetched!, stale: true } })).toBe(true)
    // Not again by themselves after failing, until tried again
    expect(needsFetch({ ...t, order: 'default', failed: { order: 'default', message: 'x' } })).toBe(
      false
    )
  })

  it('tell when the server gave a full page', () => {
    expect(isCapped(term('a', 'x', ['1', '2'], 'default', 2))).toBe(true)
    expect(isCapped(term('a', 'x', ['1'], 'default', 2))).toBe(false)
    expect(isCapped({ id: 'a', query: 'x', order: 'k' })).toBe(false)
  })

  it('take the next order their words do not have in another term', () => {
    const terms = [
      term('a', 'linux', [], 'default'),
      term('b', 'Linux', [], 'k'),
      term('c', 'kava', [], 'k'),
    ]
    expect(nextFreeOrder(terms, terms[0])).toBe('node_views')
    expect(nextFreeOrder(terms, terms[1])).toBe('node_views')
    expect(nextFreeOrder(terms, terms[2])).toBe('node_views')

    const all = ['default', 'k', 'node_views', 'node_created'].map((o, i) =>
      term(String(i), 'linux', [], o as SearchTerm['order'])
    )
    expect(nextFreeOrder(all, all[0])).toBeNull()
  })

  it('give the words to point out, without single letters or repeats', () => {
    expect(queryWords([term('a', 'linux a kernel'), term('b', 'linux')])).toEqual([
      'linux',
      'kernel',
    ])
  })
})

describe('sorting the results', () => {
  const mixed = mixResults([term('a', 'x', ['1', '2', '3'])]).map((r, i) => ({
    ...r,
    karma: [1, 5, 3][i],
    childrenCount: [0, 2, 9][i],
  }))
  mixed[1].createdAt = null

  it('keeps them as found, or orders them by date, K or children', () => {
    expect(sortResults(mixed, 'found').map((r) => r.id)).toEqual(['1', '2', '3'])
    expect(sortResults(mixed, 'k').map((r) => r.id)).toEqual(['2', '3', '1'])
    expect(sortResults(mixed, 'children').map((r) => r.id)).toEqual(['3', '2', '1'])
  })

  it('puts those without a date last, either way', () => {
    expect(sortResults(mixed, 'newest').map((r) => r.id)).toEqual(['3', '1', '2'])
    expect(sortResults(mixed, 'oldest').map((r) => r.id)).toEqual(['1', '3', '2'])
  })
})

describe('filtering the results', () => {
  const results = [
    result('1', { name: 'Linux na notebooku', owner: 'alice', text: 'Debian a XFCE' }),
    result('2', { name: 'Káva', owner: 'bob', text: 'filtrovaná káva ráno' }),
    result('3', { name: 'Kernel panic', owner: 'Bob', text: 'linux 6.15' }),
  ]
  const ids = (typed: string) => filterResults(results, typed).map((r) => r.id)

  it('keeps those with every word in the title, the author or the content, accents aside', () => {
    expect(ids('')).toEqual(['1', '2', '3'])
    expect(ids('linux')).toEqual(['1', '3'])
    expect(ids('kava rano')).toEqual(['2'])
    expect(ids('alice debian')).toEqual(['1'])
  })

  it('takes a user written as the site tags one, as the whole name', () => {
    expect(ids('@@bob@@')).toEqual(['2', '3'])
    expect(ids('@@bo@@')).toEqual([])
    expect(ids('@@bob@@ linux')).toEqual(['3'])
    // Still being typed: not yet
    expect(ids('@@bo')).toEqual(['1', '2', '3'])
    expect(parseResultFilter('kava @@bob@@ @@al')).toEqual({ words: ['kava'], users: ['bob'] })
  })
})

describe('the part of the content shown', () => {
  const text =
    'Mam doma stary ThinkPad X200 a hladam distribuciu, ktora na nom este pobezi. Baterka drzi asi hodinu.'

  it('starts a little before the first word found in it, at a word', () => {
    expect(snippet(text, ['baterka'])).toBe(
      '…ThinkPad X200 a hladam distribuciu, ktora na nom este pobezi. Baterka drzi asi hodinu.'
    )
  })

  it('is the start when the word is near it, or not in it at all', () => {
    expect(snippet(text, ['thinkpad'])).toBe(text)
    expect(snippet(text, ['kernel'])).toBe(text)
  })

  it('is not the whole of a long content', () => {
    expect(snippet('word '.repeat(1000), []).length).toBe(800)
  })
})

describe('recent searches', () => {
  const linux = [{ query: 'linux', order: 'k' as const }]

  it('keeps a new one first, and updates one under its id', () => {
    const first = rememberSearch(null, linux)
    const second = rememberSearch(null, [{ query: 'kava', order: 'default' }])
    expect(loadRecentSearches().map((r) => r.id)).toEqual([second, first])

    rememberSearch(first, [...linux, { query: 'kava', order: 'node_created' }])
    const recent = loadRecentSearches()
    expect(recent.map((r) => r.id)).toEqual([first, second])
    expect(recent[0].terms.map((t) => t.query)).toEqual(['linux', 'kava'])
  })

  it('drops the same search kept before, and forgets one asked to', () => {
    const first = rememberSearch(null, linux)
    const again = rememberSearch(null, [{ query: 'Linux', order: 'k' }])
    expect(loadRecentSearches().map((r) => r.id)).toEqual([again])

    forgetSearch(again)
    expect(loadRecentSearches()).toEqual([])
    expect(first).not.toBe(again)
  })

  it('keeps no more than eight', () => {
    for (let i = 0; i < 10; i++) rememberSearch(null, [{ query: `q${i}`, order: 'default' }])
    expect(loadRecentSearches()).toHaveLength(8)
    expect(loadRecentSearches()[0].terms[0].query).toBe('q9')
  })
})
