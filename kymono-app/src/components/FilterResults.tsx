import { useMemo } from 'react'
import type { NodeComment } from '@/types'
import { narrowWords } from '@/utils/nodeFilter'
import type { FilterQuery } from '@/utils/nodeFilter'
import type { CollapseState } from '@/utils/thread'
import { Comment } from '@/components/Comment'

/** What a filter request came back with */
export interface FilterOutcome {
  matches?: NodeComment[]
  error?: string
}

interface FilterResultsProps {
  filter: FilterQuery
  /** Null while the matches are being looked for */
  outcome: FilterOutcome | null
  /** What was typed to narrow the matches down, and the matches that have it */
  narrow: string
  narrowed: NodeComment[]
  onNarrow: (typed: string) => void
  /** How many of those to show for now, and how many more a step adds */
  shown: number
  batchSize: number
  onShowMore: () => void
  collapsed: Map<string, CollapseState>
  /** Must be stable between renders, as for a thread */
  onToggleCollapse: (commentId: string, hasChildren: boolean) => void
  onEdit: () => void
  onClear: () => void
  onRetry: () => void
}

/**
 * The comments of a node that match a filter, in place of its thread: flat, since they
 * come from anywhere in it, under a line that says what was looked for. The server gives
 * all of them at once, so a field narrows them down further as it is typed into.
 */
export function FilterResults({
  filter,
  outcome,
  narrow,
  narrowed,
  onNarrow,
  shown,
  batchSize,
  onShowMore,
  collapsed,
  onToggleCollapse,
  onEdit,
  onClear,
  onRetry,
}: FilterResultsProps) {
  const matches = outcome?.matches
  const visible = matches && narrowed.slice(0, shown)
  const remaining = narrowed.length - shown
  // A name is the whole of what was asked for; a text is worth pointing out where it is,
  // and so are the words the matches were narrowed by
  const highlight = useMemo(() => {
    const terms = [...(filter.kind === 'text' ? [filter.value] : []), ...narrowWords(narrow)]
    return terms.length > 0 ? terms : undefined
  }, [filter, narrow])

  return (
    <>
      <div className="filter-status">
        {matches && (
          <span className="filter-count">
            {narrowWords(narrow).length > 0 && `${narrowed.length} of `}
            {matches.length} found
          </span>
        )}
        <button className="filter-what" onClick={onEdit} title="Change the filter">
          {filter.kind === 'user' ? 'user' : 'title or content'}:{' '}
          <span className="filter-term">“{filter.value}”</span>
        </button>
        <button className="toolbar-btn filter-clear" onClick={onClear}>
          clear
        </button>
        {matches && matches.length > 1 && (
          <input
            type="search"
            className="child-filter filter-narrow"
            placeholder="narrow down"
            aria-label="Narrow down the matches"
            value={narrow}
            onChange={(e) => onNarrow(e.target.value)}
            autoComplete="off"
            autoCorrect="off"
            autoCapitalize="off"
            spellCheck={false}
          />
        )}
      </div>

      {!outcome && <div className="sp-circle" />}

      {outcome?.error && (
        <div className="error-container">
          <p className="error-message">{outcome.error}</p>
          <button className="btn btn-retry" onClick={onRetry}>
            Retry
          </button>
        </div>
      )}

      {matches && narrowed.length === 0 && <p className="filter-empty">nothing found</p>}

      {visible?.map((comment, i) => (
        <Comment
          key={comment.id}
          comment={comment}
          level={0}
          collapsed={collapsed.get(comment.id)}
          onToggleCollapse={onToggleCollapse}
          prevId={visible[i - 1]?.id ?? null}
          nextId={visible[i + 1]?.id ?? null}
          highlight={highlight}
        />
      ))}

      {remaining > 0 && (
        <button className="btn btn-show-more" onClick={onShowMore}>
          display next {Math.min(batchSize, remaining)} ({remaining} remaining)
        </button>
      )}
    </>
  )
}
