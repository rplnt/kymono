import type { NodeComment } from '@/types'
import { foldText } from './highlight'
import { USER_TAG as TAG } from './userSuggestions'

/** What a node's children can be filtered by: one thing per request, as the server takes it */
export type FilterQuery = { kind: 'text'; value: string } | { kind: 'user'; value: string }

/**
 * What is typed into the filter field. A user is written the way the site tags one,
 * `@@name@@`; `unfinished` is such a name still being typed, and `both` is a name with
 * text beside it, which is not filtered by (yet).
 */
export type FilterInput =
  | FilterQuery
  | { kind: 'empty' }
  | { kind: 'unfinished' }
  | { kind: 'both' }

export function parseFilterInput(input: string): FilterInput {
  const typed = input.trim()
  if (!typed) return { kind: 'empty' }
  if (!typed.includes(TAG)) return { kind: 'text', value: typed }
  if (!typed.startsWith(TAG)) return { kind: 'both' }

  const rest = typed.slice(TAG.length)
  const end = rest.indexOf(TAG)
  // Not closed yet
  if (end === -1) return { kind: 'unfinished' }
  // Something follows the closing tag
  if (end + TAG.length < rest.length) return { kind: 'both' }
  const name = rest.slice(0, end).trim()
  return name ? { kind: 'user', value: name } : { kind: 'unfinished' }
}

/** The filter the field asks for, if it asks for one. */
export function toFilterQuery(input: string): FilterQuery | null {
  const parsed = parseFilterInput(input)
  return parsed.kind === 'text' || parsed.kind === 'user' ? parsed : null
}

/** A match of a filter with the text it can be narrowed by, folded once for all the typing */
/** What a filter request came back with */
export interface FilterOutcome {
  matches?: NodeComment[]
  error?: string
}

export interface NarrowEntry {
  comment: NodeComment
  text: string
}

/** Prepares the matches of a filter for narrowing: by title, by author and by the content as it is read. */
export function indexForNarrowing(matches: NodeComment[]): NarrowEntry[] {
  const template = document.createElement('template')
  return matches.map((comment) => {
    template.innerHTML = comment.content
    const content = template.content.textContent ?? ''
    return { comment, text: foldText(`${comment.name}\n${comment.owner}\n${content}`) }
  })
}

/** The words typed to narrow by. */
export function narrowWords(typed: string): string[] {
  return typed.split(/\s+/).filter(Boolean)
}

/** The matches that have every word typed, each anywhere in them; all of them while nothing is typed. */
export function narrowMatches(index: NarrowEntry[], typed: string): NodeComment[] {
  const words = narrowWords(typed).map(foldText)
  return index
    .filter((entry) => words.every((word) => entry.text.includes(word)))
    .map((entry) => entry.comment)
}

/**
 * The orders the matches can be shown in. The first is the one the server gives them in,
 * that of the thread; the others are made here, out of the matches already there.
 */
export const MATCH_ORDERS = ['thread', 'newest', 'k'] as const
export type MatchOrder = (typeof MATCH_ORDERS)[number]

export const MATCH_ORDER_LABELS: Record<MatchOrder, string> = {
  thread: 'default',
  newest: 'newest',
  k: 'top k',
}

/** The order after this one, the first again after the last. */
export function nextMatchOrder(order: MatchOrder): MatchOrder {
  return MATCH_ORDERS[(MATCH_ORDERS.indexOf(order) + 1) % MATCH_ORDERS.length]
}

/**
 * The matches in an order: the latest written first, or the most K first. Equals stay as
 * the server gave them, as all of them do in the order of the thread.
 */
export function sortMatches(matches: NodeComment[], order: MatchOrder): NodeComment[] {
  if (order === 'newest') {
    return [...matches].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  }
  if (order === 'k') return [...matches].sort((a, b) => b.karma - a.karma)
  return matches
}
