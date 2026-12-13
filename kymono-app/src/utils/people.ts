import type { Person } from '@/types'

const IDLE_AFTER_MINUTES = 60

/** Still listed as online, but nothing opened for an hour or more. */
export function isIdle(person: Person): boolean {
  return (person.idleMinutes ?? 0) >= IDLE_AFTER_MINUTES
}
