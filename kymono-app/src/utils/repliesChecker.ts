import { fetchRepliesData } from './api'
import { startPoller } from './poller'
import { REPLIES_CHECK_INTERVAL_MS, replyTimesKnown, untilRepliesCheck } from './replyTimes'

/**
 * Ask for the latest replies every 5 minutes (paused while the tab is hidden), the first time
 * once what is known of them is that old. The request shows the app's own node, which moves
 * the reader there: so this is for the pages that are not about another node. On those the
 * requests for the node ask (see `repliesCheckDue`).
 * Returns a stop function.
 */
export function startRepliesChecker(): () => void {
  return startPoller(
    async () => {
      // Not forcing refresh: recently fetched data is good enough.
      const replies = await fetchRepliesData()
      replyTimesKnown(replies.map((reply) => reply.createdAt))
    },
    REPLIES_CHECK_INTERVAL_MS,
    untilRepliesCheck()
  )
}
