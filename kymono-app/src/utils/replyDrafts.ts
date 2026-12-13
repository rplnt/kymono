import { DRAFT_TTL_MS, draftStore } from './drafts'
import type { Draft } from './drafts'

/** How long an unsent reply is kept after its last edit */
export const REPLY_DRAFT_TTL_MS = DRAFT_TTL_MS

export type ReplyDraft = Draft<'title' | 'content'>

// By the id of the node the reply goes under
const drafts = draftStore('kymono.replyDrafts', ['title', 'content'])

/** The unsent reply for a node, if there is a fresh one. Also drops every expired draft. */
export const loadReplyDraft = (nodeId: string): ReplyDraft | null => drafts.load(nodeId)

/** Keeps the reply being written under a node; an empty one removes the draft. */
export const saveReplyDraft = (nodeId: string, title: string, content: string): void =>
  drafts.save(nodeId, { title, content })

export const clearReplyDraft = (nodeId: string): void => drafts.clear(nodeId)
