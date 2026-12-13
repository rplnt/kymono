import { SIDEBAR_LOADED_KEY } from './configStorage'

/** How long what is known of the latest replies stays good enough */
export const REPLIES_CHECK_INTERVAL_MS = 300_000

let report: ((newCount: number) => void) | null = null
let knownAt = 0

/**
 * Whether the latest replies should be asked for again. Any page of the server that is
 * shown moves the reader to its node, so on a node page they are not asked for by
 * themselves: a request for the node that is made anyway asks for them too, once this says so.
 */
export const repliesCheckDue = (): boolean => Date.now() - knownAt >= REPLIES_CHECK_INTERVAL_MS

/** How long until the latest replies should be asked for again; none once they should. */
export const untilRepliesCheck = (): number =>
  Math.max(0, knownAt + REPLIES_CHECK_INTERVAL_MS - Date.now())

/**
 * The times of the latest replies, as the server gave them just now: counts those newer
 * than the last time the side panel showed replies.
 */
export function replyTimesKnown(createdAt: string[]): void {
  knownAt = Date.now()
  const lastLoadedAt = localStorage.getItem(SIDEBAR_LOADED_KEY)
  report?.(lastLoadedAt ? createdAt.filter((time) => time > lastLoadedAt).length : 0)
}

/** Has `onNewCount` told the count of new replies whenever it is learned. Returns a stop function. */
export function watchNewReplies(onNewCount: (newCount: number) => void): () => void {
  report = onNewCount
  return () => {
    if (report === onNewCount) report = null
  }
}

/** For tests: nothing is known of the replies, as when the app starts. */
export function forgetReplyTimes(): void {
  knownAt = 0
}
