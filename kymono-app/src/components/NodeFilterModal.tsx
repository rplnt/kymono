import { useRef, useState } from 'react'
import { parseFilterInput } from '@/utils/nodeFilter'
import { useUserSuggestions } from '@/utils/useUserSuggestions'
import type { SuggestedUser } from '@/utils/userSuggestions'
import { UserSuggestions } from '@/components/UserSuggestions'

interface NodeFilterModalProps {
  nodeName: string
  /** What the comments are filtered by now, as it was typed */
  initial: string
  /** Who wrote in the node: offered first while a user is typed */
  authors: readonly SuggestedUser[]
  onSubmit: (input: string) => void
  onClose: () => void
}

/** Asks what to filter a node's comments by: a text, or a user written as @@name@@. */
export function NodeFilterModal({
  nodeName,
  initial,
  authors,
  onSubmit,
  onClose,
}: NodeFilterModalProps) {
  const [typed, setTyped] = useState(initial)
  const fieldRef = useRef<HTMLInputElement>(null)
  const { kind } = parseFilterInput(typed)
  // Users are offered for a name the filter could take: the one thing typed, not closed yet
  const { suggestions, active, pick, fieldProps } = useUserSuggestions({
    field: fieldRef,
    value: typed,
    onChange: setTyped,
    users: authors,
    enabled: kind === 'unfinished',
  })
  const byText = kind === 'text'
  const byUser = kind === 'user' || kind === 'unfinished'
  const ready = kind === 'text' || kind === 'user'

  const submit = (e: React.FormEvent) => {
    e.preventDefault()
    if (ready) onSubmit(typed.trim())
  }

  return (
    <div className="insert-modal-backdrop filter-modal-backdrop" onClick={onClose}>
      <form
        className="filter-modal"
        role="dialog"
        aria-label="Filter comments"
        onClick={(e) => e.stopPropagation()}
        onSubmit={submit}
        onKeyDown={(e) => {
          if (e.key === 'Escape') onClose()
        }}
      >
        <div className="filter-modal-title">
          <span className="section-label">Filter</span>
          <span className="filter-modal-node">{nodeName}</span>
          <button type="button" className="toolbar-btn filter-modal-cancel" onClick={onClose}>
            cancel
          </button>
        </div>
        <div className="filter-modal-row">
          <input
            ref={fieldRef}
            type="search"
            className="filter-modal-input"
            aria-label="Filter by"
            value={typed}
            {...fieldProps}
            onFocus={(e) => e.target.select()}
            autoFocus
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
          {/* Its name says what it would filter by; the hint below shows the same */}
          <button
            type="submit"
            className="filter-modal-submit"
            disabled={!ready}
            aria-label={byUser ? 'Filter by user' : byText ? 'Filter by text' : 'Filter'}
          >
            filter
          </button>
        </div>
        <UserSuggestions users={suggestions} active={active} onPick={pick} />
        <div className="filter-modal-hint">
          <span className={byText ? 'on' : undefined}>title or content</span>, or{' '}
          <span className={byUser ? 'on' : undefined}>@@user@@</span>
          {kind === 'both' && <span> · one at a time for now</span>}
        </div>
      </form>
    </div>
  )
}
