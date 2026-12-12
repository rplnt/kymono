import type { MailMessage, Page } from '@/types'
import { readHistoryState, writeHistoryState } from './historyStateStore'

/**
 * The mail that was paged through, for the rest of the session or until enough other lists were: opening a conversation and
 * going back replaces the history entry, so it cannot be kept with one as other lists are.
 */
export interface OlderMail extends Page<MailMessage> {
  /** How far back the pages of all mail got; a conversation may have been loaded further */
  since: string | null
  /** The users all mail with whom is loaded */
  complete: string[]
}

const ENTRY = 'mail'
const NAME = 'older'

export const loadOlderMail = (): OlderMail | null => readHistoryState(ENTRY, NAME, null)

export const saveOlderMail = (older: OlderMail | null): void =>
  writeHistoryState(ENTRY, NAME, older, () => null)
