import type { SearchOrder, SearchResult } from '@/types'
import { foldText, splitMatches } from './highlight'

/** The orders in the order the site's form offers them */
export const SEARCH_ORDERS: readonly SearchOrder[] = ['default', 'k', 'node_views', 'node_created']

/** What the site's form has chosen before anything else is */
export const FIRST_ORDER: SearchOrder = 'node_views'

/** The orders as the tabs name them */
export const ORDER_LABELS: Record<SearchOrder, string> = {
  default: 'default',
  k: 'K',
  node_views: 'views',
  node_created: 'created',
}

/** The orders as a term names them: default needs no name, and the latest are the new ones */
export const TERM_ORDER_LABELS: Record<SearchOrder, string> = {
  default: '',
  k: 'K',
  node_views: 'views',
  node_created: 'new',
}

/**
 * One search of the site, whose results are mixed with those of the others. The same words
 * can be a term more than once, each time in another order.
 */
export interface SearchTerm {
  id: string
  query: string
  order: SearchOrder
  /** What the server gave, one page after another, for the order it was asked in */
  fetched?: {
    order: SearchOrder
    results: SearchResult[]
    /** Where the next page starts; null when all of them are here */
    nextOffset: number | null
    stale?: boolean
  }
  /** Why asking for an order failed */
  failed?: { order: SearchOrder; message: string }
}

/** A term the server is to be asked for: its order has not been given yet, or should be again. */
export function needsFetch(term: SearchTerm): boolean {
  if (term.failed?.order === term.order) return false
  return term.fetched?.order !== term.order || term.fetched.stale === true
}

/** The terms without what they found: they are asked for again, from their first page. */
export function dropResults(terms: SearchTerm[]): SearchTerm[] {
  if (!terms.some((term) => term.fetched)) return terms
  return terms.map((term) => ({ ...term, fetched: undefined }))
}

/** The server may have found more than it gave so far: its last page was a full one. */
export function hasMore(term: SearchTerm): boolean {
  return term.fetched?.order === term.order && term.fetched.nextOffset !== null
}

export const sameQuery = (a: string, b: string) => foldText(a.trim()) === foldText(b.trim())

/** A result of the mixed searches */
export interface MixedResult extends SearchResult {
  /** The terms that found it, by their place among the terms */
  termIndexes: number[]
  /** Its best place in the results of any of them */
  rank: number
}

/**
 * The results of all the terms, each once. Those found by more terms come first; then by the
 * best place any term gave them, so that the terms take turns; then by the term added first.
 */
export function mixResults(terms: readonly SearchTerm[]): MixedResult[] {
  const byId = new Map<string, MixedResult>()
  terms.forEach((term, termIndex) => {
    term.fetched?.results.forEach((result, rank) => {
      const mixed = byId.get(result.id)
      if (!mixed) {
        byId.set(result.id, { ...result, termIndexes: [termIndex], rank })
      } else if (!mixed.termIndexes.includes(termIndex)) {
        mixed.termIndexes.push(termIndex)
        mixed.rank = Math.min(mixed.rank, rank)
      }
    })
  })
  return [...byId.values()].sort(
    (a, b) =>
      b.termIndexes.length - a.termIndexes.length ||
      a.rank - b.rank ||
      a.termIndexes[0] - b.termIndexes[0]
  )
}

/** The orders the results can be put in here, out of what was found, without asking again */
export const RESULT_SORTS = ['found', 'newest', 'oldest', 'k', 'children'] as const
export type ResultSort = (typeof RESULT_SORTS)[number]

export const RESULT_SORT_LABELS: Record<ResultSort, string> = {
  found: 'as found',
  newest: 'newest',
  oldest: 'oldest',
  k: 'K',
  children: 'children',
}

const time = (date: Date | null) => date?.getTime()

/** Those without a date go last either way */
function byDate(a: MixedResult, b: MixedResult, latestFirst: boolean): number {
  const ta = time(a.createdAt)
  const tb = time(b.createdAt)
  if (ta === undefined || tb === undefined)
    return (ta === undefined ? 1 : 0) - (tb === undefined ? 1 : 0)
  return latestFirst ? tb - ta : ta - tb
}

/** The results in another order; equals stay as found. */
export function sortResults(results: MixedResult[], sort: ResultSort): MixedResult[] {
  switch (sort) {
    case 'newest':
      return [...results].sort((a, b) => byDate(a, b, true))
    case 'oldest':
      return [...results].sort((a, b) => byDate(a, b, false))
    case 'k':
      return [...results].sort((a, b) => b.karma - a.karma)
    case 'children':
      return [...results].sort((a, b) => b.childrenCount - a.childrenCount)
    default:
      return results
  }
}

