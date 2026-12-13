/** How long something unsent is kept after its last edit */
export const DRAFT_TTL_MS = 15 * 60 * 1000

/** What was typed into the fields of a form, and when */
export type Draft<Field extends string> = Record<Field, string> & {
  savedAt: number // ms since epoch, of the last edit
}

export interface DraftStore<Field extends string> {
  /** The fresh draft kept under an id, if there is one. Also drops every expired draft. */
  load: (id: string) => Draft<Field> | null
  /** Keeps what is being written under an id; with every field empty, the draft is removed. */
  save: (id: string, fields: Record<Field, string>) => void
  clear: (id: string) => void
}

/**
 * Keeps what is typed into a form and not sent, so that leaving the form by accident does
 * not lose it: by an id (of what is written to), in local storage, for DRAFT_TTL_MS after
 * the last edit. It is a guard against a slip, not a place to keep drafts in.
 */
export function draftStore<Field extends string>(
  storageKey: string,
  fieldNames: readonly Field[]
): DraftStore<Field> {
  type Drafts = Record<string, Draft<Field>>

  const isDraft = (value: unknown): value is Draft<Field> => {
    if (typeof value !== 'object' || value === null) return false
    const draft = value as Record<string, unknown>
    return (
      fieldNames.every((name) => typeof draft[name] === 'string') &&
      typeof draft.savedAt === 'number'
    )
  }

  /** The stored drafts that are still fresh; anything expired or malformed is left out. */
  const readFresh = (): { drafts: Drafts; pruned: boolean } => {
    const drafts: Drafts = {}
    let pruned = false
    try {
      const raw: unknown = JSON.parse(localStorage.getItem(storageKey) || '{}')
      if (typeof raw !== 'object' || raw === null || Array.isArray(raw)) {
        return { drafts, pruned: true }
      }
      const now = Date.now()
      for (const [id, draft] of Object.entries(raw)) {
        if (isDraft(draft) && now - draft.savedAt < DRAFT_TTL_MS) drafts[id] = draft
        else pruned = true
      }
    } catch {
      pruned = true
    }
    return { drafts, pruned }
  }

  const write = (drafts: Drafts): void => {
    try {
      if (Object.keys(drafts).length === 0) localStorage.removeItem(storageKey)
      else localStorage.setItem(storageKey, JSON.stringify(drafts))
    } catch {
      // Storage full or unavailable: the draft just isn't kept
    }
  }

  return {
    load(id) {
      const { drafts, pruned } = readFresh()
      if (pruned) write(drafts)
      return drafts[id] ?? null
    },
    save(id, fields) {
      const { drafts } = readFresh()
      if (fieldNames.some((name) => fields[name])) drafts[id] = { ...fields, savedAt: Date.now() }
      else delete drafts[id]
      write(drafts)
    },
    clear(id) {
      const { drafts } = readFresh()
      delete drafts[id]
      write(drafts)
    },
  }
}
