import type { NodeComment } from '@/types'
import { foldText } from './highlight'
import { foldedText, hasEveryWord } from './textFilter'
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

/** What a filter request came back with */
export interface FilterOutcome {
  matches?: NodeComment[]
  error?: string
}

let template: HTMLTemplateElement | undefined

// What a match is narrowed by: its title, its author and its content as it is read
const narrowText = foldedText((comment: NodeComment) => {
  template ??= document.createElement('template')
  template.innerHTML = comment.content
  return `${comment.name}\n${comment.owner}\n${template.content.textContent ?? ''}`
})

/** The words typed to narrow by. */
export function narrowWords(typed: string): string[] {
  return typed.split(/\s+/).filter(Boolean)
}

/** The matches that have every word typed, each anywhere in them; all of them while nothing is typed. */
export function narrowMatches(matches: NodeComment[], typed: string): NodeComment[] {
  const words = narrowWords(typed).map(foldText)
  if (words.length === 0) return matches
  return matches.filter((comment) => hasEveryWord(narrowText(comment), words))
}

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
