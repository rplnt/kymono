import type { NodeComment, NodeData } from '@/types'
import { foldText } from './highlight'

/** What opens and closes a user's name in a text, the way the site tags one: `@@name@@` */
export const USER_TAG = '@@'

/** A user that can be offered while a name is typed */
export interface SuggestedUser {
  userId: string
  login: string
}

/** A user tag that is open where the caret is: where its name starts, and the name so far */
export interface OpenTag {
  start: number
  name: string
}

/**
 * The tag being typed at the caret, if the caret is inside one: after a `@@` that nothing
 * has closed yet. A name does not run over the end of a line.
 */
export function openTag(text: string, caret: number): OpenTag | null {
  let start: number | null = null
  for (let i = 0; i < caret; i++) {
    if (text[i] === '\n') {
      start = null
    } else if (text.startsWith(USER_TAG, i) && i + USER_TAG.length <= caret) {
      i += USER_TAG.length - 1
      start = start === null ? i + 1 : null
    }
  }
  return start === null ? null : { start, name: text.slice(start, caret) }
}

/**
 * The text with the open tag finished as the given user, and where the caret goes: behind
 * the closing `@@`, which is written unless one already follows the caret.
 */
export function completeTag(
  text: string,
  tag: OpenTag,
  caret: number,
  login: string
): { text: string; caret: number } {
  const closed = text.startsWith(USER_TAG, caret)
  const head = text.slice(0, tag.start) + login + (closed ? '' : USER_TAG)
  return { text: head + text.slice(caret), caret: head.length + (closed ? USER_TAG.length : 0) }
}

/**
 * The users whose login has what was typed, from lists given in the order they matter.
 * Logins that start with it come first; within that the order of the lists is kept.
 * Nothing typed offers everyone. A user in more lists is offered once.
 */
export function suggestUsers(
  typed: string,
  sources: readonly (readonly SuggestedUser[])[],
  limit = 6
): SuggestedUser[] {
  const query = foldText(typed.trim())
  const seen = new Set<string>()
  const starting: SuggestedUser[] = []
  const containing: SuggestedUser[] = []

  for (const source of sources) {
    for (const user of source) {
      if (seen.has(user.userId)) continue
      const at = foldText(user.login).indexOf(query)
      if (at === -1) continue
      seen.add(user.userId)
      ;(at === 0 ? starting : containing).push(user)
    }
  }
  return [...starting, ...containing].slice(0, limit)
}

/**
 * The users who wrote in a node: its author, then those who commented, whoever wrote
 * the most first.
 */
export function nodeAuthors(node: NodeData | null, comments: NodeComment[]): SuggestedUser[] {
  const written = new Map<string, { user: SuggestedUser; count: number }>()
  for (const comment of comments) {
    if (!comment.creatorId || !comment.owner) continue
    const entry = written.get(comment.creatorId)
    if (entry) entry.count++
    else {
      written.set(comment.creatorId, {
        user: { userId: comment.creatorId, login: comment.owner },
        count: 1,
      })
    }
  }
  const commenters = Array.from(written.values())
    .sort((a, b) => b.count - a.count)
    .map((entry) => entry.user)

  if (!node?.creatorId || !node.owner) return commenters
  return [
    { userId: node.creatorId, login: node.owner },
    ...commenters.filter((user) => user.userId !== node.creatorId),
  ]
}
