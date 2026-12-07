const REPLY_DRAFTS_KEY = 'kymono.replyDrafts'

/** How long an unsent reply is kept after its last edit */
export const REPLY_DRAFT_TTL_MS = 15 * 60 * 1000

export interface ReplyDraft {
  title: string
  content: string
  savedAt: number // ms since epoch, of the last edit
}

/** Drafts by the id of the node the reply goes under */
type ReplyDrafts = Record<string, ReplyDraft>

function isDraft(value: unknown): value is ReplyDraft {
  if (typeof value !== 'object' || value === null) return false
  const draft = value as Record<string, unknown>
  return (
    typeof draft.title === 'string' &&
    typeof draft.content === 'string' &&
    typeof draft.savedAt === 'number'
  )
}

/** The stored drafts that are still fresh; anything expired or malformed is left out. */
function readFresh(): { drafts: ReplyDrafts; pruned: boolean } {
  const drafts: ReplyDrafts = {}
  let pruned = false
  try {
    const raw: unknown = JSON.parse(localStorage.getItem(REPLY_DRAFTS_KEY) || '{}')
    if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
      return { drafts, pruned: true }
    }
    const now = Date.now()
    for (const [nodeId, draft] of Object.entries(raw)) {
      if (isDraft(draft) && now - draft.savedAt < REPLY_DRAFT_TTL_MS) drafts[nodeId] = draft
      else pruned = true
    }
  } catch {
    pruned = true
  }
  return { drafts, pruned }
}

function write(drafts: ReplyDrafts): void {
  try {
    if (Object.keys(drafts).length === 0) localStorage.removeItem(REPLY_DRAFTS_KEY)
    else localStorage.setItem(REPLY_DRAFTS_KEY, JSON.stringify(drafts))
  } catch {
    // Storage full or unavailable: the draft just isn't kept
  }
}

/** The unsent reply for a node, if there is a fresh one. Also drops every expired draft. */
export function loadReplyDraft(nodeId: string): ReplyDraft | null {
  const { drafts, pruned } = readFresh()
  if (pruned) write(drafts)
  return drafts[nodeId] ?? null
}

/** Keeps the reply being written under a node; an empty one removes the draft. */
export function saveReplyDraft(nodeId: string, title: string, content: string): void {
  const { drafts } = readFresh()
  if (title || content) drafts[nodeId] = { title, content, savedAt: Date.now() }
  else delete drafts[nodeId]
  write(drafts)
}

export function clearReplyDraft(nodeId: string): void {
  const { drafts } = readFresh()
  delete drafts[nodeId]
  write(drafts)
}
