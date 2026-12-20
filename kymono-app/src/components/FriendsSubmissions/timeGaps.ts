import type { FriendSubmission } from '@/types'
import { parseServerDate } from '@/utils/date'

/** A step of space for every whole stretch of this many minutes between two submissions */
const GAP_STEP_MINUTES = 20
/** A longer gap is given the space of this many minutes */
const GAP_MAX_MINUTES = 6 * 60

/** How many steps of space go before each submission, for the time since the one above */
export function timeGapsOf(items: FriendSubmission[]): number[] {
  const times = items.map((item) => parseServerDate(item.createdAt).getTime())
  return times.map((time, i) => {
    const minutes = i === 0 ? 0 : Math.abs(times[i - 1] - time) / 60000
    if (!Number.isFinite(minutes)) return 0
    return Math.floor(Math.min(minutes, GAP_MAX_MINUTES) / GAP_STEP_MINUTES)
  })
}