const USER = /@@([^@]+)@@/g

/**
 * What is typed into the filter: words, each to be somewhere in the title, the author or the
 * content; and users, written as the site tags them (@@name@@), one of whom wrote it. A user
 * still being typed (no closing @@ yet) is left out until it is finished.
 */
export function parseResultFilter(typed: string): { words: string[]; users: string[] } {
  const users = [...typed.matchAll(USER)].map((match) => foldText(match[1].trim())).filter(Boolean)
  const words = typed
    .replace(USER, ' ')
    .replace(/@@[^@]*$/, ' ')
    .split(/\s+/)
    .filter(Boolean)
  return { words, users }
}

/** The results that have what the filter asks for; all of them while it asks for nothing. */
export function filterResults<T extends SearchResult>(results: T[], typed: string): T[] {
  const { words, users } = parseResultFilter(typed)
  if (words.length === 0 && users.length === 0) return results
  const folded = words.map(foldText)
  return results.filter((result) => {
    if (users.length > 0 && !users.includes(foldText(result.owner))) return false
    const text = filterText(result)
    return folded.every((word) => text.includes(word))
  })
}

// What a result is filtered by, folded once for all the typing
const filterTexts = new WeakMap<SearchResult, string>()

function filterText(result: SearchResult): string {
  let text = filterTexts.get(result)
  if (text === undefined) {
    text = foldText(`${result.name}\n${result.owner}\n${result.text}`)
    filterTexts.set(result, text)
  }
  return text
}

/** The words of the terms, as they are pointed out in the results; a single letter is not */
export function queryWords(terms: readonly SearchTerm[]): string[] {
  const words = terms.flatMap((term) => term.query.split(/\s+/))
  return [...new Set(words.filter((word) => word.length >= 2))]
}

/** How much of the text before a match is kept, so that the match has some context */
const LEAD = 60
/** How much of the text is shown at most; the five lines shown are usually less */
const SNIPPET_LENGTH = 800

/**
 * The part of a content to show under a result: from a little before the first of the words
 * found in it, or from its start if none is. Cut at a word, with an ellipsis where it starts
 * later than the content.
 */
export function snippet(text: string, words: readonly string[]): string {
  let start = -1
  let at = 0
  for (const part of splitMatches(text, words)) {
    if (part.match) {
      start = at
      break
    }
    at += part.text.length
  }
  if (start <= LEAD) return text.slice(0, SNIPPET_LENGTH)
  const from = text.lastIndexOf(' ', start - LEAD) + 1
  return '…' + text.slice(from, from + SNIPPET_LENGTH)
}

// ---------------------------------------------------------------------------
// Recent searches, kept in this browser
// ---------------------------------------------------------------------------

const RECENT_KEY = 'kymono.search.recent'
const MAX_RECENT = 8

/** A search as it was left: its terms with their orders */
export interface RecentSearch {
  id: string
  terms: { query: string; order: SearchOrder }[]
}

export function loadRecentSearches(): RecentSearch[] {
  try {
    const list = JSON.parse(localStorage.getItem(RECENT_KEY) || '[]')
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

export const newSearchId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8)

const recentKey = (recent: RecentSearch) =>
  recent.terms.map((t) => `${foldText(t.query.trim())}\n${t.order}`).join('\n\n')

/**
 * Keeps a search first among the recent ones: under its id, if it has one, so that adding
 * terms to it or changing them updates it; as a new one otherwise. The same search kept
 * before is dropped. Returns its id.
 */
export function rememberSearch(
  id: string | null,
  terms: readonly { query: string; order: SearchOrder }[]
): string {
  const entry: RecentSearch = {
    id: id ?? newSearchId(),
    terms: terms.map(({ query, order }) => ({ query, order })),
  }
  const key = recentKey(entry)
  const others = loadRecentSearches().filter((r) => r.id !== entry.id && recentKey(r) !== key)
  saveRecentSearches([entry, ...others].slice(0, MAX_RECENT))
  return entry.id
}

export function forgetSearch(id: string): void {
  saveRecentSearches(loadRecentSearches().filter((recent) => recent.id !== id))
}

function saveRecentSearches(list: RecentSearch[]): void {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(list))
  } catch {
    // Storage full or unavailable: the search just isn't kept
  }
}
