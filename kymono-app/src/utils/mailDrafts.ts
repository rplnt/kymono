import { draftStore } from './drafts'

// By the id of the user the mail is to
const drafts = draftStore('kymono.mailDrafts', ['text'])

/** The unsent mail to a user, if there is a fresh one; empty otherwise. */
export const loadMailDraft = (userId: string): string => drafts.load(userId)?.text ?? ''

/** Keeps the mail being written to a user; an empty one removes the draft. */
export const saveMailDraft = (userId: string, text: string): void => drafts.save(userId, { text })

export const clearMailDraft = (userId: string): void => drafts.clear(userId)
